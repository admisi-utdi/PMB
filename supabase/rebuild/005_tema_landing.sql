create table if not exists public.tema_landing (
  id integer primary key default 1 check (id=1),
  tema text not null default 'utdi'
    check (tema in ('nordic-blue','utdi','hut-ri','ramadan','dies-natalis','akhir-tahun','otomatis')),
  diubah_pada timestamptz not null default now(),
  diubah_oleh uuid references auth.users(id)
);
insert into public.tema_landing (id,tema) values (1,'utdi') on conflict(id) do nothing;
alter table public.tema_landing enable row level security;
revoke all on public.tema_landing from anon,authenticated;
grant select on public.tema_landing to anon,authenticated;
grant update(tema,diubah_pada,diubah_oleh) on public.tema_landing to authenticated;
create policy tema_landing_baca on public.tema_landing for select to anon,authenticated using (true);
create policy tema_landing_ubah on public.tema_landing for update to authenticated
  using ((select public.admin_pmb())) with check ((select public.admin_pmb()));
