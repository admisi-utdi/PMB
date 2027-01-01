alter table public.program_studi
  add column if not exists kode_prodi_resmi text;

alter table public.program_studi
  add constraint program_studi_kode_prodi_resmi_format
  check (kode_prodi_resmi is null or kode_prodi_resmi ~ '^[0-9]{5}$');

create unique index if not exists program_studi_kode_prodi_resmi_key
  on public.program_studi (kode_prodi_resmi);

update public.program_studi as p
set kode_prodi_resmi = v.kode_resmi
from (values
  ('IF', '55202', 'Informatika'),
  ('TK', '56202', 'Teknik Komputer'),
  ('SI', '57201', 'Sistem Informasi'),
  ('MR', '61201', 'Manajemen Ritel'),
  ('BD', '61209', 'Bisnis Digital')
) as v(kode_internal, kode_resmi, nama)
where p.kode = v.kode_internal and p.nama = v.nama and p.jenjang = 'S1';

do $$ begin
  if (select count(*) from public.program_studi where kode_prodi_resmi in ('55202','56202','57201','61201','61209')) <> 5 then
    raise exception 'Pemetaan lima kode prodi resmi tidak lengkap';
  end if;
end $$;

