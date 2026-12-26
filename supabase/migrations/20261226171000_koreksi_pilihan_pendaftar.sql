create table public.koreksi_pilihan_pmb (
 id uuid primary key default gen_random_uuid(),
 pendaftaran_id uuid not null references public.pendaftaran(id) on delete cascade,
 sebelum jsonb not null,
 sesudah jsonb not null,
 alasan text not null check (length(trim(alasan))>=10),
 petugas_id uuid not null references public.pengguna(id),
 dicatat_pada timestamptz not null default now()
);
create index koreksi_pilihan_pmb_daftar_idx on public.koreksi_pilihan_pmb(pendaftaran_id,dicatat_pada desc);
alter table public.koreksi_pilihan_pmb enable row level security;
revoke all on public.koreksi_pilihan_pmb from public,anon,authenticated;
grant select on public.koreksi_pilihan_pmb to authenticated;
create policy baca_koreksi_pilihan_pmb on public.koreksi_pilihan_pmb
 for select to authenticated using (public.petugas_pmb());

create function public.koreksi_pilihan_pmb(
 p_pendaftaran uuid,p_prodi text,p_seleksi text,p_kuliah text,p_paket uuid,
 p_nama text,p_telepon text,p_sekolah text,p_alasan text
) returns void language plpgsql security definer set search_path='' as $$
declare v_p public.pendaftaran%rowtype;v_tarif public.pengaturan_prodi%rowtype;
 v_lama public.program_studi%rowtype;v_baru public.program_studi%rowtype;
 v_paket public.paket_biaya_pmb%rowtype;v_paket_lama public.paket_biaya_pmb%rowtype;
 v_harga jsonb;v_sim jsonb;v_estimasi jsonb;v_syarat public.persyaratan_pmb%rowtype;
 v_biaya bigint;v_seleksi text;v_kuliah text;v_target_paket uuid;
begin
 if not public.petugas_pmb() then raise exception 'Hanya admin atau operator aktif'; end if;
 if length(trim(coalesce(p_alasan,'')))<10 then raise exception 'Isi alasan koreksi minimal 10 karakter'; end if;
 select * into v_p from public.pendaftaran where id=p_pendaftaran for update;
 if not found or v_p.status not in ('dikirim','diperiksa') then
  raise exception 'Pilihan hanya dapat dikoreksi sebelum keputusan penerimaan'; end if;
 if length(trim(coalesce(p_nama,''))) not between 3 and 180 or
  length(trim(coalesce(p_telepon,''))) not between 8 and 30 or
  length(trim(coalesce(p_sekolah,''))) not between 2 and 180 then
  raise exception 'Nama, nomor kontak, atau asal pendidikan tidak valid'; end if;
 if v_p.kode_prodi=p_prodi and v_p.dasar_seleksi=p_seleksi and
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
 if exists(select 1 from public.tagihan where pendaftaran_id=v_p.id and jenis<>'pendaftaran') then
  raise exception 'Tagihan lain sudah terbit; koreksi memerlukan rekonsiliasi Keuangan'; end if;
 select * into v_lama from public.program_studi where kode=v_p.kode_prodi;
 select * into v_baru from public.program_studi where kode=p_prodi;
 if not found or v_baru.jenjang<>v_lama.jenjang then
  raise exception 'Pilih prodi pada jenjang yang sama'; end if;
 if not exists(select 1 from public.konfigurasi_pmb where id=v_p.konfigurasi_id and status='terbit') then
  raise exception 'Periode pendaftaran ini tidak lagi tayang; hubungi admin untuk rekonsiliasi'; end if;
 if v_p.paket_biaya_id is null then
  if p_paket is not null then raise exception 'Jenis jalur tidak boleh diubah pada koreksi prodi'; end if;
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
    coalesce(v_p.cara_bayar_s2,'bulanan'),'umum');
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
  select * into v_paket_lama from public.paket_biaya_pmb where id=v_p.paket_biaya_id;
  select * into v_paket from public.paket_biaya_pmb where id=p_paket and aktif
   and konfigurasi_id=v_p.konfigurasi_id and kode_prodi=p_prodi
   and kelompok=v_paket_lama.kelompok and jalur=v_paket_lama.jalur;
  if not found then raise exception 'Paket tujuan tidak sesuai jalur dan prodi'; end if;
  v_harga:=public.hitung_paket_biaya_pmb(p_paket,v_p.sks_anvullen);
  v_seleksi:=case when v_paket.jalur='rpl' then 'asesmen_rpl' else 'paket_khusus' end;
  v_kuliah:=v_paket.cara_kuliah;
  v_target_paket:=p_paket;
 end if;
 if v_harga is null then raise exception 'Tarif tujuan tidak tersedia'; end if;
 for v_syarat in select * from public.persyaratan_untuk_pilihan(
  v_p.konfigurasi_id,p_prodi,v_target_paket,v_seleksi) loop
  if v_syarat.wajib and not exists(select 1 from public.berkas_pendaftaran
   where pendaftaran_id=v_p.id and jenis=v_syarat.jenis) then
   raise exception 'Berkas wajib prodi tujuan belum tersedia: %',v_syarat.nama; end if;
 end loop;
 v_biaya:=coalesce((v_harga->>'biaya_daftar')::bigint,0);
 if exists(select 1 from public.tagihan where pendaftaran_id=v_p.id and jenis='pendaftaran'
  and status<>'belum_bayar' and nominal<>v_biaya) then
  raise exception 'Biaya daftar sudah diproses; perubahan nominal harus direkonsiliasi Keuangan'; end if;
 update public.pendaftaran set nama=trim(p_nama),telepon=trim(p_telepon),asal_sekolah=trim(p_sekolah),
  kode_prodi=p_prodi,dasar_seleksi=v_seleksi,cara_kuliah=v_kuliah,
  paket_biaya_id=v_target_paket,rincian_biaya=v_harga,
  gelombang_id=coalesce(nullif(v_harga->>'gelombang_id','')::uuid,gelombang_id),
  seleksi_terverifikasi=null,alumni_terverifikasi=null,
  verifikasi_biaya_s2=case when v_baru.jenjang='S2' then (coalesce(v_p.klaim_biaya_s2,'umum')='umum') else null end,
  kategori_biaya_s2=case when v_baru.jenjang='S2' then 'umum' else null end
 where id=v_p.id;
 update public.tagihan set nominal=v_biaya where pendaftaran_id=v_p.id
  and jenis='pendaftaran' and status='belum_bayar';
 insert into public.koreksi_pilihan_pmb(pendaftaran_id,sebelum,sesudah,alasan,petugas_id)
 values(v_p.id,jsonb_build_object('nama',v_p.nama,'telepon',v_p.telepon,'asal_pendidikan',v_p.asal_sekolah,'prodi',v_p.kode_prodi,'seleksi',v_p.dasar_seleksi,'kuliah',v_p.cara_kuliah,'paket',v_p.paket_biaya_id,'harga',v_p.rincian_biaya),
  jsonb_build_object('nama',trim(p_nama),'telepon',trim(p_telepon),'asal_pendidikan',trim(p_sekolah),'prodi',p_prodi,'seleksi',v_seleksi,'kuliah',v_kuliah,'paket',v_target_paket,'harga',v_harga),trim(p_alasan),auth.uid());
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id)
 values(v_p.id,v_p.status,'Koreksi pilihan: '||trim(p_alasan),auth.uid());
end $$;
revoke all on function public.koreksi_pilihan_pmb(uuid,text,text,text,uuid,text,text,text,text) from public,anon;
grant execute on function public.koreksi_pilihan_pmb(uuid,text,text,text,uuid,text,text,text,text) to authenticated;
