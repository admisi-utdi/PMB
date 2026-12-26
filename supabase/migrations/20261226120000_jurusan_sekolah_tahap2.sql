-- Jurusan asal sekolah menjadi bagian dari snapshot pendaftaran Tahap 2.
alter table public.data_awal_pendaftaran
  add column jenis_sekolah text,
  add column jurusan_sekolah text,
  add constraint data_awal_jenis_sekolah_check check (jenis_sekolah is null or jenis_sekolah in ('SMA','SMK','MA')),
  add constraint data_awal_jurusan_sekolah_check check (jurusan_sekolah is null or length(trim(jurusan_sekolah)) between 2 and 120);

create or replace function public.kirim_pendaftaran_tahap2(p_data jsonb,p_harga jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid;v_jenis text:=p_data->>'jenis_identitas';v_nomor text:=upper(trim(coalesce(p_data->>'nomor_identitas','')));
 v_tanggal date;v_p public.pendaftaran%rowtype;v_klaim text;v_cara text;v_kutipan jsonb;
 v_jenis_sekolah text:=nullif(trim(coalesce(p_data->>'jenis_sekolah','')),'');
 v_jurusan_sekolah text:=nullif(trim(coalesce(p_data->>'jurusan_sekolah','')),'');
begin
 if not public.calon_pmb_aktif() then raise exception 'Masuk sebagai calon mahasiswa aktif'; end if;
 if p_data is null or jsonb_typeof(p_data)<>'object' then raise exception 'Data pribadi belum lengkap'; end if;
 if v_jenis is null or v_jenis not in ('nik','paspor') or
  (v_jenis='nik' and v_nomor !~ '^[0-9]{16}$') or (v_jenis='paspor' and v_nomor !~ '^[A-Z0-9]{5,20}$') then
  raise exception 'NIK harus 16 angka atau nomor paspor 5–20 karakter'; end if;
 v_tanggal:=nullif(p_data->>'tanggal_lahir','')::date;
 if length(trim(coalesce(p_data->>'tempat_lahir',''))) < 2 or v_tanggal is null or
  v_tanggal < date '1900-01-01' or v_tanggal > current_date or
  length(trim(coalesce(p_data->>'agama',''))) < 2 or
  length(trim(coalesce(p_data->>'alamat_tinggal',''))) < 8 or
  length(trim(coalesce(p_data->>'desa_kelurahan_tinggal',''))) < 2 or
  length(trim(coalesce(p_data->>'kecamatan_tinggal',''))) < 2 or
  length(trim(coalesce(p_data->>'kabupaten_tinggal',''))) < 2 or
  length(trim(coalesce(p_data->>'provinsi_tinggal',''))) < 2 then
  raise exception 'Lengkapi tempat dan tanggal lahir, agama, serta alamat tinggal'; end if;
 if (v_jenis_sekolah is null) <> (v_jurusan_sekolah is null) or
  (v_jenis_sekolah is not null and v_jenis_sekolah not in ('SMA','SMK','MA')) or
  (v_jurusan_sekolah is not null and length(v_jurusan_sekolah) not between 2 and 120) then
  raise exception 'Jenis sekolah dan jurusan tidak valid'; end if;
 v:=public.kirim_pendaftaran_dinamis(p_data,p_harga);
 update public.data_awal_pendaftaran set
  jenis_identitas=v_jenis,nomor_identitas=v_nomor,tempat_lahir=trim(p_data->>'tempat_lahir'),tanggal_lahir=v_tanggal,
  agama=trim(p_data->>'agama'),alamat_tinggal=trim(p_data->>'alamat_tinggal'),
  desa_kelurahan_tinggal=trim(p_data->>'desa_kelurahan_tinggal'),kecamatan_tinggal=trim(p_data->>'kecamatan_tinggal'),
  kabupaten_tinggal=trim(p_data->>'kabupaten_tinggal'),provinsi_tinggal=trim(p_data->>'provinsi_tinggal'),
  jenis_sekolah=v_jenis_sekolah,jurusan_sekolah=v_jurusan_sekolah
 where pendaftaran_id=v;
 select * into v_p from public.pendaftaran where id=v;
 if v_p.paket_biaya_id is null and exists(select 1 from public.program_studi where kode=v_p.kode_prodi and jenjang='S2') then
  v_cara:=p_data->>'cara_bayar_s2';v_klaim:=p_data->>'klaim_biaya_s2';
  if v_cara is null or v_klaim is null or v_cara not in ('bulanan','semesteran','lunas') or v_klaim not in ('umum','alumni','alumni_terbaik') then
   raise exception 'Pilih cara bayar dan kategori biaya S2'; end if;
  v_kutipan:=public.hitung_biaya_s2(v_p.konfigurasi_id,v_p.kode_prodi,v_cara,'umum');
  update public.pendaftaran set cara_bayar_s2=v_cara,klaim_biaya_s2=v_klaim,kategori_biaya_s2='umum',
   verifikasi_biaya_s2=(v_klaim='umum'),alumni_utdi=(v_klaim<>'umum'),rincian_biaya=v_kutipan where id=v;
 end if;
 return v;
end $$;

