-- Jadwal tetap berjalan meskipun browser calon sudah ditutup.
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;
revoke all on net.http_request_queue from public,anon,authenticated;

do $$ begin
 if not exists(select 1 from vault.secrets where name='pmb_drive_worker_token') then
  perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'pmb_drive_worker_token','Token privat pekerja penataan Drive PMB');
 end if;
 if not exists(select 1 from vault.secrets where name='pmb_drive_worker_url') then
  perform vault.create_secret('https://pmb-xi.vercel.app/api/internal/drive','pmb_drive_worker_url','Alamat pekerja Drive; perbarui saat pindah server');
 end if;
end $$;

create or replace function public.otorisasi_pekerja_drive_pmb(p_token text)
returns boolean language sql stable security definer set search_path='' as $$
 select length(p_token)=64 and exists(
  select 1 from vault.decrypted_secrets where name='pmb_drive_worker_token' and decrypted_secret=p_token
 )
$$;
revoke all on function public.otorisasi_pekerja_drive_pmb(text) from public,anon,authenticated;
grant execute on function public.otorisasi_pekerja_drive_pmb(text) to service_role;

create or replace function pmb_private.jalankan_jadwal_drive_pmb()
returns void language plpgsql security definer set search_path='' as $$
declare v_url text;v_token text;
begin
 if not exists(select 1 from public.antrean_penataan_drive_pmb q
  where (q.status='menunggu' and q.coba_pada<=now())
   or (q.status='diproses' and q.terkunci_sampai<now())) then return; end if;
 select decrypted_secret into v_url from vault.decrypted_secrets where name='pmb_drive_worker_url';
 select decrypted_secret into v_token from vault.decrypted_secrets where name='pmb_drive_worker_token';
 if v_url is null or v_token is null then raise exception 'Pekerja Drive belum dikonfigurasi'; end if;
 perform net.http_post(url=>v_url,headers=>jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||v_token),body=>'{}'::jsonb,timeout_milliseconds=>10000);
end $$;
revoke all on function pmb_private.jalankan_jadwal_drive_pmb() from public,anon,authenticated;
select cron.schedule('pmb-penataan-drive','* * * * *','select pmb_private.jalankan_jadwal_drive_pmb()');
