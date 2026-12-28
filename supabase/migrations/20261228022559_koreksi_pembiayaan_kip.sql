-- Validasi dan pencatatan KIP dipakai oleh pendaftaran calon dan koreksi Admisi.
create function public.validasi_data_kip_pmb(p_data jsonb)
returns void language plpgsql set search_path='' as $$
declare
  v_nisn text:=trim(coalesce(p_data->>'nisn',''));
  v_kk text:=trim(coalesce(p_data->>'nomor_kk',''));
  v_kelamin text:=trim(coalesce(p_data->>'jenis_kelamin',''));
  v_rapor_4 numeric;
  v_rapor_5 numeric;
  v_rapor_6 numeric;
begin
  if v_nisn !~ '^[0-9]{10}$' or v_kk !~ '^[0-9]{16}$' or
    p_data->>'jenis_identitas'<>'nik' or v_kelamin not in ('L','P') then
    raise exception 'Periksa NISN, nomor KK, NIK, dan jenis kelamin'; end if;
  if length(trim(coalesce(p_data->>'npsn','')))=0 or length(trim(coalesce(p_data->>'nama_ibu_kandung','')))<3 or
    length(trim(coalesce(p_data->>'rt','')))=0 or length(trim(coalesce(p_data->>'rw','')))=0 or
    length(trim(coalesce(p_data->>'dusun','')))=0 or
    length(trim(coalesce(p_data->>'telepon_calon','')))<8 or
    length(trim(coalesce(p_data->>'telepon_orang_tua','')))<8 or
    length(trim(coalesce(p_data->>'whatsapp_orang_tua','')))<8 then
    raise exception 'Lengkapi data alamat, keluarga, dan kontak KIP'; end if;
  if coalesce(p_data->>'nilai_rapor_4','') !~ '^[0-9]{1,3}([.][0-9]{1,2})?$' or
    coalesce(p_data->>'nilai_rapor_5','') !~ '^[0-9]{1,3}([.][0-9]{1,2})?$' or
    (nullif(p_data->>'nilai_rapor_6','') is not null and p_data->>'nilai_rapor_6' !~ '^[0-9]{1,3}([.][0-9]{1,2})?$') then
    raise exception 'Nilai rata-rata rapor harus angka 0 sampai 100'; end if;
  v_rapor_4:=(p_data->>'nilai_rapor_4')::numeric;
  v_rapor_5:=(p_data->>'nilai_rapor_5')::numeric;
  v_rapor_6:=nullif(p_data->>'nilai_rapor_6','')::numeric;
  if v_rapor_4>100 or v_rapor_5>100 or v_rapor_6>100 then raise exception 'Nilai rata-rata rapor maksimal 100'; end if;
  if greatest(length(trim(coalesce(p_data->>'telepon_seluler_ayah',''))),
    length(trim(coalesce(p_data->>'whatsapp_ayah',''))),
    length(trim(coalesce(p_data->>'telepon_seluler_ibu',''))),
    length(trim(coalesce(p_data->>'whatsapp_ibu','')))) < 8 then
    raise exception 'Isi minimal satu kontak aktif ayah atau ibu'; end if;
end $$;
revoke all on function public.validasi_data_kip_pmb(jsonb) from public,anon,authenticated;

create function public.catat_data_kip_pmb(p_pendaftaran uuid,p_data jsonb)
returns void language plpgsql set search_path='' as $$
begin
  insert into public.data_kip_pendaftaran
    (pendaftaran_id,kode_prodi_2,nisn,jenis_kelamin,telepon_calon,telepon_orang_tua,whatsapp_orang_tua,
     nomor_kk,nama_ibu_kandung,nama_ayah,telepon_seluler_ayah,whatsapp_ayah,telepon_seluler_ibu,whatsapp_ibu,
     rt,rw,dusun,nilai_rapor_4,nilai_rapor_5,nilai_rapor_6,prestasi_khusus)
  values (p_pendaftaran,trim(p_data->>'kode_prodi_2'),trim(p_data->>'nisn'),trim(p_data->>'jenis_kelamin'),trim(p_data->>'telepon_calon'),trim(p_data->>'telepon_orang_tua'),
    trim(p_data->>'whatsapp_orang_tua'),trim(p_data->>'nomor_kk'),trim(p_data->>'nama_ibu_kandung'),
    trim(coalesce(p_data->>'nama_ayah','')),trim(coalesce(p_data->>'telepon_seluler_ayah','')),
    trim(coalesce(p_data->>'whatsapp_ayah','')),trim(coalesce(p_data->>'telepon_seluler_ibu','')),
    trim(coalesce(p_data->>'whatsapp_ibu','')),trim(p_data->>'rt'),
    trim(p_data->>'rw'),trim(p_data->>'dusun'),(p_data->>'nilai_rapor_4')::numeric,(p_data->>'nilai_rapor_5')::numeric,nullif(p_data->>'nilai_rapor_6','')::numeric,
    left(trim(coalesce(p_data->>'prestasi_khusus','')),1000));
end $$;
revoke all on function public.catat_data_kip_pmb(uuid,jsonb) from public,anon,authenticated;

create or replace function public.kirim_pendaftaran_kip(p_data jsonb,p_harga jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_id uuid;
  v_paket public.paket_biaya_pmb%rowtype;
  v_prodi_2 text:=trim(coalesce(p_data->>'kode_prodi_2',''));
begin
  if not public.calon_pmb_aktif() then raise exception 'Masuk sebagai calon mahasiswa aktif'; end if;
  select * into v_paket from public.paket_biaya_pmb
    where id=nullif(p_data->>'paket_biaya_id','')::uuid
      and konfigurasi_id=nullif(p_data->>'konfigurasi_id','')::uuid
      and kode_prodi=p_data->>'kode_prodi' and kelompok='kip' and hasil='menunggu' and aktif;
  if not found then raise exception 'Paket KIP tidak tersedia untuk Prodi 1'; end if;
  if v_prodi_2='' or v_prodi_2=v_paket.kode_prodi or not exists (
    select 1 from public.paket_biaya_pmb p where p.konfigurasi_id=v_paket.konfigurasi_id
      and p.kode_prodi=v_prodi_2 and p.kelompok='kip' and p.hasil='menunggu' and p.aktif
      and (p.gelombang_id is null or p.gelombang_id=v_paket.gelombang_id)
  ) then raise exception 'Pilih Prodi 2 KIP yang berbeda dan tersedia'; end if;
  perform public.validasi_data_kip_pmb(p_data);
  v_id:=public.kirim_pendaftaran_tahap2(p_data,p_harga);
  perform public.catat_data_kip_pmb(v_id,p_data);
  return v_id;
end $$;

-- Unggahan petugas baru dapat dibaca calon setelah terkait dengan pendaftarannya.
create policy berkas_pmb_baca_koreksi_kip_sendiri on storage.objects
for select to authenticated using (
 bucket_id='berkas-pmb' and (storage.foldername(name))[2]='koreksi-kip'
 and public.calon_pmb_aktif()
 and exists (
  select 1 from public.berkas_pendaftaran b join public.pendaftaran p on p.id=b.pendaftaran_id
  where b.lokasi_berkas=objects.name and p.pengguna_id=(select auth.uid())
 )
);

create function public.koreksi_pembiayaan_kip_pmb(
 p_admin uuid,p_pendaftaran uuid,p_paket uuid,p_data jsonb,p_alasan text
) returns void language plpgsql security definer set search_path='' as $$
declare
 v_p public.pendaftaran%rowtype;
 v_awal public.data_awal_pendaftaran%rowtype;
 v_paket public.paket_biaya_pmb%rowtype;
 v_tagihan public.tagihan%rowtype;
 v_syarat public.persyaratan_pmb%rowtype;
 v_prodi_asal public.program_studi%rowtype;
 v_gelombang uuid;
 v_prodi_2 text:=upper(trim(coalesce(p_data->>'kode_prodi_2','')));
 v_seleksi text:=trim(coalesce(p_data->>'dasar_seleksi',''));
 v_npsn text:=trim(coalesce(p_data->>'npsn',''));
 v_nik text;
 v_desil text:=trim(coalesce(p_data->>'desil',''));
 v_harga jsonb;
 v_docs jsonb:=coalesce(p_data->'berkas','[]'::jsonb);
 v_doc jsonb;
 v_jenis text;
 v_lokasi text;
 v_nama text;
 v_telepon text;
 v_wa text;
 v_biaya_sebelum bigint:=0;
begin
 if not exists(select 1 from public.pengguna where id=p_admin and peran='admin' and aktif) then
  raise exception 'Perubahan pembiayaan KIP hanya dapat dilakukan Admin aktif';
 end if;
 if jsonb_typeof(p_data) is distinct from 'object' or length(p_data::text)>16000
  or length(trim(coalesce(p_alasan,''))) not between 10 and 1000 then
  raise exception 'Lengkapi alasan koreksi antara 10 dan 1.000 karakter';
 end if;
 select * into v_p from public.pendaftaran where id=p_pendaftaran for update;
 if not found or v_p.status not in ('dikirim','diperiksa') or v_p.mundur_pada is not null then
  raise exception 'Pembiayaan hanya dapat dikoreksi sebelum keputusan penerimaan';
 end if;
 select * into v_awal from public.data_awal_pendaftaran where pendaftaran_id=p_pendaftaran for update;
 select * into v_prodi_asal from public.program_studi where kode=v_p.kode_prodi;
 if v_prodi_asal.jenjang is distinct from 'S1' or v_awal.jalur_masuk is distinct from 'non_rpl'
  or v_p.paket_biaya_id is not null
  or exists(select 1 from public.data_kip_pendaftaran where pendaftaran_id=p_pendaftaran) then
  raise exception 'Perubahan ini tersedia untuk calon S1 Non-RPL kelas pagi dengan pembiayaan Mandiri';
 end if;
 if not exists(select 1 from public.konfigurasi_pmb where id=v_p.konfigurasi_id and status='terbit') then
  raise exception 'Konfigurasi pendaftaran ini tidak sedang terbit';
 end if;
 v_gelombang:=public.gelombang_aktif_pmb(v_p.konfigurasi_id);
 select p.* into v_paket from public.paket_biaya_pmb p
 join public.program_studi ps on ps.kode=p.kode_prodi and ps.jenjang='S1'
 where p.id=p_paket and p.konfigurasi_id=v_p.konfigurasi_id and p.aktif and p.kelompok='kip'
  and p.jalur='non_rpl' and p.kelas='reguler' and p.cara_kuliah='tatap_muka' and p.hasil='menunggu'
  and p.tunggu_hasil and not p.ipi_saat_daftar and p.biaya_daftar=0
  and v_gelombang is not null and (p.gelombang_id is null or p.gelombang_id=v_gelombang)
 for share of p;
 if not found then raise exception 'Paket pengajuan KIP tidak tersedia pada gelombang aktif'; end if;
 if v_prodi_2=v_paket.kode_prodi or not exists (
  select 1 from public.paket_biaya_pmb p join public.program_studi ps on ps.kode=p.kode_prodi and ps.jenjang='S1'
  where p.konfigurasi_id=v_p.konfigurasi_id and p.kode_prodi=v_prodi_2 and p.kelompok='kip' and p.aktif
   and p.jalur='non_rpl' and p.kelas='reguler' and p.cara_kuliah='tatap_muka'
   and p.hasil='menunggu' and p.tunggu_hasil and p.program=v_paket.program
   and (p.gelombang_id is null or p.gelombang_id=v_gelombang)
 ) then raise exception 'Pilih prodi kedua KIP yang berbeda dan tersedia'; end if;
 if not exists(select 1 from public.pengaturan_prodi where konfigurasi_id=v_p.konfigurasi_id
  and kode_prodi=v_paket.kode_prodi and v_seleksi=any(seleksi)) then
  raise exception 'Dasar seleksi tidak tersedia untuk prodi tujuan';
 end if;
 if v_desil !~ '^[1-4]$' then raise exception 'Konfirmasikan Desil 1 sampai 4 berdasarkan berkas'; end if;
 if v_npsn !~ '^[0-9]{8}$' or (v_awal.npsn is distinct from v_npsn and not exists (
  select 1 from public.sekolah_asal_pmb s where s.npsn=v_npsn
   and lower(trim(s.nama))=lower(trim(v_p.asal_sekolah))
 )) then raise exception 'NPSN harus sesuai dengan asal sekolah pada pendaftaran'; end if;
 if v_awal.jenis_identitas is not null and v_awal.jenis_identitas<>'nik' then
  raise exception 'Pendaftaran KIP memerlukan data identitas NIK';
 end if;
 v_nik:=case when coalesce(v_awal.nomor_identitas,'') ~ '^[0-9]{16}$'
  then v_awal.nomor_identitas else trim(p_data->>'nomor_identitas') end;
 if coalesce(v_nik,'') !~ '^[0-9]{16}$' then raise exception 'Pendaftaran KIP memerlukan NIK 16 angka'; end if;
 if coalesce(v_p.telepon,'') !~ '^[+][1-9][0-9]{7,14}$' then
  raise exception 'Perbaiki nomor calon menggunakan format internasional melalui Koreksi Data';
 end if;
 v_telepon:=coalesce(nullif(trim(p_data->>'telepon_seluler_ibu'),''),nullif(trim(p_data->>'telepon_seluler_ayah'),''),
  nullif(trim(p_data->>'whatsapp_ibu'),''),nullif(trim(p_data->>'whatsapp_ayah'),''));
 v_wa:=coalesce(nullif(trim(p_data->>'whatsapp_ibu'),''),nullif(trim(p_data->>'whatsapp_ayah'),''),
  nullif(trim(p_data->>'telepon_seluler_ibu'),''),nullif(trim(p_data->>'telepon_seluler_ayah'),''));
 p_data:=p_data||jsonb_build_object('jenis_identitas','nik','npsn',v_npsn,'telepon_calon',v_p.telepon,
  'telepon_orang_tua',v_telepon,'whatsapp_orang_tua',v_wa,'kode_prodi_2',v_prodi_2);
 perform public.validasi_data_kip_pmb(p_data);

 if jsonb_typeof(v_docs) is distinct from 'array' then raise exception 'Daftar berkas KIP tidak valid'; end if;
 if jsonb_array_length(v_docs)>20 then raise exception 'Daftar berkas KIP tidak valid'; end if;
 for v_doc in select value from jsonb_array_elements(v_docs) loop
  v_jenis:=v_doc->>'jenis'; v_lokasi:=v_doc->>'lokasi'; v_nama:=trim(coalesce(v_doc->>'nama',''));
  select * into v_syarat from public.persyaratan_untuk_pilihan_klaim(
   v_p.konfigurasi_id,v_paket.kode_prodi,v_paket.id,v_seleksi,null) r where r.jenis=v_jenis limit 1;
  if not found or length(v_nama) not between 1 and 180 or v_lokasi is null or not starts_with(
   v_lokasi,p_admin::text||'/koreksi-kip/'||p_pendaftaran::text||'/'||v_jenis||'/'
  ) or not exists (
   select 1 from storage.objects o where o.bucket_id='berkas-pmb' and o.name=v_lokasi
    and o.metadata->>'mimetype'=any(v_syarat.format_berkas)
    and (o.metadata->>'size')::numeric between 1 and 6291456
  ) then raise exception 'Unggahan KIP belum tersedia atau formatnya tidak cocok'; end if;
  if exists(select 1 from public.berkas_pendaftaran where pendaftaran_id=p_pendaftaran and jenis=v_jenis) then
   raise exception 'Berkas sejenis sudah tersimpan. Muat ulang detail sebelum melanjutkan';
  end if;
  insert into public.berkas_pendaftaran(pendaftaran_id,jenis,lokasi_berkas,nama_asli)
   values(p_pendaftaran,v_jenis,v_lokasi,v_nama);
 end loop;
 if not exists(select 1 from public.berkas_pendaftaran where pendaftaran_id=p_pendaftaran and jenis='bukti_desil') then
  raise exception 'Unggah bukti Desil 1 sampai 4';
 end if;
 for v_syarat in select * from public.persyaratan_untuk_pilihan_klaim(
  v_p.konfigurasi_id,v_paket.kode_prodi,v_paket.id,v_seleksi,null) r where r.wajib
 loop
  if not exists(select 1 from public.berkas_pendaftaran where pendaftaran_id=p_pendaftaran and jenis=v_syarat.jenis) then
   raise exception 'Berkas KIP wajib belum tersedia: %',v_syarat.nama;
  end if;
 end loop;

 for v_tagihan in select * from public.tagihan where pendaftaran_id=p_pendaftaran for update loop
  if v_tagihan.jenis<>'pendaftaran' or v_tagihan.status<>'belum_bayar'
   or v_tagihan.nomor_keuangan is not null or v_tagihan.dikirim_keuangan_pada is not null
   or exists(select 1 from public.riwayat_verifikasi_pembayaran_pmb r where r.tagihan_id=v_tagihan.id) then
   raise exception 'Tagihan sudah diproses. Rekonsiliasi Keuangan diperlukan sebelum pindah ke KIP';
  end if;
  v_biaya_sebelum:=v_biaya_sebelum+v_tagihan.nominal;
  update public.tagihan set nominal=0,rincian=jsonb_build_array(jsonb_build_object(
   'kode','pendaftaran','nominal',0,'alasan','Pengajuan KIP Kuliah','nominal_sebelum',v_tagihan.nominal
  )) where id=v_tagihan.id;
 end loop;
 v_harga:=public.hitung_paket_biaya_pmb(v_paket.id,null);
 if v_harga is null then raise exception 'Tarif paket KIP belum tersedia'; end if;
 update public.pendaftaran set kode_prodi=v_paket.kode_prodi,paket_biaya_id=v_paket.id,
  hasil_pembiayaan='menunggu',dasar_seleksi=v_seleksi,cara_kuliah=v_paket.cara_kuliah,
  gelombang_id=v_gelombang,rincian_biaya=v_harga,seleksi_terverifikasi=null,alumni_terverifikasi=null
 where id=p_pendaftaran;
 update public.data_awal_pendaftaran set nisn=trim(p_data->>'nisn'),npsn=v_npsn,
  jenis_identitas='nik',nomor_identitas=v_nik,pembiayaan_diminati='KIP Kuliah' where pendaftaran_id=p_pendaftaran;
 perform public.catat_data_kip_pmb(p_pendaftaran,p_data);
 insert into public.koreksi_pilihan_pmb(pendaftaran_id,sebelum,sesudah,alasan,petugas_id)
 values(p_pendaftaran,
  jsonb_build_object('prodi',v_p.kode_prodi,'jalur_masuk','non_rpl','kelas','reguler','pembiayaan','Mandiri',
   'seleksi',v_p.dasar_seleksi,'paket',v_p.paket_biaya_id,'biaya_daftar',v_biaya_sebelum),
  jsonb_build_object('prodi',v_paket.kode_prodi,'jalur_masuk','non_rpl','kelas','reguler','pembiayaan','KIP Kuliah',
   'seleksi',v_seleksi,'paket',v_paket.id,'prodi_kip_2',v_prodi_2,'desil',v_desil,'hasil_pembiayaan','menunggu','biaya_daftar',0),
  trim(p_alasan),p_admin);
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id)
 values(p_pendaftaran,v_p.status,'Koreksi pembiayaan ke KIP Kuliah · menunggu seleksi. '||trim(p_alasan),p_admin);
end $$;
revoke all on function public.koreksi_pembiayaan_kip_pmb(uuid,uuid,uuid,jsonb,text) from public,anon,authenticated;
grant execute on function public.koreksi_pembiayaan_kip_pmb(uuid,uuid,uuid,jsonb,text) to service_role;
