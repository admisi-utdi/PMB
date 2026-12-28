begin;
set local lock_timeout='5s';
-- Keep legacy files readable, but require server validation for new client uploads.
create policy unggahan_pmb_validasi_server on storage.objects as restrictive for insert to authenticated with check (bucket_id<>'berkas-pmb');
CREATE OR REPLACE FUNCTION public.buat_tantangan_akun_pmb()
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v public.tantangan_akun_pmb%rowtype;
begin
  if not public.ambil_kuota_otp_pmb('captcha-global',100,60) then raise exception 'Terlalu banyak permintaan soal keamanan. Coba lagi sebentar.'; end if;
  delete from public.tantangan_akun_pmb where id in (select id from public.tantangan_akun_pmb where kedaluwarsa_pada<now()-interval '1 day' limit 500);
  insert into public.tantangan_akun_pmb(angka_1, angka_2)
  values (floor(random() * 8 + 2)::integer, floor(random() * 8 + 2)::integer)
  returning * into v;
  return jsonb_build_object('id', v.id, 'angka_1', v.angka_1, 'angka_2', v.angka_2);
end $function$;
commit;
