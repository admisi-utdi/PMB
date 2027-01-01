-- Katalog acuan memuat mata kuliah 0 SKS. Hanya batas validasi RPC ini yang diubah.
begin;
do $$
declare v_definisi text;
begin
 select pg_get_functiondef('public.rpl_simpan_mata_kuliah(uuid,text,text,integer,integer,text)'::regprocedure)
 into v_definisi;
 if v_definisi is null or position('p_sks not between 1 and 12' in v_definisi)=0 then
  raise exception 'Definisi rpl_simpan_mata_kuliah berubah; tinjau ulang sebelum mengganti batas SKS.';
 end if;
 execute replace(v_definisi,'p_sks not between 1 and 12','p_sks not between 0 and 12');
end $$;
commit;

