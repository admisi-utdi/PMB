-- NIM dicatat manual oleh petugas. PDF disimpan dalam folder calon di Drive.
create table public.penerbitan_nim_pmb (
 pendaftaran_id uuid primary key references public.pendaftaran(id) on delete cascade,
 nim text not null unique check (nim ~ '^[A-Z0-9]{5,20}$'),
 id_drive text unique,
 nama_berkas text,
 petugas_id uuid not null references public.pengguna(id),
 catatan_pemeriksaan text not null check (length(trim(catatan_pemeriksaan))>=10),
 diterbitkan_pada timestamptz not null default now()
);
alter table public.penerbitan_nim_pmb enable row level security;
revoke all on public.penerbitan_nim_pmb from public,anon,authenticated;
grant select on public.penerbitan_nim_pmb to authenticated;
create policy baca_penerbitan_nim_pmb on public.penerbitan_nim_pmb
 for select to authenticated using (
  exists (select 1 from public.pendaftaran p where p.id=pendaftaran_id
   and ((p.pengguna_id=(select auth.uid()) and public.calon_pmb_aktif()) or public.petugas_pmb()))
 );
