-- Paket S1 Non-RPL menyimpan dasar seleksi yang dipilih calon.
-- Persyaratan berkas diperiksa menggunakan dasar seleksi yang sama.
begin;
create or replace function public.kirim_pendaftaran_dinamis(p_data jsonb,p_harga jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_user uuid:=auth.uid(); v_email text; v_paket public.paket_biaya_pmb%rowtype;
  v_konfigurasi public.konfigurasi_pmb%rowtype; v_prodi public.program_studi%rowtype;
  v_paket_id uuid; v_konfigurasi_id uuid; v_kode_prodi text; v_jalur text; v_seleksi text;
  v_nama text:=trim(coalesce(p_data->>'nama',''));
  v_telepon text:=trim(coalesce(p_data->>'telepon',''));
  v_asal text:=trim(coalesce(p_data->>'asal_sekolah',''));
  v_kota text:=trim(coalesce(p_data->>'kota_kabupaten_asal',''));
  v_provinsi text:=trim(coalesce(p_data->>'provinsi_asal',''));
  v_npsn text:=nullif(trim(coalesce(p_data->>'npsn','')),'');
  v_docs jsonb:=coalesce(p_data->'berkas','[]'::jsonb); v_doc jsonb; v_rule public.persyaratan_pmb%rowtype;
  v_path text; v_namafile text; v_mime text; v_id uuid; v_pilihan jsonb;
begin
  if v_user is null or not public.calon_pmb_aktif() then raise exception 'Masuk sebagai calon mahasiswa aktif'; end if;
  if p_data is null or jsonb_typeof(p_data)<>'object' or p_harga is null or jsonb_typeof(v_docs)<>'array' then
    raise exception 'Data pendaftaran tidak lengkap'; end if;
  if length(v_nama)<3 or length(v_asal)<2 or length(v_kota)<2 or length(v_provinsi)<2 then
    raise exception 'Lengkapi nama dan asal pendidikan'; end if;
  if v_telepon !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'Nomor WhatsApp internasional tidak valid'; end if;
  if coalesce((p_data->>'setuju_dihubungi')::boolean,false) is not true then
    raise exception 'Persetujuan kontak diperlukan'; end if;
  if v_npsn is not null and v_npsn !~ '^[0-9]{8}$' then raise exception 'NPSN harus 8 angka'; end if;
  select email into v_email from auth.users where id=v_user and email_confirmed_at is not null;
  if v_email is null then raise exception 'Konfirmasikan email akun terlebih dahulu'; end if;
  v_paket_id:=nullif(p_data->>'paket_biaya_id','')::uuid;
  if v_paket_id is not null then
    select * into v_paket from public.paket_biaya_pmb where id=v_paket_id and aktif for share;
    if not found then raise exception 'Paket tidak tersedia'; end if;
    v_jalur:=v_paket.jalur; v_konfigurasi_id:=v_paket.konfigurasi_id;
    v_kode_prodi:=v_paket.kode_prodi; v_seleksi:=case when v_jalur='rpl' then 'asesmen_rpl' else nullif(p_data->>'dasar_seleksi','') end;
  else
    v_jalur:='non_rpl'; v_konfigurasi_id:=nullif(p_data->>'konfigurasi_id','')::uuid;
    v_kode_prodi:=p_data->>'kode_prodi'; v_seleksi:=p_data->>'dasar_seleksi';
  end if;
  select * into v_konfigurasi from public.konfigurasi_pmb where id=v_konfigurasi_id and status='terbit';
  select * into v_prodi from public.program_studi where kode=v_kode_prodi;
  if v_konfigurasi.id is null or v_prodi.kode is null then raise exception 'Pilihan PMB tidak valid'; end if;
  if v_paket_id is not null and v_jalur='non_rpl' and v_prodi.jenjang='S1' and not exists(
    select 1 from public.pengaturan_prodi pp where pp.konfigurasi_id=v_konfigurasi_id
      and pp.kode_prodi=v_kode_prodi and v_seleksi=any(pp.seleksi)) then
    raise exception 'Pilih dasar seleksi yang dibuka untuk program studi'; end if;
  if v_paket_id is not null and v_prodi.jenjang='S2' and v_jalur='non_rpl' then v_seleksi:='paket_khusus'; end if;
  if v_jalur='non_rpl' and v_prodi.jenjang='S1' and v_npsn is not null
    and not exists(select 1 from public.sekolah_asal_pmb where npsn=v_npsn and nama=v_asal) then
    raise exception 'NPSN tidak cocok dengan sekolah yang dipilih'; end if;
  for v_rule in select * from public.persyaratan_untuk_pilihan_klaim(v_konfigurasi_id,v_kode_prodi,v_paket_id,v_seleksi,p_data->>'klaim_biaya_s2') loop
    if v_rule.wajib and not exists(select 1 from jsonb_array_elements(v_docs) d where d->>'jenis'=v_rule.jenis) then
      raise exception 'Berkas wajib belum diunggah: %',v_rule.nama; end if;
  end loop;
  if jsonb_array_length(v_docs)>20 or (select count(distinct d->>'jenis') from jsonb_array_elements(v_docs) d)<>jsonb_array_length(v_docs) then
    raise exception 'Daftar berkas tidak valid'; end if;
  for v_doc in select value from jsonb_array_elements(v_docs) loop
    select * into v_rule from public.persyaratan_untuk_pilihan_klaim(v_konfigurasi_id,v_kode_prodi,v_paket_id,v_seleksi,p_data->>'klaim_biaya_s2')
      where jenis=v_doc->>'jenis' limit 1;
    if not found then raise exception 'Jenis berkas tidak tersedia untuk pilihan ini'; end if;
    v_path:=v_doc->>'lokasi'; v_namafile:=trim(coalesce(v_doc->>'nama',''));
    if left(v_path,length(v_user::text)+1)<>v_user::text||'/' or length(v_namafile) not between 3 and 180 then
      raise exception 'Berkas tidak valid'; end if;
    if position('/drive/' in v_path)>0 then
      select u.mime into v_mime from public.unggahan_drive_pmb u
        where u.lokasi_berkas=v_path and u.pengguna_id=v_user and u.jenis=v_rule.jenis
          and u.pendaftaran_id is null and u.dibuat_pada>now()-interval '24 hours'
        for update;
    else
      select metadata->>'mimetype' into v_mime from storage.objects
        where bucket_id='berkas-pmb' and name=v_path and owner_id=v_user::text;
    end if;
    if v_mime is null or not (v_mime=any(v_rule.format_berkas)) then
      raise exception 'Berkas % tidak ditemukan atau formatnya salah',v_rule.nama; end if;
  end loop;
  if length(coalesce(p_data->>'catatan_calon',''))>1000 then raise exception 'Catatan terlalu panjang'; end if;
  if v_paket_id is null then
    v_id:=public.kirim_pendaftaran_dengan_klaim(v_konfigurasi_id,v_kode_prodi,v_seleksi,p_data->>'cara_kuliah',
      v_nama,v_telepon,v_asal,p_harga,coalesce((p_data->>'alumni_utdi')::boolean,false),coalesce(p_data->>'identitas_alumni',''));
  else
    v_id:=public.kirim_pendaftaran_paket(v_paket_id,v_nama,v_telepon,v_asal,p_harga);
    if v_jalur='non_rpl' and v_prodi.jenjang='S1' then
      update public.pendaftaran set dasar_seleksi=v_seleksi where id=v_id;
    end if;
  end if;
  v_pilihan:=jsonb_build_object('konfigurasi',v_konfigurasi.nama,'program_studi',v_prodi.nama,
    'jalur_masuk',v_jalur,'dasar_seleksi',v_seleksi,'paket',case when v_paket_id is null then null else v_paket.nama end,
    'gelombang_id',(select gelombang_id from public.pendaftaran where id=v_id),
    'rincian_biaya',(select rincian_biaya from public.pendaftaran where id=v_id));
  insert into public.data_awal_pendaftaran(pendaftaran_id,email,jalur_masuk,npsn,kota_kabupaten_asal,provinsi_asal,
    status_kelulusan,tahun_lulus,pembiayaan_diminati,sumber_informasi,catatan_calon,persetujuan_kontak_pada,
    pilihan_saat_daftar,persyaratan_saat_daftar)
  values(v_id,lower(v_email),v_jalur,v_npsn,v_kota,v_provinsi,null,null,
    nullif(trim(coalesce(p_data->>'pembiayaan_diminati','')),''),nullif(trim(coalesce(p_data->>'sumber_informasi','')),''),
    trim(coalesce(p_data->>'catatan_calon','')),now(),v_pilihan,
    coalesce((select jsonb_agg(jsonb_build_object('jenis',r.jenis,'nama',r.nama,'wajib',r.wajib,'keterangan',r.keterangan) order by r.urutan)
      from public.persyaratan_untuk_pilihan_klaim(v_konfigurasi_id,v_kode_prodi,v_paket_id,v_seleksi,p_data->>'klaim_biaya_s2') r),'[]'::jsonb));
  for v_doc in select value from jsonb_array_elements(v_docs) loop
    insert into public.berkas_pendaftaran(pendaftaran_id,jenis,lokasi_berkas,nama_asli)
    values(v_id,v_doc->>'jenis',v_doc->>'lokasi',trim(v_doc->>'nama'));
    update public.unggahan_drive_pmb set pendaftaran_id=v_id
      where lokasi_berkas=v_doc->>'lokasi' and pengguna_id=v_user and pendaftaran_id is null;
  end loop;
  return v_id;
end $$;
commit;
