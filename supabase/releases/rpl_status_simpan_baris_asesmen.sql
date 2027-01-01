-- Penilaian "Tidak diakui" tetap dianggap tersimpan bila baris penilaiannya ada.
do $$
declare
  definisi text := pg_get_functiondef('public.rpl_draf_asesmen(uuid)'::regprocedure);
  pola constant text := '''semester'',m.semester,''jenis'',am.jenis_pengakuan,';
begin
  if strpos(definisi,pola)=0 then
    raise exception 'Struktur draf asesmen tidak cocok untuk penanda baris tersimpan.';
  end if;
  if strpos(definisi,'''tersimpan'',')=0 then
    execute replace(definisi,pola,pola||'''tersimpan'',am.asesmen_id is not null,');
  end if;
end $$;
