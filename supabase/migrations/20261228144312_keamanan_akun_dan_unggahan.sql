begin;
set local lock_timeout='5s';
create table pmb_private.keamanan_petugas(
 pengguna_id uuid primary key references public.pengguna(id) on delete cascade,
 mfa_wajib boolean not null default true,
 dibuat_pada timestamptz not null default now()
);
alter table pmb_private.keamanan_petugas enable row level security;
revoke all on pmb_private.keamanan_petugas from public,anon,authenticated;
create function pmb_private.catat_mfa_petugas() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status='verified' and exists(select 1 from public.pengguna where id=new.user_id and peran in ('admin','operator')) then
 insert into pmb_private.keamanan_petugas(pengguna_id) values(new.user_id) on conflict do nothing;
 end if; return new;
end $$;
revoke all on function pmb_private.catat_mfa_petugas() from public,anon,authenticated;
create trigger catat_mfa_petugas after insert or update of status on auth.mfa_factors for each row execute function pmb_private.catat_mfa_petugas();
-- Activate only for accounts that have actually verified a factor; never lock out an un-enrolled administrator.
insert into pmb_private.keamanan_petugas(pengguna_id)
select distinct p.id from public.pengguna p join auth.mfa_factors f on f.user_id=p.id and f.status='verified' where p.peran in ('admin','operator') on conflict do nothing;
create function public.sesi_petugas_aman_pmb() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(auth.jwt()->>'aal','aal1')='aal2' or (
 not exists(select 1 from pmb_private.keamanan_petugas where pengguna_id=auth.uid() and mfa_wajib)
 and not exists(select 1 from auth.mfa_factors where user_id=auth.uid() and status='verified')
 );
$$;
revoke all on function public.sesi_petugas_aman_pmb() from public,anon;
grant execute on function public.sesi_petugas_aman_pmb() to authenticated,service_role;
create or replace function public.admin_pmb() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.pengguna where id=auth.uid() and peran='admin' and aktif) and public.sesi_petugas_aman_pmb()
$$;
create or replace function public.petugas_pmb() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.pengguna where id=auth.uid() and peran in ('admin','operator') and aktif) and public.sesi_petugas_aman_pmb()
$$;
-- Server-only quota uses the existing atomic window counter.
create function public.ambil_kuota_unggah_pmb(p_pengguna uuid,p_ukuran bigint) returns boolean language plpgsql security definer set search_path='' as $$
declare b boolean;c boolean;
begin
 if p_ukuran not between 1 and 6291456 or not exists(select 1 from public.pengguna where id=p_pengguna and aktif) then return false; end if;
 b:=public.ambil_kuota_otp_pmb('upload-count:'||p_pengguna::text,60,3600);
 if not b then return false; end if;
 -- Reserve 1 unit per MiB, capped at 100 MiB/day including abandoned uploads.
 c:=public.ambil_kuota_otp_pmb('upload-bytes:'||p_pengguna::text||':'||to_char(now(),'YYYY-MM-DD'),100,86400);
 -- One quota charge per started file plus additional MiB units.
 if c then for i in 2..ceil(p_ukuran::numeric/1048576)::integer loop
 c:=public.ambil_kuota_otp_pmb('upload-bytes:'||p_pengguna::text||':'||to_char(now(),'YYYY-MM-DD'),100,86400);if not c then return false; end if;
 end loop;end if;return c;
end $$;
revoke all on function public.ambil_kuota_unggah_pmb(uuid,bigint) from public,anon,authenticated;
grant execute on function public.ambil_kuota_unggah_pmb(uuid,bigint) to service_role;
CREATE OR REPLACE FUNCTION public.buat_pengguna_pmb()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_data jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_wa text := nullif(trim(coalesce(v_data->>'whatsapp', '')), '');
  v_jk text := nullif(trim(coalesce(v_data->>'jenis_kelamin', '')), '');
  v_tantangan uuid;
begin
  if coalesce((new.raw_app_meta_data->>'pmb_dibuat_admin')::boolean,false) is not true then
    if length(trim(coalesce(v_data->>'full_name', ''))) < 3
       or v_jk is null or v_jk not in ('L', 'P')
       or v_wa is null or v_wa !~ '^\+[1-9][0-9]{7,14}$'
       or coalesce((v_data->>'persetujuan_data')::boolean, false) is not true then
      raise exception 'Data pembuatan akun PMB belum lengkap';
    end if;
    v_tantangan := nullif(v_data->>'tantangan_akun_id', '')::uuid;
    update public.tantangan_akun_pmb set akun_dibuat_pada = now()
    where id = v_tantangan and terpakai_pada is not null
      and terpakai_pada > now() - interval '5 minutes'
      and akun_dibuat_pada is null;
    if not found then raise exception 'Jawaban keamanan pembuatan akun tidak valid'; end if;
  end if;
  if not public.ambil_kuota_otp_pmb('signup-global:'||to_char(now(),'YYYY-MM-DD'),100,86400) then raise exception 'Batas pembuatan akun tercapai. Hubungi admisi.'; end if;
  if v_wa is not null and not public.ambil_kuota_otp_pmb('signup-wa:'||md5(v_wa),3,86400) then raise exception 'Batas pembuatan akun nomor ini tercapai.'; end if;
  insert into public.pengguna
    (id, nama, email_pendaftaran, whatsapp, jenis_kelamin,
     persetujuan_data_pada, dibuat_pada)
  values
    (new.id, coalesce(v_data->>'full_name', ''), lower(new.email), v_wa, v_jk,
     case when coalesce((v_data->>'persetujuan_data')::boolean,false) then now() else null end,
     new.created_at);
  return new;
end $function$;

-- Trigger functions are never meant to be client RPCs.
do $$declare f record;begin
 for f in select p.oid::regprocedure as ident from pg_proc p join pg_namespace n on n.oid=p.pronamespace
 where n.nspname='public' and p.prorettype='pg_catalog.trigger'::regtype loop
 execute format('revoke execute on function %s from public,anon,authenticated',f.ident);
 end loop;
end $$;
alter table public.penerbitan_nim_pmb add column if not exists email_aktivasi_dicoba_pada timestamptz;
commit;
