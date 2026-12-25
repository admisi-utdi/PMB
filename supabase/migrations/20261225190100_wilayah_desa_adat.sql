alter table public.wilayah_desa_kelurahan
  drop constraint wilayah_desa_kelurahan_jenis_check;
alter table public.wilayah_desa_kelurahan
  add constraint wilayah_desa_kelurahan_jenis_check
  check (jenis in ('desa', 'kelurahan', 'desa_adat'));
