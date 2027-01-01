do $migration$
declare
  fn regprocedure;
  source text;
  revised text;
begin
  foreach fn in array array[
    'pmb_private.koreksi_penerimaan_transaksi(jsonb,text,boolean)'::regprocedure,
    'public.tetapkan_sks_anvullen(uuid,integer,text)'::regprocedure
  ] loop
    source := pg_get_functiondef(fn);
    revised := replace(source, '(sk<0 or sk>60)', 'sk<0');
    revised := replace(revised, 'SKS asesmen harus 0 sampai 60', 'SKS asesmen harus nol atau lebih');
    revised := replace(revised, 'p_sks not between 0 and 60', 'p_sks < 0');
    if revised = source then raise exception 'Periksa definisi fungsi %',fn; end if;
    execute revised;
  end loop;
end
$migration$;