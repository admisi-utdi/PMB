-- S2 tidak memakai NISN. S1, baik RPL maupun Non-RPL, tetap wajib.
do $migrasi$
declare definisi text;pasangan record;
begin
 for pasangan in select * from (values
  ('public.alokasikan_nisn_pengganti_pmb(uuid)',
   'perform pg_catalog.pg_advisory_xact_lock(9999990001::bigint);',
   'if exists(select 1 from public.pendaftaran p join public.program_studi s on s.kode=p.kode_prodi where p.id=p_pendaftaran and s.jenjang=''S2'') then raise exception ''NISN dan kode pengganti tidak digunakan untuk S2''; end if;'),
  ('public.simpan_registrasi_lanjutan(uuid,jsonb)',
   'if jsonb_typeof(p_data)',
   'if exists(select 1 from public.pendaftaran p join public.program_studi s on s.kode=p.kode_prodi where p.id=p_pendaftaran and s.jenjang=''S2'') then perform public.simpan_registrasi_sebelum_nisn_wajib(p_pendaftaran,p_data-array[''nisn'',''nisn_pengganti'']); return; end if;'),
  ('public.aktivasi_nim_pmb(uuid)',
   'if not exists(select 1 from public.penerbitan_nim_pmb',
   'if exists(select 1 from public.pendaftaran p join public.program_studi s on s.kode=p.kode_prodi where p.id=p_pendaftaran and s.jenjang=''S2'') then perform public.aktivasi_nim_sebelum_nisn_wajib(p_pendaftaran); return; end if;')
 ) as t(fungsi,penanda,tambahan)
 loop
  definisi:=pg_get_functiondef(pasangan.fungsi::regprocedure);
  if position(pasangan.penanda in definisi)=0 then raise exception 'Definisi fungsi tidak sesuai: %',pasangan.fungsi; end if;
  definisi:=replace(definisi,pasangan.penanda,pasangan.tambahan||E'\n '||pasangan.penanda);
  execute definisi;
 end loop;
end $migrasi$;
