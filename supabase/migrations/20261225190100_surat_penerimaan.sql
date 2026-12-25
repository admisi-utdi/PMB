-- Antrean surat dibuat dalam transaksi yang sama dengan keputusan diterima.
create table public.surat_penerimaan_pmb (
  pendaftaran_id uuid primary key references public.pendaftaran(id) on delete cascade,
  id_drive text unique,
  nama_berkas text,
  dibuat_pada timestamptz not null default now(),
  email_terkirim_pada timestamptz,
  dicoba_pada timestamptz,
  galat_pengiriman text
);
alter table public.surat_penerimaan_pmb enable row level security;
revoke all on public.surat_penerimaan_pmb from public,anon,authenticated;
grant select on public.surat_penerimaan_pmb to authenticated;
create policy baca_surat_penerimaan_pmb on public.surat_penerimaan_pmb
 for select to authenticated using (
  exists (select 1 from public.pendaftaran p where p.id=pendaftaran_id
   and ((p.pengguna_id=(select auth.uid()) and public.calon_pmb_aktif()) or public.petugas_pmb()))
 );
create function public.antrikan_surat_penerimaan_pmb() returns trigger
 language plpgsql security definer set search_path='' as $$
begin
 if new.status='diterima' and old.status is distinct from 'diterima' then
  insert into public.surat_penerimaan_pmb(pendaftaran_id) values(new.id) on conflict do nothing;
 end if;
 return new;
end $$;
create trigger antrikan_surat_penerimaan_pmb after update of status on public.pendaftaran
 for each row execute function public.antrikan_surat_penerimaan_pmb();
