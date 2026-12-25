-- Referensi wilayah untuk pilihan alamat berjenjang.
-- Kode disimpan sebagai teks agar titik dan nol awal kode resmi tetap utuh.
-- Data diimpor terpisah setelah sumber dan versi referensinya dipastikan.
create table public.wilayah_provinsi (
  kode text primary key check (length(trim(kode)) between 2 and 20),
  nama text not null check (length(trim(nama)) between 2 and 120),
  aktif boolean not null default true
);

create table public.wilayah_kabupaten_kota (
  kode text primary key check (length(trim(kode)) between 2 and 20),
  provinsi_kode text not null references public.wilayah_provinsi(kode),
  nama text not null check (length(trim(nama)) between 2 and 120),
  jenis text not null check (jenis in ('kabupaten', 'kota')),
  aktif boolean not null default true
);
create index wilayah_kabupaten_kota_provinsi_nama
  on public.wilayah_kabupaten_kota (provinsi_kode, nama, kode);

create table public.wilayah_kecamatan (
  kode text primary key check (length(trim(kode)) between 2 and 20),
  kabupaten_kota_kode text not null references public.wilayah_kabupaten_kota(kode),
  nama text not null check (length(trim(nama)) between 2 and 120),
  aktif boolean not null default true
);
create index wilayah_kecamatan_kabupaten_nama
  on public.wilayah_kecamatan (kabupaten_kota_kode, nama, kode);

create table public.wilayah_desa_kelurahan (
  kode text primary key check (length(trim(kode)) between 2 and 20),
  kecamatan_kode text not null references public.wilayah_kecamatan(kode),
  nama text not null check (length(trim(nama)) between 2 and 120),
  jenis text not null check (jenis in ('desa', 'kelurahan')),
  aktif boolean not null default true
);
create index wilayah_desa_kelurahan_kecamatan_nama
  on public.wilayah_desa_kelurahan (kecamatan_kode, nama, kode);

create table public.sumber_wilayah_indonesia (
  id boolean primary key default true check (id),
  penerbit text not null,
  judul text not null,
  versi text not null,
  alamat_sumber text not null,
  diimpor_pada timestamptz not null default now()
);

alter table public.wilayah_provinsi enable row level security;
alter table public.wilayah_kabupaten_kota enable row level security;
alter table public.wilayah_kecamatan enable row level security;
alter table public.wilayah_desa_kelurahan enable row level security;
alter table public.sumber_wilayah_indonesia enable row level security;

revoke all on public.wilayah_provinsi, public.wilayah_kabupaten_kota,
  public.wilayah_kecamatan, public.wilayah_desa_kelurahan,
  public.sumber_wilayah_indonesia from public, anon, authenticated;
grant select on public.wilayah_provinsi, public.wilayah_kabupaten_kota,
  public.wilayah_kecamatan, public.wilayah_desa_kelurahan,
  public.sumber_wilayah_indonesia to anon, authenticated;

create policy baca_wilayah_provinsi on public.wilayah_provinsi
  for select to anon, authenticated using (aktif);
create policy baca_wilayah_kabupaten_kota on public.wilayah_kabupaten_kota
  for select to anon, authenticated using (aktif);
create policy baca_wilayah_kecamatan on public.wilayah_kecamatan
  for select to anon, authenticated using (aktif);
create policy baca_wilayah_desa_kelurahan on public.wilayah_desa_kelurahan
  for select to anon, authenticated using (aktif);
create policy baca_sumber_wilayah on public.sumber_wilayah_indonesia
  for select to anon, authenticated using (true);
