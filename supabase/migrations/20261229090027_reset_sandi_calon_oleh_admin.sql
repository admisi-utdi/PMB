-- Riwayat tidak menyimpan tautan, token, OTP, atau sandi.
create table public.riwayat_reset_sandi_pmb (
 id uuid primary key default gen_random_uuid(),
 pengguna_id uuid not null references public.pengguna(id) on delete cascade,
 admin_id uuid not null references public.pengguna(id),
 metode text not null check(metode in('email','tautan')),
 status text not null default 'diproses' check(status in('diproses','terkirim','dibuat','gagal')),
 alasan text not null check(length(trim(alasan)) between 5 and 500),
 waktu timestamptz not null default now()
);
create index reset_sandi_pengguna_waktu on public.riwayat_reset_sandi_pmb(pengguna_id,waktu desc);
create index reset_sandi_admin_waktu on public.riwayat_reset_sandi_pmb(admin_id,waktu desc);
alter table public.riwayat_reset_sandi_pmb enable row level security;
revoke all on public.riwayat_reset_sandi_pmb from public,anon,authenticated;
grant select on public.riwayat_reset_sandi_pmb to authenticated;
grant select,insert,update on public.riwayat_reset_sandi_pmb to service_role;
create policy admin_baca_reset_sandi on public.riwayat_reset_sandi_pmb for select to authenticated using(public.admin_pmb());

-- Hanya API server yang dapat memulai tindakan. API memeriksa sesi dan MFA Admin.
create function public.mulai_reset_sandi_admin_pmb(p_admin uuid,p_pengguna uuid,p_metode text,p_alasan text) returns uuid
language plpgsql security definer set search_path='' as $$
declare hasil uuid;
begin
 if not exists(select 1 from public.pengguna where id=p_admin and peran='admin' and aktif) then raise exception 'Admin tidak aktif'; end if;
 if not exists(select 1 from public.pengguna where id=p_pengguna and peran='calon' and aktif) then raise exception 'Akun calon tidak aktif'; end if;
 if p_metode is null or p_metode not in('email','tautan') or p_alasan is null or length(trim(p_alasan)) not between 5 and 500 then raise exception 'Permintaan reset tidak valid'; end if;
 perform pg_advisory_xact_lock(hashtext('reset-admin'),hashtext(p_admin::text));
 perform pg_advisory_xact_lock(hashtext('reset-calon'),hashtext(p_pengguna::text));
 if exists(select 1 from public.riwayat_reset_sandi_pmb where pengguna_id=p_pengguna and waktu>now()-interval '60 seconds') then raise exception 'Tunggu 60 detik sebelum membuat ulang tautan calon ini'; end if;
 if (select count(*) from public.riwayat_reset_sandi_pmb where admin_id=p_admin and waktu>now()-interval '1 hour')>=10 then raise exception 'Batas 10 permintaan per jam tercapai'; end if;
 insert into public.riwayat_reset_sandi_pmb(pengguna_id,admin_id,metode,alasan) values(p_pengguna,p_admin,p_metode,trim(p_alasan)) returning id into hasil;
 return hasil;
end $$;
revoke all on function public.mulai_reset_sandi_admin_pmb(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function public.mulai_reset_sandi_admin_pmb(uuid,uuid,text,text) to service_role;
