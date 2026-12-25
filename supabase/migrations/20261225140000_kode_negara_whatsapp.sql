-- Daftar kode telepon untuk formulir akun, dapat dikelola admin PMB.
create table public.kode_negara_whatsapp (
  kode text primary key check (kode ~ '^[A-Z_]{2,10}$'),
  nama text not null check (length(trim(nama)) between 2 and 80),
  awalan text not null check (awalan ~ '^\+[1-9][0-9]{0,3}$'),
  aktif boolean not null default true,
  urutan integer not null default 100 check (urutan between 0 and 9999)
);

insert into public.kode_negara_whatsapp (kode, nama, awalan, urutan) values
  ('ID', 'Indonesia', '+62', 10),
  ('MY', 'Malaysia', '+60', 20),
  ('SG', 'Singapura', '+65', 30),
  ('US_CA', 'Amerika Serikat / Kanada', '+1', 40),
  ('GB', 'Inggris Raya', '+44', 50),
  ('AU', 'Australia', '+61', 60),
  ('JP', 'Jepang', '+81', 70),
  ('KR', 'Korea Selatan', '+82', 80),
  ('PG', 'Papua Nugini', '+675', 90),
  ('TL', 'Timor-Leste', '+670', 100),
  ('TH', 'Thailand', '+66', 110);

alter table public.kode_negara_whatsapp enable row level security;
revoke all on public.kode_negara_whatsapp from anon, authenticated;
grant select on public.kode_negara_whatsapp to anon, authenticated;
grant insert, update on public.kode_negara_whatsapp to authenticated;

create policy baca_kode_negara_whatsapp on public.kode_negara_whatsapp
  for select to anon, authenticated
  using (aktif or (select public.admin_pmb()));
create policy tambah_kode_negara_whatsapp on public.kode_negara_whatsapp
  for insert to authenticated
  with check ((select public.admin_pmb()));
create policy ubah_kode_negara_whatsapp on public.kode_negara_whatsapp
  for update to authenticated
  using ((select public.admin_pmb()))
  with check ((select public.admin_pmb()));
