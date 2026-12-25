-- Jalankan setelah pembaruan 003. Tidak mengganti tarif atau data pendaftaran.
begin;
alter table public.pengguna add column aktif boolean not null default true;
create or replace function public.admin_pmb() returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.pengguna where id=auth.uid() and peran='admin' and aktif) $$;
create or replace function public.petugas_pmb() returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.pengguna where id=auth.uid() and peran in ('admin','operator') and aktif) $$;
create function public.calon_pmb_aktif() returns boolean language sql stable security definer set search_path='' as $$ select exists(select 1 from public.pengguna where id=auth.uid() and peran='calon' and aktif) $$;
drop policy baca_pendaftaran on public.pendaftaran;
create policy baca_pendaftaran on public.pendaftaran for select to authenticated using((pengguna_id=auth.uid() and public.calon_pmb_aktif()) or public.petugas_pmb());
drop policy baca_tagihan on public.tagihan;
create policy baca_tagihan on public.tagihan for select to authenticated using(exists(select 1 from public.pendaftaran p where p.id=pendaftaran_id and ((p.pengguna_id=auth.uid() and public.calon_pmb_aktif()) or public.petugas_pmb())));
drop policy baca_riwayat on public.riwayat_pendaftaran;
create policy baca_riwayat on public.riwayat_pendaftaran for select to authenticated using(exists(select 1 from public.pendaftaran p where p.id=pendaftaran_id and ((p.pengguna_id=auth.uid() and public.calon_pmb_aktif()) or public.petugas_pmb())));

create table public.riwayat_akses_pengguna(
 id uuid primary key default gen_random_uuid(),pengguna_id uuid not null references public.pengguna(id),
 admin_id uuid not null references public.pengguna(id),peran_lama text not null,peran_baru text not null,
 aktif_lama boolean not null,aktif_baru boolean not null,alasan text not null,waktu timestamptz not null default now()
);
alter table public.riwayat_akses_pengguna enable row level security;
revoke all on public.riwayat_akses_pengguna from public,anon,authenticated;
grant select on public.riwayat_akses_pengguna to authenticated;
create policy baca_riwayat_akses on public.riwayat_akses_pengguna for select to authenticated using(public.admin_pmb());

create function public.daftar_pengguna_pmb(p_cari text default '',p_halaman integer default 0) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare hasil jsonb;jumlah bigint;kunci text;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin aktif yang dapat mengelola pengguna'; end if;
 kunci:='%'||left(trim(coalesce(p_cari,'')),100)||'%';
 select count(*) into jumlah from public.pengguna p join auth.users a on a.id=p.id where p.nama ilike kunci or a.email ilike kunci;
 select coalesce(jsonb_agg(to_jsonb(r)),'[]'::jsonb) into hasil from (
  select p.id,p.nama,a.email,p.peran,p.aktif,(a.email_confirmed_at is not null) as terkonfirmasi
  from public.pengguna p join auth.users a on a.id=p.id where p.nama ilike kunci or a.email ilike kunci
  order by p.peran,p.nama,p.id limit 30 offset greatest(coalesce(p_halaman,0),0)*30
 ) r;
 return jsonb_build_object('pengguna',hasil,'total',jumlah);
end $$;
create function public.atur_akses_pengguna(p_id uuid,p_peran text,p_aktif boolean,p_alasan text,p_peran_sebelum text,p_aktif_sebelum boolean) returns void language plpgsql security definer set search_path='' as $$
declare target public.pengguna%rowtype;
begin
 perform pg_advisory_xact_lock(2027002);
 if not public.admin_pmb() then raise exception 'Hanya admin aktif yang dapat mengubah akses'; end if;
 if p_peran is null or p_peran not in ('admin','operator','calon') or p_aktif is null then raise exception 'Peran atau status akses tidak valid'; end if;
 if length(trim(coalesce(p_alasan,'')))<5 then raise exception 'Isi alasan perubahan akses'; end if;
 select * into target from public.pengguna where id=p_id for update;
 if not found then raise exception 'Pengguna tidak ditemukan'; end if;
 if target.peran is distinct from p_peran_sebelum or target.aktif is distinct from p_aktif_sebelum then raise exception 'Akses telah berubah. Muat ulang daftar pengguna'; end if;
 if target.peran=p_peran and target.aktif=p_aktif then return; end if;
 if p_id=auth.uid() then raise exception 'Peran dan akses akun sendiri tidak dapat diubah di sini'; end if;
 if p_peran in ('admin','operator') and p_aktif and not exists(select 1 from auth.users where id=p_id and email_confirmed_at is not null) then raise exception 'Email petugas harus dikonfirmasi terlebih dahulu'; end if;
 if target.peran='admin' and target.aktif and (p_peran<>'admin' or not p_aktif) and not exists(select 1 from public.pengguna where peran='admin' and aktif and id<>p_id) then raise exception 'Sedikitnya satu admin aktif harus dipertahankan'; end if;
 update public.pengguna set peran=p_peran,aktif=p_aktif where id=p_id;
 insert into public.riwayat_akses_pengguna(pengguna_id,admin_id,peran_lama,peran_baru,aktif_lama,aktif_baru,alasan) values(p_id,auth.uid(),target.peran,p_peran,target.aktif,p_aktif,trim(p_alasan));
end $$;
revoke all on function public.daftar_pengguna_pmb(text,integer),public.atur_akses_pengguna(uuid,text,boolean,text,text,boolean) from public,anon;
grant execute on function public.daftar_pengguna_pmb(text,integer),public.atur_akses_pengguna(uuid,text,boolean,text,text,boolean) to authenticated;

-- Batasi pengiriman formulir di server, termasuk sesi lama akun yang dinonaktifkan.
alter function public.kirim_pendaftaran(uuid,text,text,text,text,text,text,jsonb) rename to kirim_pendaftaran_dasar;
revoke all on function public.kirim_pendaftaran_dasar(uuid,text,text,text,text,text,text,jsonb) from public,anon,authenticated;
create function public.kirim_pendaftaran(p_konfigurasi uuid,p_prodi text,p_seleksi text,p_kuliah text,p_nama text,p_telepon text,p_sekolah text,p_harga jsonb) returns uuid language plpgsql security definer set search_path='' as $$
begin
 if not public.calon_pmb_aktif() then raise exception 'Pendaftaran hanya dapat dikirim oleh akun calon yang aktif'; end if;
 return public.kirim_pendaftaran_dasar(p_konfigurasi,p_prodi,p_seleksi,p_kuliah,p_nama,p_telepon,p_sekolah,p_harga);
end $$;
revoke all on function public.kirim_pendaftaran(uuid,text,text,text,text,text,text,jsonb) from public,anon;
grant execute on function public.kirim_pendaftaran(uuid,text,text,text,text,text,text,jsonb) to authenticated;
commit;
