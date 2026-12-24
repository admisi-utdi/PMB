-- Arsip konfigurasi nonpribadi dari Sheet TES_PMB (modifikasi terakhir 2026-08-03).
-- Jalankan terpisah hanya setelah TES_PMB dipastikan sebagai sumber migrasi.
-- Data historis ini TIDAK membuat penawaran PMB aktif.
create schema if not exists pmb_legacy;
revoke all on schema pmb_legacy from public, anon, authenticated;

create table if not exists pmb_legacy.waves_2026 (
  sheet_id text primary key,
  name text not null,
  starts_on date not null,
  ends_on date not null,
  discount_percent numeric(5,2) not null,
  old_dp_percent numeric(5,2) not null,
  sheet_is_active boolean not null
);

create table if not exists pmb_legacy.spa_2026 (
  program_id text not null,
  wave_sheet_id text not null references pmb_legacy.waves_2026(sheet_id),
  spa_normal_idr bigint not null,
  spa_discounted_idr bigint not null,
  spp_fixed_idr bigint not null,
  spp_per_credit_idr bigint not null,
  aanvullen_idr bigint not null,
  primary key (program_id, wave_sheet_id)
);

create table if not exists pmb_legacy.installments_2026 (
  sheet_id text primary key,
  label text not null,
  percent numeric(5,2) not null,
  days_since_registration integer,
  fixed_date date
);

alter table pmb_legacy.waves_2026 enable row level security;
alter table pmb_legacy.spa_2026 enable row level security;
alter table pmb_legacy.installments_2026 enable row level security;

insert into pmb_legacy.waves_2026 values
  ('K','Gelombang Khusus','2025-10-12','2026-05-04',50,35,true),
  ('1','Gelombang 1','2026-05-05','2026-06-14',40,25,true),
  ('2','Gelombang 2','2026-06-15','2026-07-31',30,25,true),
  ('3','Gelombang 3','2026-08-01','2026-09-12',25,15,true)
on conflict (sheet_id) do nothing;

insert into pmb_legacy.spa_2026 values
  ('IF','K',19000000,9500000,1900000,150000,0),
  ('IF','1',20000000,12000000,1900000,150000,0),
  ('IF','2',21000000,14700000,1900000,150000,0),
  ('IF','3',22000000,16500000,1900000,150000,0),
  ('SI','K',18000000,9000000,1600000,150000,0),
  ('SI','1',19000000,11400000,1600000,150000,0),
  ('SI','2',20000000,14000000,1600000,150000,0),
  ('SI','3',21000000,15750000,1600000,150000,0),
  ('TK','K',17000000,8500000,1500000,150000,0),
  ('TK','1',18000000,10800000,1500000,150000,0),
  ('TK','2',19000000,13300000,1500000,150000,0),
  ('TK','3',20000000,15000000,1500000,150000,0),
  ('BD','K',18000000,9000000,1500000,150000,0),
  ('BD','1',19000000,11400000,1500000,150000,0),
  ('BD','2',20000000,14000000,1500000,150000,0),
  ('BD','3',21000000,15750000,1500000,150000,0),
  ('MR','K',15000000,7500000,1200000,150000,0),
  ('MR','1',16000000,9600000,1200000,150000,0),
  ('MR','2',17000000,11900000,1200000,150000,0),
  ('MR','3',18000000,13500000,1200000,150000,0),
  ('MTI','K',0,0,1700000,0,0),
  ('MTI','1',0,0,1700000,0,0),
  ('MTI','2',0,0,1700000,0,0),
  ('MTI','3',0,0,1700000,0,0)
on conflict (program_id, wave_sheet_id) do nothing;

insert into pmb_legacy.installments_2026 values
  ('dp1','DP 35%',35,30,null),
  ('dp2','Cicilan 2',25,null,'2026-12-15'),
  ('dp3','Cicilan 3',25,null,'2027-02-15'),
  ('dp4','Pelunasan',15,null,'2027-03-15')
on conflict (sheet_id) do nothing;
