-- Sementara untuk uji RPL. Pulihkan dengan:
-- update pmb_private.rpl_pengaturan set mfa_kaprodi_wajib = true;
alter table pmb_private.rpl_pengaturan
  add column if not exists mfa_kaprodi_wajib boolean not null default true;

create or replace function pmb_private.rpl_mfa_wajib()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select mfa_kaprodi_wajib from pmb_private.rpl_pengaturan limit 1), true);
$$;
revoke all on function pmb_private.rpl_mfa_wajib() from public, anon, authenticated;

create or replace function public.rpl_mfa_kaprodi_wajib()
returns boolean language sql stable security definer set search_path = '' as $$
  select pmb_private.rpl_mfa_wajib();
$$;
revoke all on function public.rpl_mfa_kaprodi_wajib() from public, anon;
grant execute on function public.rpl_mfa_kaprodi_wajib() to authenticated;

do $$
declare f record; kode text; baru text; jumlah integer := 0;
begin
 for f in
  select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname like 'rpl_%'
    and pg_get_functiondef(p.oid) like '%aal2%'
 loop
  kode := pg_get_functiondef(f.oid);
  baru := regexp_replace(kode,
    'auth\.jwt\(\)->>''aal''[[:space:]]*=[[:space:]]*''aal2''',
    '(auth.jwt()->>''aal'' = ''aal2'' or not pmb_private.rpl_mfa_wajib())', 'g');
  baru := replace(baru,
    '(auth.jwt()->>''aal'') is distinct from ''aal2''',
    '((auth.jwt()->>''aal'') is distinct from ''aal2'' and pmb_private.rpl_mfa_wajib())');
  if baru = kode then raise exception 'Pemeriksaan MFA % tidak dikenali', f.proname; end if;
  execute baru;
  jumlah := jumlah + 1;
 end loop;
 if jumlah <> 11 then raise exception 'Jumlah fungsi RPL yang memakai MFA berubah: %', jumlah; end if;
end $$;

update pmb_private.rpl_pengaturan set mfa_kaprodi_wajib = false;

