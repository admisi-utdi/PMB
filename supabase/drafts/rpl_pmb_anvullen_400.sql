-- DRAF: ikuti keputusan RPL; terapkan hanya jika definisi fungsi PMB masih memuat batas lama.
begin;
do $$
declare v_definisi text;
begin
 select pg_get_functiondef('public.hitung_paket_biaya_pmb(uuid,integer)'::regprocedure) into v_definisi;
 if v_definisi is null or position('p_sks not between 0 and 60' in v_definisi)=0 then
  raise exception 'Definisi hitung_paket_biaya_pmb berubah; tinjau ulang sebelum mengganti batas SKS.';
 end if;
 v_definisi:=replace(v_definisi,'p_sks not between 0 and 60','p_sks not between 0 and 400');
 execute v_definisi;
end $$;
commit;
