-- Referensi nonpribadi dari Sheet TES_PMB; belum membuat penawaran atau tarif aktif.
insert into public.programs (id, name, degree, description) values
  ('IF', 'Informatika', 'S1', 'Software engineering, AI, big data, dan analitik data.'),
  ('SI', 'Sistem Informasi', 'S1', 'Sistem enterprise, business intelligence, dan transformasi digital.'),
  ('TK', 'Teknik Komputer', 'S1', 'Internet of Things, keamanan siber, dan sistem komputer.'),
  ('BD', 'Bisnis Digital', 'S1', 'Bisnis digital, pemasaran digital, dan kewirausahaan.'),
  ('MR', 'Manajemen Ritel', 'S1', 'Pengelolaan bisnis dan ritel modern.'),
  ('MTI', 'Teknologi Informasi', 'S2', 'Studi lanjut teknologi informasi.')
on conflict (id) do update set name = excluded.name, degree = excluded.degree, description = excluded.description;

insert into public.pathways (id, name, kind) values
  ('raport', 'Raport', 'selection'),
  ('utbk', 'UTBK', 'selection'),
  ('rpl', 'RPL', 'rpl'),
  ('karyawan', 'Kelas Karyawan', 'employee'),
  ('alumni', 'Alumni', 'other'),
  ('kemitraan', 'Kemitraan', 'partnership'),
  ('kipk', 'KIP Kuliah', 'scholarship')
on conflict (id) do update set name = excluded.name, kind = excluded.kind;
