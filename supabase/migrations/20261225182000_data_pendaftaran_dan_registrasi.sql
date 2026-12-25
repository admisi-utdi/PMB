-- Tahap 2: biodata pribadi dikirim bersama pendaftaran dalam satu transaksi.
alter table public.data_awal_pendaftaran
 add column jenis_identitas text,
 add column nomor_identitas text,
 add column tempat_lahir text,
 add column tanggal_lahir date,
 add column agama text,
 add column alamat_tinggal text,
 add column desa_kelurahan_tinggal text,
 add column kecamatan_tinggal text,
 add column kabupaten_tinggal text,
 add column provinsi_tinggal text;

alter table public.data_awal_pendaftaran
 add constraint identitas_pmb_jenis_check check (jenis_identitas is null or jenis_identitas in ('nik','paspor')),
 add constraint identitas_pmb_nomor_check check (
  nomor_identitas is null or
  (jenis_identitas='nik' and nomor_identitas ~ '^[0-9]{16}$') or
  (jenis_identitas='paspor' and nomor_identitas ~ '^[A-Za-z0-9]{5,20}$')
 );

create function public.kirim_pendaftaran_tahap2(p_data jsonb,p_harga jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid; v_jenis text:=p_data->>'jenis_identitas'; v_nomor text:=upper(trim(coalesce(p_data->>'nomor_identitas','')));
begin
 if not public.calon_pmb_aktif() then raise exception 'Masuk sebagai calon mahasiswa aktif'; end if;
 if p_data is null or jsonb_typeof(p_data)<>'object' then raise exception 'Data pribadi belum lengkap'; end if;
 if v_jenis not in ('nik','paspor') or
  (v_jenis='nik' and v_nomor !~ '^[0-9]{16}$') or
  (v_jenis='paspor' and v_nomor !~ '^[A-Z0-9]{5,20}$') then
  raise exception 'NIK harus 16 angka atau nomor paspor 5–20 karakter';
 end if;
 if length(trim(coalesce(p_data->>'tempat_lahir',''))) < 2 or
  nullif(p_data->>'tanggal_lahir','')::date not between date '1900-01-01' and current_date or
  length(trim(coalesce(p_data->>'agama',''))) < 2 or
  length(trim(coalesce(p_data->>'alamat_tinggal',''))) < 8 or
  length(trim(coalesce(p_data->>'desa_kelurahan_tinggal',''))) < 2 or
  length(trim(coalesce(p_data->>'kecamatan_tinggal',''))) < 2 or
  length(trim(coalesce(p_data->>'kabupaten_tinggal',''))) < 2 or
  length(trim(coalesce(p_data->>'provinsi_tinggal',''))) < 2 then
  raise exception 'Lengkapi tempat dan tanggal lahir, agama, serta alamat tinggal';
 end if;
 v:=public.kirim_pendaftaran_dinamis(p_data,p_harga);
 update public.data_awal_pendaftaran set
  jenis_identitas=v_jenis,nomor_identitas=v_nomor,
  tempat_lahir=trim(p_data->>'tempat_lahir'),tanggal_lahir=(p_data->>'tanggal_lahir')::date,
  agama=trim(p_data->>'agama'),alamat_tinggal=trim(p_data->>'alamat_tinggal'),
  desa_kelurahan_tinggal=trim(p_data->>'desa_kelurahan_tinggal'),
  kecamatan_tinggal=trim(p_data->>'kecamatan_tinggal'),
  kabupaten_tinggal=trim(p_data->>'kabupaten_tinggal'),
  provinsi_tinggal=trim(p_data->>'provinsi_tinggal')
 where pendaftaran_id=v;
 return v;
end $$;
revoke all on function public.kirim_pendaftaran_tahap2(jsonb,jsonb) from public,anon;
grant execute on function public.kirim_pendaftaran_tahap2(jsonb,jsonb) to authenticated;

-- Tahap 3: data registrasi disimpan terpisah dari data seleksi.
create table public.registrasi_lanjutan (
 pendaftaran_id uuid primary key references public.pendaftaran(id) on delete cascade,
 nama_ayah text not null default '', telepon_ayah text not null default '',
 pekerjaan_ayah text not null default '', penghasilan_ayah bigint,
 alamat_ayah text not null default '', desa_kelurahan_ayah text not null default '',
 kecamatan_ayah text not null default '', kabupaten_ayah text not null default '',
 provinsi_ayah text not null default '',
 nama_ibu text not null default '', telepon_ibu text not null default '',
 pekerjaan_ibu text not null default '', penghasilan_ibu bigint,
 alamat_ibu text not null default '', desa_kelurahan_ibu text not null default '',
 kecamatan_ibu text not null default '', kabupaten_ibu text not null default '',
 provinsi_ibu text not null default '',
 jumlah_saudara_kandung integer,
 jenis_pendidikan text not null default '', nama_institusi text not null default '',
 jurusan_atau_prodi text not null default '', nomor_ijazah text not null default '',
 tahun_lulus integer,
 diperbarui_pada timestamptz not null default now(),
 check (penghasilan_ayah is null or penghasilan_ayah >= 0),
 check (penghasilan_ibu is null or penghasilan_ibu >= 0),
 check (jumlah_saudara_kandung is null or jumlah_saudara_kandung between 0 and 30),
 check (tahun_lulus is null or tahun_lulus between 1950 and 2200)
);
alter table public.registrasi_lanjutan enable row level security;
revoke all on public.registrasi_lanjutan from public,anon,authenticated;
grant select on public.registrasi_lanjutan to authenticated;
create policy baca_registrasi_lanjutan on public.registrasi_lanjutan for select to authenticated
using (exists(select 1 from public.pendaftaran p where p.id=pendaftaran_id
 and ((p.pengguna_id=(select auth.uid()) and public.calon_pmb_aktif()) or public.petugas_pmb())));

create function public.simpan_registrasi_lanjutan(p_pendaftaran uuid,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare v_p public.pendaftaran%rowtype;
begin
 select * into v_p from public.pendaftaran where id=p_pendaftaran and pengguna_id=auth.uid() for update;
 if not found or not public.calon_pmb_aktif() then raise exception 'Pendaftaran tidak tersedia untuk akun ini'; end if;
 if v_p.status<>'diterima' then raise exception 'Data registrasi dapat diisi setelah dinyatakan diterima'; end if;
 if p_data is null or jsonb_typeof(p_data)<>'object' then raise exception 'Data registrasi tidak valid'; end if;
 if length(p_data::text)>12000 then raise exception 'Data registrasi terlalu panjang'; end if;
 if nullif(p_data->>'jumlah_saudara_kandung','')::integer not between 0 and 30 then
  raise exception 'Jumlah saudara kandung harus 0–30'; end if;
 insert into public.registrasi_lanjutan (
  pendaftaran_id,nama_ayah,telepon_ayah,pekerjaan_ayah,penghasilan_ayah,
  alamat_ayah,desa_kelurahan_ayah,kecamatan_ayah,kabupaten_ayah,provinsi_ayah,
  nama_ibu,telepon_ibu,pekerjaan_ibu,penghasilan_ibu,
  alamat_ibu,desa_kelurahan_ibu,kecamatan_ibu,kabupaten_ibu,provinsi_ibu,
  jumlah_saudara_kandung,jenis_pendidikan,nama_institusi,jurusan_atau_prodi,
  nomor_ijazah,tahun_lulus,diperbarui_pada)
 values (
  p_pendaftaran,trim(coalesce(p_data->>'nama_ayah','')),trim(coalesce(p_data->>'telepon_ayah','')),
  trim(coalesce(p_data->>'pekerjaan_ayah','')),nullif(p_data->>'penghasilan_ayah','')::bigint,
  trim(coalesce(p_data->>'alamat_ayah','')),trim(coalesce(p_data->>'desa_kelurahan_ayah','')),
  trim(coalesce(p_data->>'kecamatan_ayah','')),trim(coalesce(p_data->>'kabupaten_ayah','')),
  trim(coalesce(p_data->>'provinsi_ayah','')),
  trim(coalesce(p_data->>'nama_ibu','')),trim(coalesce(p_data->>'telepon_ibu','')),
  trim(coalesce(p_data->>'pekerjaan_ibu','')),nullif(p_data->>'penghasilan_ibu','')::bigint,
  trim(coalesce(p_data->>'alamat_ibu','')),trim(coalesce(p_data->>'desa_kelurahan_ibu','')),
  trim(coalesce(p_data->>'kecamatan_ibu','')),trim(coalesce(p_data->>'kabupaten_ibu','')),
  trim(coalesce(p_data->>'provinsi_ibu','')),
  nullif(p_data->>'jumlah_saudara_kandung','')::integer,
  trim(coalesce(p_data->>'jenis_pendidikan','')),trim(coalesce(p_data->>'nama_institusi','')),
  trim(coalesce(p_data->>'jurusan_atau_prodi','')),trim(coalesce(p_data->>'nomor_ijazah','')),
  nullif(p_data->>'tahun_lulus','')::integer,now())
 on conflict (pendaftaran_id) do update set
  nama_ayah=excluded.nama_ayah,telepon_ayah=excluded.telepon_ayah,
  pekerjaan_ayah=excluded.pekerjaan_ayah,penghasilan_ayah=excluded.penghasilan_ayah,
  alamat_ayah=excluded.alamat_ayah,desa_kelurahan_ayah=excluded.desa_kelurahan_ayah,
  kecamatan_ayah=excluded.kecamatan_ayah,kabupaten_ayah=excluded.kabupaten_ayah,
  provinsi_ayah=excluded.provinsi_ayah,
  nama_ibu=excluded.nama_ibu,telepon_ibu=excluded.telepon_ibu,
  pekerjaan_ibu=excluded.pekerjaan_ibu,penghasilan_ibu=excluded.penghasilan_ibu,
  alamat_ibu=excluded.alamat_ibu,desa_kelurahan_ibu=excluded.desa_kelurahan_ibu,
  kecamatan_ibu=excluded.kecamatan_ibu,kabupaten_ibu=excluded.kabupaten_ibu,
  provinsi_ibu=excluded.provinsi_ibu,
  jumlah_saudara_kandung=excluded.jumlah_saudara_kandung,
  jenis_pendidikan=excluded.jenis_pendidikan,nama_institusi=excluded.nama_institusi,
  jurusan_atau_prodi=excluded.jurusan_atau_prodi,nomor_ijazah=excluded.nomor_ijazah,
  tahun_lulus=excluded.tahun_lulus,diperbarui_pada=now();
end $$;
revoke all on function public.simpan_registrasi_lanjutan(uuid,jsonb) from public,anon;
grant execute on function public.simpan_registrasi_lanjutan(uuid,jsonb) to authenticated;
