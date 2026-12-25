create table public.sesi_unggah_drive_pmb (
 id uuid primary key default gen_random_uuid(),
 pengguna_id uuid not null references auth.users(id) on delete cascade,
 jenis text not null,
 mime text not null check (mime in ('application/pdf','image/jpeg','image/png')),
 nama_asli text not null,
 ukuran integer not null check (ukuran between 1 and 6291456),
 offset_terkirim integer not null default 0,
 url_sesi text not null,
 dibuat_pada timestamptz not null default now()
);
alter table public.sesi_unggah_drive_pmb enable row level security;
revoke all on public.sesi_unggah_drive_pmb from public,anon,authenticated;
create index sesi_unggah_drive_pmb_pengguna_idx on public.sesi_unggah_drive_pmb(pengguna_id,dibuat_pada);
