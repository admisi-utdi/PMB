begin;
set local lock_timeout = '5s';

alter table public.tema_landing
  drop constraint tema_landing_tema_check;

update public.tema_landing
set tema = 'nordic-blue'
where tema = 'nordic-blue-luxury';

alter table public.tema_landing
  add constraint tema_landing_tema_check
  check (tema in ('utdi','hut-ri','ramadan','dies-natalis','akhir-tahun','nordic-blue','otomatis'));

alter table public.tema_landing
  alter column tema set default 'utdi';

commit;
