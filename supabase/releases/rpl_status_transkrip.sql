-- Status versi asesmen untuk dokumen dan tampilan baca, dengan izin yang sama.
do $$
declare
  kode text := pg_get_functiondef('public.rpl_data_transkrip(uuid)'::regprocedure);
  pola constant text := '''versi'', a.versi,';
begin
  if strpos(kode,pola)=0 then raise exception 'Struktur data transkrip RPL berubah.'; end if;
  if strpos(kode,'''statusHasil'',')=0 then
    execute replace(kode,pola,pola||'''statusHasil'',a.status,');
  end if;
end $$;
