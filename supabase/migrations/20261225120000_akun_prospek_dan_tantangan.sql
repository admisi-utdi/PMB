-- Data kontak awal untuk tindak lanjut, tanpa mengubah pendaftaran yang sudah ada.
alter table public.pengguna
  add column email_pendaftaran text,
  add column whatsapp text,
  add column jenis_kelamin text check (jenis_kelamin in ('L', 'P')),
  add column persetujuan_data_pada timestamptz,
  add column dibuat_pada timestamptz not null default now(),
  add column status_tindak_lanjut text not null default 'baru'
    check (status_tindak_lanjut in ('baru', 'dihubungi', 'menunggu', 'selesai')),
  add column catatan_tindak_lanjut text not null default '',
  add constraint format_whatsapp_pmb check (whatsapp is null or whatsapp ~ '^628[0-9]{8,11}$');

update public.pengguna p set
  email_pendaftaran = lower(a.email), dibuat_pada = a.created_at
from auth.users a where a.id = p.id;
create unique index pengguna_email_pendaftaran_unik
  on public.pengguna (lower(email_pendaftaran)) where email_pendaftaran is not null;

create or replace function public.buat_pengguna_pmb()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_data jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_wa text := nullif(trim(coalesce(v_data->>'whatsapp', '')), '');
  v_jk text := nullif(trim(coalesce(v_data->>'jenis_kelamin', '')), '');
  v_tantangan uuid;
begin
  if v_data->>'sumber_akun' = 'pmb-web' then
    if length(trim(coalesce(v_data->>'full_name', ''))) < 3
       or v_jk is null or v_jk not in ('L', 'P')
       or v_wa is null or v_wa !~ '^628[0-9]{8,11}$'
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
  insert into public.pengguna
    (id, nama, email_pendaftaran, whatsapp, jenis_kelamin,
     persetujuan_data_pada, dibuat_pada)
  values
    (new.id, coalesce(v_data->>'full_name', ''), lower(new.email), v_wa, v_jk,
     case when v_data->>'sumber_akun' = 'pmb-web' then now() else null end,
     new.created_at);
  return new;
end $$;

create table public.riwayat_tindak_lanjut_pmb (
  id uuid primary key default gen_random_uuid(),
  pengguna_id uuid not null references public.pengguna(id) on delete cascade,
  petugas_id uuid not null references public.pengguna(id),
  status text not null,
  catatan text not null default '',
  dibuat_pada timestamptz not null default now()
);
alter table public.riwayat_tindak_lanjut_pmb enable row level security;
revoke all on public.riwayat_tindak_lanjut_pmb from public, anon, authenticated;
grant select on public.riwayat_tindak_lanjut_pmb to authenticated;
create policy baca_riwayat_tindak_lanjut_pmb on public.riwayat_tindak_lanjut_pmb
  for select to authenticated using (public.petugas_pmb());

create function public.daftar_prospek_pmb(p_cari text default '', p_halaman integer default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_cari text := '%' || left(trim(coalesce(p_cari, '')), 100) || '%';
begin
  if not public.petugas_pmb() then raise exception 'Hanya petugas PMB'; end if;
  return jsonb_build_object(
    'total', (select count(*) from public.pengguna p where p.peran = 'calon'
      and (p.nama ilike v_cari or p.email_pendaftaran ilike v_cari or p.whatsapp ilike v_cari)),
    'prospek', (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from (
      select p.id, p.nama, p.email_pendaftaran as email, p.whatsapp,
        p.jenis_kelamin, p.dibuat_pada, p.status_tindak_lanjut,
        p.catatan_tindak_lanjut, (a.email_confirmed_at is not null) as email_terverifikasi,
        exists(select 1 from public.pendaftaran d where d.pengguna_id = p.id) as sudah_mendaftar
      from public.pengguna p join auth.users a on a.id = p.id
      where p.peran = 'calon'
        and (p.nama ilike v_cari or p.email_pendaftaran ilike v_cari or p.whatsapp ilike v_cari)
      order by p.dibuat_pada desc, p.id desc
      limit 30 offset greatest(p_halaman, 0) * 30
    ) x)
  );
end $$;

create function public.catat_tindak_lanjut_pmb(p_pengguna_id uuid, p_status text, p_catatan text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.petugas_pmb() then raise exception 'Hanya petugas PMB'; end if;
  if p_status not in ('baru', 'dihubungi', 'menunggu', 'selesai')
     or length(trim(coalesce(p_catatan, ''))) < 3
     or length(p_catatan) > 1000 then
    raise exception 'Isi status dan catatan tindak lanjut';
  end if;
  update public.pengguna set status_tindak_lanjut = p_status,
    catatan_tindak_lanjut = trim(p_catatan)
  where id = p_pengguna_id and peran = 'calon';
  if not found then raise exception 'Calon tidak ditemukan'; end if;
  insert into public.riwayat_tindak_lanjut_pmb(pengguna_id, petugas_id, status, catatan)
  values (p_pengguna_id, auth.uid(), p_status, trim(p_catatan));
end $$;
revoke all on function public.daftar_prospek_pmb(text, integer),
  public.catat_tindak_lanjut_pmb(uuid, text, text) from public, anon;
grant execute on function public.daftar_prospek_pmb(text, integer),
  public.catat_tindak_lanjut_pmb(uuid, text, text) to authenticated;

-- Soal tambah sederhana. Hanya jawaban yang diperiksa di server.
create table public.tantangan_akun_pmb (
  id uuid primary key default gen_random_uuid(),
  angka_1 integer not null,
  angka_2 integer not null,
  kedaluwarsa_pada timestamptz not null default now() + interval '5 minutes',
  percobaan integer not null default 0,
  terpakai_pada timestamptz,
  akun_dibuat_pada timestamptz
);
alter table public.tantangan_akun_pmb enable row level security;
revoke all on public.tantangan_akun_pmb from public, anon, authenticated;

create function public.buat_tantangan_akun_pmb()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v public.tantangan_akun_pmb%rowtype;
begin
  insert into public.tantangan_akun_pmb(angka_1, angka_2)
  values (floor(random() * 8 + 2)::integer, floor(random() * 8 + 2)::integer)
  returning * into v;
  return jsonb_build_object('id', v.id, 'angka_1', v.angka_1, 'angka_2', v.angka_2);
end $$;

create function public.jawab_tantangan_akun_pmb(p_id uuid, p_jawaban integer)
returns boolean language plpgsql volatile security definer set search_path = '' as $$
declare v public.tantangan_akun_pmb%rowtype;
begin
  select * into v from public.tantangan_akun_pmb where id = p_id for update;
  if not found or v.kedaluwarsa_pada < now() or v.terpakai_pada is not null
     or v.percobaan >= 3 then return false; end if;
  update public.tantangan_akun_pmb
  set percobaan = percobaan + 1,
      terpakai_pada = case when p_jawaban = v.angka_1 + v.angka_2 then now() else null end
  where id = p_id;
  return p_jawaban = v.angka_1 + v.angka_2;
end $$;
revoke all on function public.buat_tantangan_akun_pmb(),
  public.jawab_tantangan_akun_pmb(uuid, integer) from public;
grant execute on function public.buat_tantangan_akun_pmb(),
  public.jawab_tantangan_akun_pmb(uuid, integer) to anon, authenticated;
