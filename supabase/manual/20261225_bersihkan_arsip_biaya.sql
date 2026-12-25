-- Pembersihan satu kali: hanya arsip tanpa pendaftaran.
-- Versi tayang dan rancangan tidak tersentuh.
begin;
do $$
declare v_ids uuid[];
begin
 select array_agg(k.id) into v_ids from public.konfigurasi_pmb k
 where k.status='arsip' and not exists(select 1 from public.pendaftaran p where p.konfigurasi_id=k.id);
 if v_ids is null then return; end if;
 if exists(select 1 from public.pendaftaran p where p.konfigurasi_id=any(v_ids)) then
  raise exception 'Arsip memiliki pendaftar'; end if;
 delete from public.tarif_gelombang_reguler t using public.gelombang_pmb g
  where t.gelombang_id=g.id and g.konfigurasi_id=any(v_ids);
 delete from public.persyaratan_pmb where konfigurasi_id=any(v_ids);
 delete from public.paket_biaya_pmb where konfigurasi_id=any(v_ids);
 delete from public.aturan_potongan_spa where konfigurasi_id=any(v_ids);
 delete from public.gelombang_pmb where konfigurasi_id=any(v_ids);
 delete from public.konfigurasi_pmb where id=any(v_ids) and status='arsip';
end $$;
commit;
