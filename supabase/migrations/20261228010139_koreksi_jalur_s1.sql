-- Koreksi jalur S1 memakai validasi dan riwayat koreksi pendaftaran yang sama.
create function public.terapkan_koreksi_pmb(
 p_pendaftaran uuid,p_prodi text,p_seleksi text,p_kuliah text,p_paket uuid,
 p_nama text,p_telepon text,p_sekolah text,p_alasan text,p_ubah_jalur boolean,p_validasi_berkas boolean
) returns void language plpgsql security definer set search_path='' as $fungsi$
declare v_p public.pendaftaran%rowtype;v_tarif public.pengaturan_prodi%rowtype;
 v_lama public.program_studi%rowtype;v_baru public.program_studi%rowtype;
 v_paket public.paket_biaya_pmb%rowtype;v_paket_lama public.paket_biaya_pmb%rowtype;
 v_harga jsonb;v_sim jsonb;v_estimasi jsonb;v_syarat public.persyaratan_pmb%rowtype;
 v_biaya bigint;v_seleksi text;v_kuliah text;v_target_paket uuid;v_berkas_kurang text[]:=array[]::text[];
 v_awal public.data_awal_pendaftaran%rowtype;
 v_tagihan public.tagihan%rowtype;
 v_jalur_lama text; v_jalur_baru text; v_kelompok_lama text;
 v_pindah boolean; v_sks integer; v_pembayar text; v_gelombang_tujuan uuid;
 v_syarat_tujuan jsonb:='[]'::jsonb;
begin
 if not public.petugas_pmb() then raise exception 'Hanya admin atau operator aktif'; end if;
 if p_ubah_jalur and not public.admin_pmb() then raise exception 'Perubahan jalur hanya dapat dilakukan Admin'; end if;
 if length(trim(coalesce(p_alasan,'')))<10 then raise exception 'Isi alasan koreksi minimal 10 karakter'; end if;
 select * into v_p from public.pendaftaran where id=p_pendaftaran for update;
 if not found or v_p.status not in ('dikirim','diperiksa') or v_p.mundur_pada is not null then
  raise exception 'Pilihan hanya dapat dikoreksi sebelum keputusan penerimaan'; end if;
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
 if exists(select 1 from public.tagihan where pendaftaran_id=v_p.id and jenis<>'pendaftaran') then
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
 if p_ubah_jalur then
  if not v_pindah then raise exception 'Pilih jalur akademik yang berbeda'; end if;
  if v_baru.jenjang<>'S1' or v_awal.pendaftaran_id is null or
   v_kelompok_lama not in ('reguler','karyawan','rpl') or
   coalesce(v_paket.kelompok,'reguler') not in ('reguler','karyawan','rpl') then
   raise exception 'Perubahan jalur tersedia untuk S1 non-RPL reguler atau karyawan dan S1 RPL';
  end if;
  if p_paket is not null and (
   v_paket.hasil<>'langsung' or v_paket.tunggu_hasil or v_paket.pembayar<>'calon' or v_paket.ipi_saat_daftar or
   (v_paket.gelombang_id is not null and v_paket.gelombang_id is distinct from public.gelombang_aktif_pmb(v_p.konfigurasi_id))
  ) then raise exception 'Paket tujuan tidak dapat digunakan pada pendaftaran ini'; end if;
 elsif v_pindah or (v_p.paket_biaya_id is null)<>(p_paket is null) or
  (p_paket is not null and v_paket.kelompok is distinct from v_paket_lama.kelompok) then
  raise exception 'Paket tujuan tidak sesuai jalur dan prodi';
 end if;
 v_sks:=case when not v_pindah then v_p.sks_anvullen end;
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
 if v_pindah and cardinality(v_berkas_kurang)>0 and p_validasi_berkas is distinct from true then
  raise exception 'Konfirmasi hasil pemeriksaan berkas tujuan sebelum menyimpan';
 end if;
 v_biaya:=coalesce((v_harga->>'biaya_daftar')::bigint,0);
 v_pembayar:=coalesce(v_paket.pembayar,'calon');
 if v_pindah then
  select * into v_tagihan from public.tagihan where pendaftaran_id=v_p.id and jenis='pendaftaran' for update;
  if v_tagihan.id is not null and
   (v_tagihan.nominal is distinct from v_biaya or v_tagihan.pembayar is distinct from v_pembayar) and
   (v_tagihan.status<>'belum_bayar' or v_tagihan.nomor_keuangan is not null or v_tagihan.dikirim_keuangan_pada is not null) then
   raise exception 'Biaya daftar sudah diproses; perubahan nominal harus direkonsiliasi Keuangan';
  end if;
 else
  if exists(select 1 from public.tagihan where pendaftaran_id=v_p.id and jenis='pendaftaran'
   and status<>'belum_bayar' and nominal<>v_biaya) then
   raise exception 'Biaya daftar sudah diproses; perubahan nominal harus direkonsiliasi Keuangan';
  end if;
 end if;
 update public.pendaftaran set nama=trim(p_nama),telepon=trim(p_telepon),asal_sekolah=trim(p_sekolah),
  kode_prodi=p_prodi,dasar_seleksi=v_seleksi,cara_kuliah=v_kuliah,
  paket_biaya_id=v_target_paket,rincian_biaya=v_harga,
  gelombang_id=v_gelombang_tujuan,
  hasil_pembiayaan=case when v_pindah then 'langsung' else hasil_pembiayaan end,sks_anvullen=v_sks,
  seleksi_terverifikasi=null,alumni_terverifikasi=null,
  verifikasi_biaya_s2=case when v_baru.jenjang='S2' then (coalesce(v_p.klaim_biaya_s2,'umum')='umum') else null end,
  kategori_biaya_s2=case when v_baru.jenjang='S2' then 'umum' else null end
 where id=v_p.id;
 if v_pindah then
  update public.data_awal_pendaftaran set jalur_masuk=v_jalur_baru where pendaftaran_id=v_p.id;
  if v_tagihan.id is null and v_biaya>0 then
   insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian,pembayar)
   values(v_p.id,'pendaftaran',v_biaya,now()+interval '7 days',
    jsonb_build_array(jsonb_build_object('kode','pendaftaran','nominal',v_biaya)),v_pembayar);
  elsif v_tagihan.nominal is distinct from v_biaya or v_tagihan.pembayar is distinct from v_pembayar then
   update public.tagihan set nominal=v_biaya,pembayar=v_pembayar,
    rincian=jsonb_build_array(jsonb_build_object('kode','pendaftaran','nominal',v_biaya))
   where id=v_tagihan.id;
  end if;
 else
  update public.tagihan set nominal=v_biaya where pendaftaran_id=v_p.id
   and jenis='pendaftaran' and status='belum_bayar';
 end if;
 insert into public.koreksi_pilihan_pmb(pendaftaran_id,sebelum,sesudah,alasan,petugas_id)
 values(v_p.id,jsonb_build_object('nama',v_p.nama,'telepon',v_p.telepon,'asal_pendidikan',v_p.asal_sekolah,'prodi',v_p.kode_prodi,'seleksi',v_p.dasar_seleksi,'kuliah',v_p.cara_kuliah,'paket',v_p.paket_biaya_id,'harga',v_p.rincian_biaya,'jalur_masuk',v_jalur_lama,'gelombang_id',v_p.gelombang_id),
  jsonb_build_object('nama',trim(p_nama),'telepon',trim(p_telepon),'asal_pendidikan',trim(p_sekolah),'prodi',p_prodi,'seleksi',v_seleksi,'kuliah',v_kuliah,'paket',v_target_paket,'harga',v_harga,'jalur_masuk',v_jalur_baru,'gelombang_id',v_gelombang_tujuan,'persyaratan_tujuan',v_syarat_tujuan,'berkas_belum_tersedia',to_jsonb(v_berkas_kurang),'berkas_diperiksa_petugas',v_pindah and p_validasi_berkas is true),trim(p_alasan),auth.uid());
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id)
 values(v_p.id,v_p.status,(case when v_pindah then 'Perubahan jalur: ' else 'Koreksi pilihan: ' end)||trim(p_alasan)||case when cardinality(v_berkas_kurang)>0 then ' | Dokumen belum tersedia, validasi petugas: '||array_to_string(v_berkas_kurang,', ') else '' end,auth.uid());
end
$fungsi$;
revoke all on function public.terapkan_koreksi_pmb(uuid,text,text,text,uuid,text,text,text,text,boolean,boolean) from public,anon,authenticated;

create or replace function public.koreksi_pilihan_pmb(
 p_pendaftaran uuid,p_prodi text,p_seleksi text,p_kuliah text,p_paket uuid,
 p_nama text,p_telepon text,p_sekolah text,p_alasan text
) returns void language sql security definer set search_path='' as $$
 select public.terapkan_koreksi_pmb(p_pendaftaran,p_prodi,p_seleksi,p_kuliah,p_paket,p_nama,p_telepon,p_sekolah,p_alasan,false,false);
$$;
revoke all on function public.koreksi_pilihan_pmb(uuid,text,text,text,uuid,text,text,text,text) from public,anon;
grant execute on function public.koreksi_pilihan_pmb(uuid,text,text,text,uuid,text,text,text,text) to authenticated;

create function public.koreksi_jalur_pmb(
 p_pendaftaran uuid,p_prodi text,p_seleksi text,p_kuliah text,p_paket uuid,
 p_nama text,p_telepon text,p_sekolah text,p_alasan text,p_validasi_berkas boolean
) returns void language sql security definer set search_path='' as $$
 select public.terapkan_koreksi_pmb(p_pendaftaran,p_prodi,p_seleksi,p_kuliah,p_paket,p_nama,p_telepon,p_sekolah,p_alasan,true,p_validasi_berkas);
$$;
revoke all on function public.koreksi_jalur_pmb(uuid,text,text,text,uuid,text,text,text,text,boolean) from public,anon;
grant execute on function public.koreksi_jalur_pmb(uuid,text,text,text,uuid,text,text,text,text,boolean) to authenticated;
