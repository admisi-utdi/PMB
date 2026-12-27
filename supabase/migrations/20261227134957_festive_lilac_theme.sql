begin;
set local lock_timeout = '5s';

alter table public.tema_landing
  drop constraint tema_landing_tema_check,
  add constraint tema_landing_tema_check
    check (tema in ('utdi','hut-ri','ramadan','dies-natalis','akhir-tahun','nordic-blue','fresh-digital','otomatis','festive-lilac'));

commit;
