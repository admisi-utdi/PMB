-- Koreksi penerimaan memakai dokumen dan transaksi berversi, tanpa menghapus bukti pembayaran.
alter table public.tagihan add column aktif boolean not null default true,
 add column kredit_pengalihan bigint not null default 0 check(kredit_pengalihan>=0 and kredit_pengalihan<=nominal);
drop index public.tagihan_satu_per_siklus;
create unique index tagihan_satu_per_siklus on public.tagihan(pendaftaran_id,jenis,urutan) where aktif;
create policy tagihan_hanya_aktif on public.tagihan as restrictive for select to authenticated using(aktif);
create view public.tagihan_aktif_pmb with(security_invoker=true) as select * from public.tagihan where aktif;
revoke all on public.tagihan_aktif_pmb from public,anon;
grant select on public.tagihan_aktif_pmb to authenticated,service_role;

-- Alur tagihan yang sudah ada membaca versi aktif. Tabel asli menyimpan seluruh versi.
do $migrasi$
declare f record;def text;
begin
 for f in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname in ('public','pmb_private') and p.prokind='f'
   and p.prosrc ~* '(from|join|update|insert into)[[:space:]]+(public\.)?tagihan([[:space:];(]|$)'
 loop
  def:=pg_get_functiondef(f.oid);
  def:=regexp_replace(def,'\mdelete[[:space:]]+from[[:space:]]+(public\.)?tagihan\M','delete from public.__semua_tagihan_pmb__','gi');
  def:=regexp_replace(def,'\m(from|join|update)[[:space:]]+(public\.)?tagihan\M','\1 public.tagihan_aktif_pmb','gi');
  def:=regexp_replace(def,'on conflict[[:space:]]*\([[:space:]]*pendaftaran_id[[:space:]]*,[[:space:]]*jenis[[:space:]]*,[[:space:]]*urutan[[:space:]]*\)[[:space:]]*do','on conflict(pendaftaran_id,jenis,urutan) where aktif do','gi');
  def:=replace(def,'public.__semua_tagihan_pmb__','public.tagihan');
  execute def;
 end loop;
end $migrasi$;

create table public.rekonsiliasi_penerimaan_pmb(
 id uuid primary key default gen_random_uuid(),pendaftaran_id uuid not null references public.pendaftaran(id) on delete cascade,
 admin_id uuid not null references public.pengguna(id),alasan text not null check(length(trim(alasan))>=10),
 transaksi_db bigint not null default txid_current(),sebelum jsonb not null,sesudah jsonb not null default '{}',
 tagihan_lama jsonb not null default '[]',pembayaran_asli jsonb not null default '[]',tagihan_baru jsonb not null default '[]',
 tersedia bigint not null default 0,dialihkan bigint not null default 0,kekurangan bigint not null default 0,kelebihan bigint not null default 0,
 dibuat_pada timestamptz not null default now()
);
alter table public.rekonsiliasi_penerimaan_pmb enable row level security;
revoke all on public.rekonsiliasi_penerimaan_pmb from public,anon,authenticated;
grant select on public.rekonsiliasi_penerimaan_pmb to authenticated,service_role;
create policy baca_rekonsiliasi_penerimaan on public.rekonsiliasi_penerimaan_pmb for select to authenticated using(public.admin_pmb());
create index rekonsiliasi_penerimaan_daftar_idx on public.rekonsiliasi_penerimaan_pmb(pendaftaran_id,dibuat_pada desc);
create table public.saldo_pengalihan_pmb(pendaftaran_id uuid primary key references public.pendaftaran(id) on delete cascade,nominal bigint not null default 0 check(nominal>=0));
alter table public.saldo_pengalihan_pmb enable row level security;
revoke all on public.saldo_pengalihan_pmb from public,anon,authenticated;
grant select on public.saldo_pengalihan_pmb to authenticated,service_role;
create policy baca_saldo_pengalihan on public.saldo_pengalihan_pmb for select to authenticated using(public.petugas_pmb() or exists(select 1 from public.pendaftaran p where p.id=pendaftaran_id and p.pengguna_id=auth.uid() and public.calon_pmb_aktif()));

alter table public.surat_penerimaan_pmb add column revisi_diminta bigint not null default 0,add column revisi_terbit bigint not null default 0;
alter table public.penerbitan_nim_pmb add column perlu_pdf_ulang boolean not null default false;
create table pmb_private.nim_sebelum_koreksi(nim text primary key,pendaftaran_id uuid not null references public.pendaftaran(id) on delete cascade,data_lama jsonb not null,dibuat_pada timestamptz not null default now());
alter table pmb_private.nim_sebelum_koreksi enable row level security;
revoke all on pmb_private.nim_sebelum_koreksi from public,anon,authenticated;
grant usage on schema pmb_private to service_role;
grant select on pmb_private.nim_sebelum_koreksi to service_role;

create or replace function pmb_private.jaga_tarif_individual() returns trigger language plpgsql set search_path='' as $$
begin
 if old.rincian_biaya ? 'individual' and ((new.rincian_biaya #- '{individual,lulus_pada}') is distinct from (old.rincian_biaya #- '{individual,lulus_pada}') or new.kode_prodi is distinct from old.kode_prodi or new.paket_biaya_id is distinct from old.paket_biaya_id) then
  if not(public.admin_pmb() and new.rincian_biaya->'individual'=old.rincian_biaya->'individual' and exists(select 1 from public.rekonsiliasi_penerimaan_pmb r where r.pendaftaran_id=old.id and r.transaksi_db=txid_current() and r.admin_id=auth.uid())) then
   raise exception 'Calon memiliki ketetapan biaya individual. Periksa memo sebelum mengubah tarif atau paket.';
  end if;
 end if;
 return new;
end $$;

create or replace function pmb_private.terapkan_koreksi_penerimaan(
 p_pendaftaran uuid,p_prodi text,p_seleksi text,p_kuliah text,p_paket uuid,
 p_nama text,p_telepon text,p_sekolah text,p_alasan text,p_ubah_jalur boolean,p_validasi_berkas boolean,p_setelah boolean,p_sks integer
) returns void language plpgsql security definer set search_path='' as $fungsi$
declare v_p public.pendaftaran%rowtype;v_tarif public.pengaturan_prodi%rowtype;
 v_lama public.program_studi%rowtype;v_baru public.program_studi%rowtype;
 v_paket public.paket_biaya_pmb%rowtype;v_paket_lama public.paket_biaya_pmb%rowtype;
 v_harga jsonb;v_sim jsonb;v_estimasi jsonb;v_syarat public.persyaratan_pmb%rowtype;
 v_biaya bigint;v_seleksi text;v_kuliah text;v_target_paket uuid;v_berkas_kurang text[]:=array[]::text[];
 v_awal public.data_awal_pendaftaran%rowtype;
 v_tagihan public.tagihan%rowtype;
 v_jalur_lama text; v_jalur_baru text; v_kelompok_lama text;
 v_pindah boolean; v_ubah_kelas boolean; v_kelas_lama text; v_kelas_baru text;
 v_sks integer; v_pembayar text; v_gelombang_tujuan uuid;
 v_syarat_tujuan jsonb:='[]'::jsonb;
begin
 if not public.petugas_pmb() then raise exception 'Hanya admin atau operator aktif'; end if;
 if p_ubah_jalur and not public.admin_pmb() then raise exception 'Perubahan jalur atau kelas hanya dapat dilakukan Admin'; end if;
 if length(trim(coalesce(p_alasan,'')))<10 then raise exception 'Isi alasan koreksi minimal 10 karakter'; end if;
 select * into v_p from public.pendaftaran where id=p_pendaftaran for update;
 if not found or (not p_setelah and v_p.status not in ('dikirim','diperiksa')) or (p_setelah and v_p.status<>'diterima') or v_p.mundur_pada is not null then
  raise exception 'Pilihan hanya dapat dikoreksi sebelum keputusan penerimaan'; end if;
 if p_setelah and not public.admin_pmb() then raise exception 'Koreksi penerimaan hanya untuk Admin'; end if;
 if length(trim(coalesce(p_nama,''))) not between 3 and 180 or
  length(trim(coalesce(p_telepon,''))) not between 8 and 30 or
  length(trim(coalesce(p_sekolah,''))) not between 2 and 180 then
  raise exception 'Nama, nomor kontak, atau asal pendidikan tidak valid'; end if;
 if not p_ubah_jalur and v_p.kode_prodi=p_prodi and v_p.dasar_seleksi=p_seleksi and
  v_p.cara_kuliah=p_kuliah and v_p.paket_biaya_id is not distinct from p_paket then
  update public.pendaftaran set nama=trim(p_nama),telepon=trim(p_telepon),asal_sekolah=trim(p_sekolah)
   where id=v_p.id;
  insert into public.koreksi_pilihan_pmb(pendaftaran_id,sebelum,sesudah,alasan,petugas_id)
   values(v_p.id,jsonb_build_object('nama',v_p.nama,'telepon',v_p.telepon,'asal_pendidikan',v_p.asal_sekolah),
    jsonb_build_object('nama',trim(p_nama),'telepon',trim(p_telepon),'asal_pendidikan',trim(p_sekolah)),trim(p_alasan),auth.uid());
  insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id)
   values(v_p.id,v_p.status,'Koreksi biodata: '||trim(p_alasan),auth.uid());
  return;
 end if;
 if not p_setelah and exists(select 1 from public.tagihan_aktif_pmb where pendaftaran_id=v_p.id and jenis<>'pendaftaran') then
  raise exception 'Tagihan lain sudah terbit; koreksi memerlukan rekonsiliasi Keuangan'; end if;
 select * into v_lama from public.program_studi where kode=v_p.kode_prodi;
 select * into v_baru from public.program_studi where kode=p_prodi;
 if not found or v_baru.jenjang<>v_lama.jenjang then
  raise exception 'Pilih prodi pada jenjang yang sama'; end if;
 if not exists(select 1 from public.konfigurasi_pmb where id=v_p.konfigurasi_id and status='terbit') then
  raise exception 'Periode pendaftaran ini tidak lagi tayang; hubungi admin untuk rekonsiliasi'; end if;
 select * into v_awal from public.data_awal_pendaftaran where pendaftaran_id=v_p.id;
 select * into v_paket_lama from public.paket_biaya_pmb where id=v_p.paket_biaya_id;
 v_jalur_lama:=coalesce(v_paket_lama.jalur,v_awal.jalur_masuk,'non_rpl');
 v_kelompok_lama:=coalesce(v_paket_lama.kelompok,'reguler');
 if p_paket is not null then
  select * into v_paket from public.paket_biaya_pmb where id=p_paket and aktif
   and konfigurasi_id=v_p.konfigurasi_id and kode_prodi=p_prodi for share;
  if not found then raise exception 'Paket tujuan tidak tersedia untuk prodi dan periode ini'; end if;
 end if;
 v_jalur_baru:=coalesce(v_paket.jalur,'non_rpl');
 v_pindah:=v_jalur_lama<>v_jalur_baru;
 v_kelas_lama:=coalesce(v_paket_lama.kelas,'reguler');
 v_kelas_baru:=coalesce(v_paket.kelas,'reguler');
 v_ubah_kelas:=v_baru.jenjang='S1' and v_kelas_lama<>v_kelas_baru;
 if p_ubah_jalur then
  if not v_pindah and not v_ubah_kelas then raise exception 'Pilih jalur atau kelas yang berbeda'; end if;
  if (v_baru.jenjang<>'S1' and not(p_setelah and v_baru.jenjang='S2')) or v_awal.pendaftaran_id is null or
   v_kelompok_lama not in ('reguler','karyawan','rpl') or
   coalesce(v_paket.kelompok,'reguler') not in ('reguler','karyawan','rpl') then
   raise exception 'Perubahan jalur atau kelas tersedia untuk S1 non-RPL reguler atau karyawan dan S1 RPL';
  end if;
  if not v_pindah and v_jalur_baru='rpl' and v_paket.kategori_rpl is distinct from v_paket_lama.kategori_rpl then
   raise exception 'Pilih paket dengan asal pendidikan RPL yang sama';
  end if;
  if p_paket is not null and (
   v_paket.hasil<>'langsung' or v_paket.tunggu_hasil or v_paket.pembayar<>'calon' or v_paket.ipi_saat_daftar or
   (v_paket.gelombang_id is not null and v_paket.gelombang_id is distinct from public.gelombang_aktif_pmb(v_p.konfigurasi_id))
  ) then raise exception 'Paket tujuan tidak dapat digunakan pada pendaftaran ini'; end if;
 elsif v_pindah or v_ubah_kelas or (v_p.paket_biaya_id is null)<>(p_paket is null) or
  (p_paket is not null and v_paket.kelompok is distinct from v_paket_lama.kelompok) then
  raise exception 'Paket tujuan tidak sesuai jalur dan prodi';
 end if;
 v_sks:=case when p_setelah and p_sks is not null then p_sks when not v_pindah and (not v_ubah_kelas or v_p.kode_prodi=p_prodi) then v_p.sks_anvullen end;
 if p_paket is null then
  select * into v_tarif from public.pengaturan_prodi
   where konfigurasi_id=v_p.konfigurasi_id and kode_prodi=p_prodi and dibuka;
  if not found then raise exception 'Prodi tujuan tidak dibuka pada periode ini'; end if;
  v_seleksi:=case when v_baru.jenjang='S2' then 'seleksi_s2' else p_seleksi end;
  v_kuliah:=p_kuliah;
  if v_baru.jenjang='S1' and (v_seleksi is null or not v_seleksi=any(v_tarif.seleksi) or
    (select semester_masuk from public.konfigurasi_pmb where id=v_p.konfigurasi_id)='genap') then
   raise exception 'Dasar seleksi atau semester masuk tidak tersedia'; end if;
  if v_kuliah is null or not v_kuliah=any(v_tarif.cara_kuliah) then raise exception 'Cara kuliah tidak tersedia'; end if;
  if v_baru.jenjang='S2' then
   v_harga:=public.hitung_biaya_s2(v_p.konfigurasi_id,p_prodi,
    coalesce(v_p.cara_bayar_s2,'bulanan'),case when p_setelah then coalesce(v_p.klaim_biaya_s2,'umum') else 'umum' end);
  else
   v_harga:=public.hitung_biaya_pmb(v_p.konfigurasi_id,p_prodi);
   v_sim:=public.simulasi_potongan_spa(v_p.konfigurasi_id,p_prodi,v_seleksi,v_p.alumni_utdi);
   if coalesce((v_sim->>'menunggu_verifikasi')::boolean,false) then
    v_estimasi:=jsonb_build_object('nama',v_sim->'harga'->'nama_potongan_khusus',
     'potongan_ipi',v_sim->'harga'->'potongan_ipi',
     'tagihan_pertama',v_sim->'harga'->'tagihan_pertama',
     'semester_1',v_sim->'harga'->'semester_1');
    v_harga:=v_harga||jsonb_build_object('status_potongan','menunggu_verifikasi','estimasi_potongan',v_estimasi);
   end if;
  end if;
  v_target_paket:=null;
 else
  v_harga:=public.hitung_paket_biaya_pmb(p_paket,v_sks);
  v_seleksi:=case when v_paket.jalur='rpl' then 'asesmen_rpl'
   when v_baru.jenjang='S1' then coalesce(nullif(trim(p_seleksi),''),v_p.dasar_seleksi)
   else 'paket_khusus' end;
  if v_baru.jenjang='S1' and v_paket.jalur='non_rpl'
   and (p_ubah_jalur or v_seleksi<>'paket_khusus') and not exists (
    select 1 from public.pengaturan_prodi where konfigurasi_id=v_p.konfigurasi_id
     and kode_prodi=p_prodi and v_seleksi=any(seleksi)
  ) then raise exception 'Dasar seleksi tidak tersedia untuk paket tujuan'; end if;
  v_kuliah:=v_paket.cara_kuliah;
  v_target_paket:=p_paket;
 end if;
 if p_setelah and p_validasi_berkas and coalesce((v_sim->>'menunggu_verifikasi')::boolean,false) then v_harga:=v_sim->'harga'; end if;
 if p_setelah and v_p.rincian_biaya ? 'individual' then v_harga:=v_harga||jsonb_build_object('individual',v_p.rincian_biaya->'individual','rincian',v_p.rincian_biaya->'rincian','tagihan_pertama',v_p.rincian_biaya->'tagihan_pertama','semester_1',v_p.rincian_biaya->'semester_1','pembayaran_bulanan',v_p.rincian_biaya->'pembayaran_bulanan'); end if;
 if v_harga is null then raise exception 'Tarif tujuan tidak tersedia'; end if;
 v_gelombang_tujuan:=coalesce(nullif(v_harga->>'gelombang_id','')::uuid,v_p.gelombang_id);
 for v_syarat in select * from public.persyaratan_untuk_pilihan_klaim(
  v_p.konfigurasi_id,p_prodi,v_target_paket,v_seleksi,
  case when v_baru.jenjang='S2' then v_p.klaim_biaya_s2 else null end) loop
  v_syarat_tujuan:=v_syarat_tujuan||jsonb_build_array(jsonb_build_object(
   'jenis',v_syarat.jenis,'nama',v_syarat.nama,'wajib',v_syarat.wajib));
  if v_syarat.wajib and not exists(select 1 from public.berkas_pendaftaran
   where pendaftaran_id=v_p.id and jenis=v_syarat.jenis) then
   v_berkas_kurang:=array_append(v_berkas_kurang,v_syarat.nama); end if;
 end loop;
 if (v_pindah or v_ubah_kelas) and cardinality(v_berkas_kurang)>0 and p_validasi_berkas is distinct from true then
  raise exception 'Konfirmasi hasil pemeriksaan berkas tujuan sebelum menyimpan';
 end if;
 v_biaya:=coalesce((v_harga->>'biaya_daftar')::bigint,0);
 v_pembayar:=coalesce(v_paket.pembayar,'calon');
 if not p_setelah then
 if v_pindah or v_ubah_kelas then
  select * into v_tagihan from public.tagihan_aktif_pmb where pendaftaran_id=v_p.id and jenis='pendaftaran' for update;
  if v_tagihan.id is not null and
   (v_tagihan.nominal is distinct from v_biaya or v_tagihan.pembayar is distinct from v_pembayar) and
   (v_tagihan.status<>'belum_bayar' or v_tagihan.nomor_keuangan is not null or v_tagihan.dikirim_keuangan_pada is not null) then
   raise exception 'Biaya daftar sudah diproses; perubahan nominal harus direkonsiliasi Keuangan';
  end if;
 else
  if exists(select 1 from public.tagihan_aktif_pmb where pendaftaran_id=v_p.id and jenis='pendaftaran'
   and status<>'belum_bayar' and nominal<>v_biaya) then
   raise exception 'Biaya daftar sudah diproses; perubahan nominal harus direkonsiliasi Keuangan';
  end if;
 end if;
 end if;
 update public.pendaftaran set nama=trim(p_nama),telepon=trim(p_telepon),asal_sekolah=trim(p_sekolah),
  kode_prodi=p_prodi,dasar_seleksi=v_seleksi,cara_kuliah=v_kuliah,
  paket_biaya_id=v_target_paket,rincian_biaya=v_harga,
  gelombang_id=v_gelombang_tujuan,
  hasil_pembiayaan=case when v_pindah then 'langsung' else hasil_pembiayaan end,sks_anvullen=v_sks,
  seleksi_terverifikasi=case when p_setelah and p_validasi_berkas then true else null end,alumni_terverifikasi=case when p_setelah and p_validasi_berkas then v_p.alumni_utdi else null end,
  verifikasi_biaya_s2=case when v_baru.jenjang='S2' then (p_setelah or coalesce(v_p.klaim_biaya_s2,'umum')='umum') else null end,
  kategori_biaya_s2=case when v_baru.jenjang='S2' then 'umum' else null end
 where id=v_p.id;
 if v_pindah then
  update public.data_awal_pendaftaran set jalur_masuk=v_jalur_baru where pendaftaran_id=v_p.id;
 end if;
 if not p_setelah then
 if v_pindah or v_ubah_kelas then
  if v_tagihan.id is null and v_biaya>0 then
   insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian,pembayar)
   values(v_p.id,'pendaftaran',v_biaya,now()+interval '7 days',
    jsonb_build_array(jsonb_build_object('kode','pendaftaran','nominal',v_biaya)),v_pembayar);
  elsif v_tagihan.nominal is distinct from v_biaya or v_tagihan.pembayar is distinct from v_pembayar then
   update public.tagihan_aktif_pmb set nominal=v_biaya,pembayar=v_pembayar,
    rincian=jsonb_build_array(jsonb_build_object('kode','pendaftaran','nominal',v_biaya))
   where id=v_tagihan.id;
  end if;
 else
  update public.tagihan_aktif_pmb set nominal=v_biaya where pendaftaran_id=v_p.id
   and jenis='pendaftaran' and status='belum_bayar';
 end if;
 end if;
 insert into public.koreksi_pilihan_pmb(pendaftaran_id,sebelum,sesudah,alasan,petugas_id)
 values(v_p.id,jsonb_build_object('nama',v_p.nama,'telepon',v_p.telepon,'asal_pendidikan',v_p.asal_sekolah,'prodi',v_p.kode_prodi,'seleksi',v_p.dasar_seleksi,'kuliah',v_p.cara_kuliah,'paket',v_p.paket_biaya_id,'harga',v_p.rincian_biaya,'jalur_masuk',v_jalur_lama,'kelas',v_kelas_lama,'gelombang_id',v_p.gelombang_id),
  jsonb_build_object('nama',trim(p_nama),'telepon',trim(p_telepon),'asal_pendidikan',trim(p_sekolah),'prodi',p_prodi,'seleksi',v_seleksi,'kuliah',v_kuliah,'paket',v_target_paket,'harga',v_harga,'jalur_masuk',v_jalur_baru,'kelas',v_kelas_baru,'gelombang_id',v_gelombang_tujuan,'persyaratan_tujuan',v_syarat_tujuan,'berkas_belum_tersedia',to_jsonb(v_berkas_kurang),'berkas_diperiksa_petugas',(v_pindah or v_ubah_kelas) and p_validasi_berkas is true),trim(p_alasan),auth.uid());
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id)
 values(v_p.id,v_p.status,(case when v_pindah then 'Perubahan jalur: ' when v_ubah_kelas then 'Perubahan kelas: ' else 'Koreksi pilihan: ' end)||trim(p_alasan)||case when cardinality(v_berkas_kurang)>0 then ' | Dokumen belum tersedia, validasi petugas: '||array_to_string(v_berkas_kurang,', ') else '' end,auth.uid());
end
$fungsi$;

revoke all on function pmb_private.terapkan_koreksi_penerimaan(uuid,text,text,text,uuid,text,text,text,text,boolean,boolean,boolean,integer) from public,anon,authenticated;

create function pmb_private.koreksi_penerimaan_transaksi(d jsonb,sidik text,pratinjau boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
#variable_conflict use_variable
declare p public.pendaftaran%rowtype;baru public.pendaftaran%rowtype;n public.penerbitan_nim_pmb%rowtype;
 t jsonb;bayar jsonb;jurnal uuid;hasil jsonb;berubah boolean;tersedia bigint:=0;sisa bigint:=0;kredit bigint:=0;total bigint:=0;teralokasi bigint:=0;
 id_baru uuid;nominal_baru bigint;h jsonb;jejak text;prefix text;kelas text;nomor_baru text;urut integer;sk integer;
begin
 if not public.admin_pmb() then raise exception 'Koreksi setelah diterima hanya untuk Admin aktif'; end if;
 select * into strict p from public.pendaftaran where id=(d->>'p_pendaftaran')::uuid for update;
 if p.status<>'diterima' or p.mundur_pada is not null then raise exception 'Pendaftaran tidak sedang berstatus diterima'; end if;
 if length(trim(coalesce(d->>'p_alasan','')))<10 then raise exception 'Isi alasan koreksi minimal 10 karakter'; end if;
 berubah:=p.kode_prodi is distinct from d->>'p_prodi' or p.paket_biaya_id is distinct from nullif(d->>'p_paket','')::uuid or p.dasar_seleksi is distinct from d->>'p_seleksi' or p.cara_kuliah is distinct from d->>'p_kuliah';
 if not berubah and p.nama=trim(d->>'p_nama') and p.telepon=trim(d->>'p_telepon') and p.asal_sekolah=trim(d->>'p_sekolah') then raise exception 'Belum ada perubahan'; end if;
 if berubah and coalesce((d->>'p_validasi_berkas')::boolean,false) is not true then raise exception 'Konfirmasi kelayakan berkas dan hasil seleksi tujuan'; end if;
 if berubah and not pratinjau and coalesce((d->>'p_konfirmasi_pengalihan')::boolean,false) is not true then raise exception 'Konfirmasi rekonsiliasi dan penutupan nomor tagihan lama oleh Keuangan'; end if;
 sk:=nullif(d->>'p_sks','')::integer;
 if sk is not null and (sk<0 or sk>60) then raise exception 'SKS asesmen harus 0 sampai 60'; end if;
 perform 1 from public.tagihan where pendaftaran_id=p.id and aktif order by id for update;
 select coalesce(jsonb_agg(to_jsonb(x) order by x.id),'[]') into t from public.tagihan x where pendaftaran_id=p.id and aktif;
 select coalesce(jsonb_agg(to_jsonb(r) order by r.dicatat_pada,r.id),'[]') into bayar from public.riwayat_verifikasi_pembayaran_pmb r where r.tagihan_id in(select id from public.tagihan where pendaftaran_id=p.id and aktif);
 insert into public.saldo_pengalihan_pmb(pendaftaran_id) values(p.id) on conflict do nothing;
 select nominal into tersedia from public.saldo_pengalihan_pmb where pendaftaran_id=p.id for update;
 if berubah then select tersedia+coalesce(sum(case when status='lunas' then nominal else kredit_pengalihan end),0) into tersedia from public.tagihan where pendaftaran_id=p.id and aktif and pembayar='calon'; end if;
 insert into public.rekonsiliasi_penerimaan_pmb(pendaftaran_id,admin_id,alasan,sebelum,tagihan_lama,pembayaran_asli)
 values(p.id,auth.uid(),trim(d->>'p_alasan'),to_jsonb(p),t,bayar) returning id into jurnal;
 perform pmb_private.terapkan_koreksi_penerimaan(p.id,d->>'p_prodi',d->>'p_seleksi',d->>'p_kuliah',nullif(d->>'p_paket','')::uuid,d->>'p_nama',d->>'p_telepon',d->>'p_sekolah',d->>'p_alasan',coalesce((d->>'p_ubah_jalur')::boolean,false),coalesce((d->>'p_validasi_berkas')::boolean,false),true,sk);
 select * into strict baru from public.pendaftaran where id=p.id;
 if berubah and (coalesce((baru.rincian_biaya->>'menunggu_asesmen')::boolean,false) or baru.hasil_pembiayaan='menunggu' or baru.rincian_biaya->>'status_potongan'='menunggu_verifikasi') then raise exception 'Selesaikan asesmen RPL atau verifikasi pembiayaan/potongan tujuan sebelum mengoreksi keputusan penerimaan'; end if;
 jejak:=md5(to_jsonb(p)::text||t::text||tersedia::text||baru.rincian_biaya::text);
 if not pratinjau and sidik is distinct from jejak then raise exception 'Data atau biaya berubah. Buka pratinjau lagi sebelum menyimpan'; end if;
 sisa:=tersedia;
 if berubah then
  update public.tagihan set aktif=false where pendaftaran_id=p.id and aktif;
  for urut in 1..2 loop
   nominal_baru:=case when urut=1 then coalesce((baru.rincian_biaya->>'biaya_daftar')::bigint,0) else coalesce((baru.rincian_biaya->>'tagihan_pertama')::bigint,0) end;
   kredit:=least(sisa,nominal_baru);sisa:=sisa-kredit;total:=total+nominal_baru;teralokasi:=teralokasi+kredit;
   insert into public.tagihan(pendaftaran_id,jenis,urutan,nominal,jatuh_tempo,status,pembayar,rincian,kredit_pengalihan)
   values(p.id,case when urut=1 then 'pendaftaran' else 'kuliah_pertama' end,1,nominal_baru,
    case when urut=1 then now()+interval '7 days' else public.batas_tagihan_pertama_pmb(p.konfigurasi_id,now(),coalesce((baru.rincian_biaya->>'pembayaran_bulanan')::boolean,false)) end,
    case when nominal_baru=kredit then 'lunas' else 'belum_bayar' end,'calon',
    case when urut=1 then jsonb_build_array(jsonb_build_object('kode','pendaftaran','nominal',nominal_baru)) else coalesce(baru.rincian_biaya->'rincian','[]') end,kredit) returning id into id_baru;
  end loop;
  update public.saldo_pengalihan_pmb set nominal=sisa where pendaftaran_id=p.id;
 else
  select coalesce(sum(nominal),0) into total from public.tagihan where pendaftaran_id=p.id and aktif;
 end if;
 select * into n from public.penerbitan_nim_pmb where pendaftaran_id=p.id and status_nim='berlaku' for update;
 if n.pendaftaran_id is not null then
  select right(k.tahun_akademik_mulai::text,2)||s.kode_jenjang_nim||s.kode_prodi_nim||s.kode_fakultas_nim,case when b.kelas='karyawan' then '1' else '0' end into prefix,kelas
  from public.konfigurasi_pmb k join public.program_studi s on s.kode=baru.kode_prodi left join public.paket_biaya_pmb b on b.id=baru.paket_biaya_id where k.id=baru.konfigurasi_id;
  nomor_baru:=n.nim;
  if left(n.nim,6) is distinct from prefix||kelas then
   perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('pmb-nim-'||prefix));
   insert into pmb_private.nim_sebelum_koreksi(nim,pendaftaran_id,data_lama) values(n.nim,p.id,to_jsonb(n)) on conflict do nothing;
   select g into urut from generate_series(1,999) g where not exists(select 1 from public.penerbitan_nim_pmb x where x.status_nim='berlaku' and left(x.nim,5)=prefix and right(x.nim,3)=lpad(g::text,3,'0')) and not exists(select 1 from pmb_private.nim_sebelum_koreksi x where left(x.nim,5)=prefix and right(x.nim,3)=lpad(g::text,3,'0')) order by g limit 1;
   if urut is null then raise exception 'Nomor NIM tujuan sudah penuh'; end if;
   nomor_baru:=prefix||kelas||lpad(urut::text,3,'0');
  end if;
  update public.penerbitan_nim_pmb set nim=nomor_baru,verifikasi_token=gen_random_uuid(),perlu_pdf_ulang=true,
   diaktivasi_pada=case when nomor_baru<>n.nim or exists(select 1 from public.tagihan where pendaftaran_id=p.id and aktif and nominal>0 and status<>'lunas') then null else n.diaktivasi_pada end,
   wa_nim_status=case when nomor_baru<>n.nim then 'belum_dikirim' else wa_nim_status end where pendaftaran_id=p.id;
 end if;
 insert into public.surat_penerimaan_pmb(pendaftaran_id,revisi_diminta) values(p.id,1)
 on conflict(pendaftaran_id) do update set revisi_diminta=public.surat_penerimaan_pmb.revisi_diminta+1,verifikasi_token=gen_random_uuid();
 insert into public.antrean_penataan_drive_pmb(pendaftaran_id) values(p.id)
 on conflict(pendaftaran_id) do update set versi=public.antrean_penataan_drive_pmb.versi+1,status=case when public.antrean_penataan_drive_pmb.status='diproses' then 'diproses' else 'menunggu' end,coba_pada=now();
 select coalesce(jsonb_agg(to_jsonb(x) order by jenis),'[]') into h from public.tagihan x where pendaftaran_id=p.id and aktif;
 update public.rekonsiliasi_penerimaan_pmb set sesudah=to_jsonb(baru)||jsonb_build_object('nim_lama',n.nim,'nim_baru',nomor_baru),tagihan_baru=h,tersedia=tersedia,dialihkan=teralokasi,kekurangan=case when berubah then total-teralokasi else 0 end,kelebihan=sisa where id=jurnal;
 hasil:=jsonb_build_object('sidik',jejak,'berubah_pilihan',berubah,'nama_lama',p.nama,'nama_baru',baru.nama,'prodi_lama',p.kode_prodi,'prodi_baru',baru.kode_prodi,'tagihan',h,'pembayaran_asli',bayar,'tersedia',tersedia,'dialihkan',teralokasi,'kekurangan',case when berubah then total-teralokasi else 0 end,'kelebihan',sisa,'nim_lama',n.nim,'nim_baru',nomor_baru);
 return hasil;
end $$;
revoke all on function pmb_private.koreksi_penerimaan_transaksi(jsonb,text,boolean) from public,anon,authenticated;

create function public.koreksi_penerimaan_pmb(p_data jsonb,p_pratinjau boolean default true,p_sidik text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare hasil jsonb;teks text;
begin
 if not public.admin_pmb() then raise exception 'Koreksi penerimaan hanya untuk Admin aktif'; end if;
 if jsonb_typeof(p_data) is distinct from 'object' or length(p_data::text)>32000
  or length(trim(coalesce(p_data->>'p_alasan',''))) not between 10 and 1000
  or p_pratinjau is null then raise exception 'Data koreksi atau alasan tidak valid'; end if;
 if p_pratinjau then
  begin
   hasil:=pmb_private.koreksi_penerimaan_transaksi(p_data,null,true);
   raise exception using errcode='P0999',detail=hasil::text;
  exception when sqlstate 'P0999' then get stacked diagnostics teks=PG_EXCEPTION_DETAIL;return teks::jsonb;
  end;
 end if;
 return pmb_private.koreksi_penerimaan_transaksi(p_data,p_sidik,false);
end $$;
revoke all on function public.koreksi_penerimaan_pmb(jsonb,boolean,text) from public,anon;
grant execute on function public.koreksi_penerimaan_pmb(jsonb,boolean,text) to authenticated;

create or replace function public.verifikasi_pembayaran_manual_pmb(
 p_tagihan uuid,p_referensi text,p_konfirmator text,p_tanggal_bayar date,
 p_nominal bigint,p_catatan text default ''
) returns void language plpgsql security definer set search_path = '' as $$
declare v_tagihan public.tagihan%rowtype;
begin
 if not public.petugas_pmb() then raise exception 'Hanya admin atau operator aktif'; end if;
 if length(trim(coalesce(p_referensi,'')))<4 or length(p_referensi)>100 then
  raise exception 'Isi nomor referensi konfirmasi Keuangan'; end if;
 if length(trim(coalesce(p_konfirmator,'')))<3 or length(p_konfirmator)>120 then
  raise exception 'Isi nama petugas Keuangan yang mengonfirmasi'; end if;
 if p_tanggal_bayar is null or p_tanggal_bayar>(now() at time zone 'Asia/Jakarta')::date then
  raise exception 'Tanggal pembayaran wajib diisi dan tidak boleh melewati hari ini (WIB)'; end if;
 if length(trim(coalesce(p_catatan,'')))<10 or length(p_catatan)>1000 then
  raise exception 'Isi alasan pengesahan pembayaran minimal 10 karakter'; end if;
 perform 1 from public.pendaftaran where id=(select pendaftaran_id from public.tagihan_aktif_pmb where id=p_tagihan) for update;
 select * into v_tagihan from public.tagihan_aktif_pmb where id=p_tagihan for update;
 if not found then raise exception 'Tagihan tidak ditemukan'; end if;
 if v_tagihan.status='lunas' then raise exception 'Tagihan sudah lunas'; end if;
 if v_tagihan.nominal<=0 or v_tagihan.pembayar<>'calon' then
  raise exception 'Tagihan ini tidak memerlukan pembayaran calon'; end if;
 if p_nominal is distinct from (v_tagihan.nominal-v_tagihan.kredit_pengalihan) then
  raise exception 'Nominal konfirmasi harus sama dengan sisa tagihan setelah pengalihan'; end if;
 update public.tagihan_aktif_pmb set status='lunas' where id=v_tagihan.id;
 insert into public.riwayat_verifikasi_pembayaran_pmb
  (tagihan_id,tindakan,status_sebelum,status_sesudah,nomor_referensi_keuangan,
   nama_konfirmator_keuangan,tanggal_bayar,nominal_dikonfirmasi,catatan,petugas_id)
 values(v_tagihan.id,'verifikasi_manual',v_tagihan.status,'lunas',trim(p_referensi),
  trim(p_konfirmator),p_tanggal_bayar,p_nominal,trim(p_catatan),auth.uid());
end $$;

create or replace function public.saran_nim_pmb(p_pendaftaran uuid)
returns text language plpgsql security invoker set search_path='' as $$
declare v_prefix text;v_kelas text;v_urut integer;
begin
 select right(k.tahun_akademik_mulai::text,2)||s.kode_jenjang_nim||s.kode_prodi_nim||s.kode_fakultas_nim,
  case when b.kelas='karyawan' then '1' else '0' end
 into v_prefix,v_kelas
 from public.pendaftaran p join public.konfigurasi_pmb k on k.id=p.konfigurasi_id
 join public.program_studi s on s.kode=p.kode_prodi
 left join public.paket_biaya_pmb b on b.id=p.paket_biaya_id
 where p.id=p_pendaftaran and p.status='diterima' and p.mundur_pada is null;
 if v_prefix is null or length(v_prefix)<>5 then raise exception 'Kode NIM program studi atau tahun akademik belum lengkap'; end if;
 if exists(select 1 from public.penerbitan_nim_pmb where pendaftaran_id=p_pendaftaran) then
  raise exception 'Pendaftaran ini sudah memiliki riwayat NIM'; end if;
 if exists(select 1 from public.tagihan_aktif_pmb where pendaftaran_id=p_pendaftaran and jenis='kuliah_pertama'
  and pembayar='calon' and nominal>0 and status<>'lunas') then
  raise exception 'Pembayaran kuliah pertama belum sah'; end if;
 select g into v_urut from generate_series(1,999) g where not exists (
  select 1 from public.penerbitan_nim_pmb n where n.status_nim='berlaku'
   and left(n.nim,5)=v_prefix and right(n.nim,3)=lpad(g::text,3,'0')
 ) and not exists(select 1 from pmb_private.nim_sebelum_koreksi x where left(x.nim,5)=v_prefix and right(x.nim,3)=lpad(g::text,3,'0')) order by g limit 1;
 if v_urut is null then raise exception 'Nomor urut NIM untuk prodi ini sudah penuh'; end if;
 return v_prefix||v_kelas||lpad(v_urut::text,3,'0');
end $$;
revoke all on function public.saran_nim_pmb(uuid) from public,anon,authenticated;
grant execute on function public.saran_nim_pmb(uuid) to service_role;


create or replace function public.status_nim_pmb(p_pendaftaran uuid)
returns table(terbit boolean,aktif boolean,ada_pdf boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.petugas_pmb() and not exists (
  select 1 from public.pendaftaran p where p.id=p_pendaftaran
   and p.pengguna_id=auth.uid() and public.calon_pmb_aktif()
 ) then raise exception 'Pendaftaran tidak tersedia'; end if;
 return query select n.pendaftaran_id is not null,n.diaktivasi_pada is not null,n.id_drive is not null and not n.perlu_pdf_ulang
 from (select 1) x left join public.penerbitan_nim_pmb n
 on n.pendaftaran_id=p_pendaftaran and n.status_nim='berlaku';
end $$;


create function pmb_private.coba_dokumen_setelah_pembayaran() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='lunas' and old.status<>'lunas' and new.aktif and (exists(select 1 from public.surat_penerimaan_pmb s where s.pendaftaran_id=new.pendaftaran_id and s.revisi_diminta>s.revisi_terbit) or exists(select 1 from public.penerbitan_nim_pmb n where n.pendaftaran_id=new.pendaftaran_id and n.perlu_pdf_ulang)) then
  insert into public.antrean_penataan_drive_pmb(pendaftaran_id) values(new.pendaftaran_id)
  on conflict(pendaftaran_id) do update set versi=public.antrean_penataan_drive_pmb.versi+1,status=case when public.antrean_penataan_drive_pmb.status='diproses' then 'diproses' else 'menunggu' end,coba_pada=now();
 end if;
 return new;
end $$;
revoke all on function pmb_private.coba_dokumen_setelah_pembayaran() from public,anon,authenticated;
create trigger coba_dokumen_koreksi_setelah_bayar after update of status on public.tagihan for each row execute function pmb_private.coba_dokumen_setelah_pembayaran();

create or replace function public.waktu_validasi_tagihan_calon_pmb(p_pendaftaran uuid)
returns table(tagihan_id uuid,divalidasi_pada timestamptz) language sql stable security definer set search_path='' as $$
 select t.id,coalesce((select max(v.dicatat_pada) from public.riwayat_verifikasi_pembayaran_pmb v where v.tagihan_id=t.id and v.status_sesudah='lunas'),(select max(r.dibuat_pada) from public.rekonsiliasi_penerimaan_pmb r where r.pendaftaran_id=p.id and exists(select 1 from jsonb_array_elements(r.tagihan_baru) b where b->>'id'=t.id::text)))
 from public.pendaftaran p join public.tagihan_aktif_pmb t on t.pendaftaran_id=p.id
 where p.id=p_pendaftaran and p.pengguna_id=auth.uid() and public.calon_pmb_aktif() and t.status='lunas' and (t.jenis='pendaftaran' or p.status='diterima');
$$;
revoke all on function public.waktu_validasi_tagihan_calon_pmb(uuid) from public,anon;
grant execute on function public.waktu_validasi_tagihan_calon_pmb(uuid) to authenticated;
