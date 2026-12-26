-- Konten web hanya memerlukan satu rancangan dan satu versi tayang.
-- Arsip konten lama tidak diperlukan untuk menghitung data pendaftar.
drop function if exists public.pulihkan_rancangan_konten_web(uuid);

create or replace function public.terbitkan_konten_web(p_id uuid,p_revisi integer)
returns public.konten_web_pmb language plpgsql security definer set search_path='' as $$
declare v_rancangan public.konten_web_pmb%rowtype;
        v_terbit public.konten_web_pmb%rowtype;
begin
 if not public.admin_pmb() then raise exception 'Hanya Admin yang dapat menerbitkan konten web'; end if;
 select * into v_rancangan from public.konten_web_pmb
  where id=p_id and status='rancangan' for update;
 if not found or v_rancangan.revisi<>p_revisi then
  raise exception 'Rancangan berubah. Muat ulang sebelum menerbitkan';
 end if;
 perform public.validasi_isi_konten_web(v_rancangan.isi);

 select * into v_terbit from public.konten_web_pmb where status='terbit' for update;
 if found then
  update public.konten_web_pmb set isi=v_rancangan.isi,
   revisi=revisi+1,dibuat_oleh=auth.uid(),diperbarui_pada=now(),terbit_pada=now()
   where id=v_terbit.id returning * into v_terbit;
 else
  insert into public.konten_web_pmb(status,isi,dibuat_oleh,terbit_pada)
   values('terbit',v_rancangan.isi,auth.uid(),now()) returning * into v_terbit;
 end if;

 delete from public.konten_web_pmb where id=v_rancangan.id;
 return v_terbit;
end $$;

delete from public.konten_web_pmb where status='arsip';
drop index if exists public.riwayat_konten_web;
alter table public.konten_web_pmb drop constraint if exists konten_web_pmb_status_check;
alter table public.konten_web_pmb add constraint konten_web_pmb_status_check
 check (status in ('rancangan','terbit'));
