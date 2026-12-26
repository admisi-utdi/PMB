-- Program Keahlian, Lampiran I Kepmendikbudristek 244/M/2024, halaman PDF 4-9.
-- Hanya kolom Program Keahlian; bukan Konsentrasi Keahlian.
create table public.program_keahlian_sekolah_pmb (
 kode text primary key,
 nama text not null unique,
 halaman_sumber integer not null check (halaman_sumber between 4 and 9),
 aktif boolean not null default true
);
alter table public.program_keahlian_sekolah_pmb enable row level security;
create policy baca_program_keahlian_sekolah_pmb on public.program_keahlian_sekolah_pmb
 for select to anon,authenticated using (aktif);
grant select on public.program_keahlian_sekolah_pmb to anon,authenticated;

insert into public.program_keahlian_sekolah_pmb(kode,nama,halaman_sumber) values
 ('1.1','Teknik Perawatan Gedung',4),
 ('1.2','Konstruksi dan Perawatan Bangunan Sipil',4),
 ('1.3','Teknik Konstruksi dan Perumahan',4),
 ('1.4','Desain Pemodelan dan Informasi Bangunan',4),
 ('1.5','Teknik Furnitur',4),
 ('2.1','Teknik Mesin',4),
 ('2.2','Teknik Otomotif',4),
 ('2.3','Teknik Pengelasan dan Fabrikasi Logam',5),
 ('2.4','Teknik Logistik',5),
 ('2.5','Teknik Elektronika',5),
 ('2.6','Teknik Pesawat Udara',5),
 ('2.7','Teknik Konstruksi Kapal',5),
 ('2.8','Kimia Analisis',5),
 ('2.9','Teknik Kimia Industri',5),
 ('2.10','Teknik Tekstil',6),
 ('3.1','Teknik Ketenagalistrikan',6),
 ('3.2','Teknik Energi Terbarukan',6),
 ('3.3','Teknik Geospasial',6),
 ('3.4','Teknik Geologi Pertambangan',6),
 ('3.5','Teknik Perminyakan',6),
 ('4.1','Pengembangan Perangkat Lunak dan Gim',6),
 ('4.2','Teknik Jaringan Komputer dan Telekomunikasi',7),
 ('5.1','Layanan Kesehatan',7),
 ('5.2','Teknik Laboratorium Medik',7),
 ('5.3','Teknologi Farmasi',7),
 ('5.4','Pekerjaan Sosial',7),
 ('6.1','Agribisnis Tanaman',7),
 ('6.2','Agribisnis Ternak',7),
 ('6.3','Agribisnis Perikanan',7),
 ('6.4','Usaha Pertanian Terpadu',7),
 ('6.5','Agriteknologi Pengolahan Hasil Pertanian',8),
 ('6.6','Kehutanan',8),
 ('7.1','Teknika Kapal Penangkap Ikan',8),
 ('7.2','Nautika Kapal Penangkap Ikan',8),
 ('7.3','Teknika Kapal Niaga',8),
 ('7.4','Nautika Kapal Niaga',8),
 ('8.1','Pemasaran',8),
 ('8.2','Manajemen Perkantoran dan Layanan Bisnis',8),
 ('8.3','Akuntansi dan Keuangan Lembaga',8),
 ('9.1','Usaha Layanan Pariwisata',8),
 ('9.2','Perhotelan',8),
 ('9.3','Kuliner',8),
 ('9.4','Kecantikan dan Spa',8),
 ('10.1','Seni Rupa',8),
 ('10.2','Desain Komunikasi Visual',8),
 ('10.3','Desain dan Produksi Kriya',8),
 ('10.4','Seni Pertunjukan',9),
 ('10.5','Broadcasting dan Perfilman',9),
 ('10.6','Animasi',9),
 ('10.7','Busana',9);

alter table public.data_awal_pendaftaran drop constraint data_awal_jenis_sekolah_check;
alter table public.data_awal_pendaftaran add constraint data_awal_jenis_sekolah_check
 check (jenis_sekolah is null or jenis_sekolah in ('SMA','SMK','MA','PKBM/PAKET C'));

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
  (v_jenis_sekolah is not null and v_jenis_sekolah not in ('SMA','SMK','MA','PKBM/PAKET C')) or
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

