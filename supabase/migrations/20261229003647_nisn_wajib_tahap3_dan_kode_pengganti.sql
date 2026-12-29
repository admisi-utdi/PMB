alter table public.data_awal_pendaftaran add column nisn_pengganti boolean not null default false;
create sequence pmb_private.urutan_nisn_pengganti start 1 maxvalue 9999 no cycle;
revoke all on sequence pmb_private.urutan_nisn_pengganti from public,anon,authenticated;
create table pmb_private.nisn_pengganti(
 pendaftaran_id uuid primary key references public.pendaftaran(id) on delete cascade,
 kode text not null unique check(kode ~ '^999999[0-9]{4}$'),dibuat_pada timestamptz not null default now()
);
alter table pmb_private.nisn_pengganti enable row level security;
revoke all on pmb_private.nisn_pengganti from public,anon,authenticated;

create function public.alokasikan_nisn_pengganti_pmb(p_pendaftaran uuid) returns text
language plpgsql security definer set search_path='' as $$
declare kode_baru text;
begin
 perform 1 from public.pendaftaran where id=p_pendaftaran and pengguna_id=auth.uid()
  and status='diterima' and mundur_pada is null for update;
 if not found or not public.calon_pmb_aktif() then raise exception 'Pendaftaran tidak tersedia untuk akun ini'; end if;
 perform pg_catalog.pg_advisory_xact_lock(9999990001::bigint);
 select kode into kode_baru from pmb_private.nisn_pengganti where pendaftaran_id=p_pendaftaran;
 if kode_baru is not null then return kode_baru; end if;
 loop
  begin kode_baru:='999999'||lpad(nextval('pmb_private.urutan_nisn_pengganti')::text,4,'0');
  exception when sequence_generator_limit_exceeded then raise exception 'Kode pengganti NISN sudah penuh. Hubungi Admisi.'; end;
  exit when not exists(select 1 from public.data_awal_pendaftaran where nisn=kode_baru)
   and not exists(select 1 from public.data_kip_pendaftaran where nisn=kode_baru);
 end loop;
 insert into pmb_private.nisn_pengganti(pendaftaran_id,kode) values(p_pendaftaran,kode_baru);
 return kode_baru;
end $$;
revoke all on function public.alokasikan_nisn_pengganti_pmb(uuid) from public,anon;
grant execute on function public.alokasikan_nisn_pengganti_pmb(uuid) to authenticated;

create function pmb_private.jaga_nisn_pengganti() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 perform pg_catalog.pg_advisory_xact_lock(9999990001::bigint);
 if new.nisn_pengganti and not exists(select 1 from pmb_private.nisn_pengganti
  where pendaftaran_id=new.pendaftaran_id and kode=new.nisn) then
  raise exception 'Kode pengganti NISN harus diberikan oleh sistem';
 elsif not new.nisn_pengganti and new.nisn like '999999%' then
  raise exception 'Gunakan centang Tidak punya NISN untuk memperoleh kode pengganti';
 end if;
 return new;
end $$;
revoke all on function pmb_private.jaga_nisn_pengganti() from public,anon,authenticated;
create trigger jaga_nisn_pengganti before insert or update of nisn,nisn_pengganti on public.data_awal_pendaftaran
 for each row execute function pmb_private.jaga_nisn_pengganti();

alter function public.simpan_registrasi_lanjutan(uuid,jsonb) rename to simpan_registrasi_sebelum_nisn_wajib;
revoke all on function public.simpan_registrasi_sebelum_nisn_wajib(uuid,jsonb) from public,anon,authenticated;
create function public.simpan_registrasi_lanjutan(p_pendaftaran uuid,p_data jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare nomor text:=trim(coalesce(p_data->>'nisn',''));pengganti boolean:=coalesce(p_data->>'nisn_pengganti','false')='true';
begin
 perform 1 from public.pendaftaran where id=p_pendaftaran and pengguna_id=auth.uid()
  and status='diterima' and mundur_pada is null for update;
 if not found or not public.calon_pmb_aktif() then raise exception 'Pendaftaran tidak tersedia untuk akun ini'; end if;
 if jsonb_typeof(p_data) is distinct from 'object' or nomor !~ '^[0-9]{10}$' then
  raise exception 'Isi NISN 10 angka atau centang Tidak punya NISN'; end if;
 if pengganti and nomor is distinct from public.alokasikan_nisn_pengganti_pmb(p_pendaftaran) then
  raise exception 'Kode pengganti NISN tidak sesuai. Muat ulang formulir.'; end if;
 perform public.simpan_registrasi_sebelum_nisn_wajib(p_pendaftaran,p_data-array['nisn','nisn_pengganti']);
 update public.data_awal_pendaftaran set nisn=nomor,nisn_pengganti=pengganti where pendaftaran_id=p_pendaftaran;
 if not found then raise exception 'Data Tahap 2 belum tersedia'; end if;
 update public.data_kip_pendaftaran set nisn=nomor where pendaftaran_id=p_pendaftaran;
end $$;
revoke all on function public.simpan_registrasi_lanjutan(uuid,jsonb) from public,anon;
grant execute on function public.simpan_registrasi_lanjutan(uuid,jsonb) to authenticated;

alter function public.aktivasi_nim_pmb(uuid) rename to aktivasi_nim_sebelum_nisn_wajib;
revoke all on function public.aktivasi_nim_sebelum_nisn_wajib(uuid) from public,anon,authenticated;
create function public.aktivasi_nim_pmb(p_pendaftaran uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.pendaftaran where id=p_pendaftaran and pengguna_id=auth.uid() for update;
 if not found or not public.calon_pmb_aktif() then raise exception 'Pendaftaran tidak tersedia untuk akun ini'; end if;
 if not exists(select 1 from public.penerbitan_nim_pmb where pendaftaran_id=p_pendaftaran and diaktivasi_pada is not null and status_nim='berlaku')
  and not exists(select 1 from public.data_awal_pendaftaran a join public.registrasi_lanjutan r using(pendaftaran_id)
   where a.pendaftaran_id=p_pendaftaran and a.nisn ~ '^[0-9]{10}$') then
  raise exception 'Lengkapi NISN dan simpan data Tahap 3 sebelum aktivasi NIM'; end if;
 perform public.aktivasi_nim_sebelum_nisn_wajib(p_pendaftaran);
end $$;
revoke all on function public.aktivasi_nim_pmb(uuid) from public,anon;
grant execute on function public.aktivasi_nim_pmb(uuid) to authenticated;
