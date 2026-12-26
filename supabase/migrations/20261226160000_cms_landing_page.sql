-- Versi konten web terpisah dari versi biaya dan periode PMB.
create table public.konten_web_pmb (
 id uuid primary key default gen_random_uuid(),
 status text not null check (status in ('rancangan','terbit','arsip')),
 revisi integer not null default 1 check (revisi > 0),
 isi jsonb not null default '{}'::jsonb check (jsonb_typeof(isi)='object'),
 dibuat_oleh uuid references auth.users(id),
 dibuat_pada timestamptz not null default now(),
 diperbarui_pada timestamptz not null default now(),
 terbit_pada timestamptz
);
create unique index satu_rancangan_konten_web on public.konten_web_pmb(status) where status='rancangan';
create unique index satu_konten_web_terbit on public.konten_web_pmb(status) where status='terbit';
create index riwayat_konten_web on public.konten_web_pmb(dibuat_pada desc);
alter table public.konten_web_pmb enable row level security;
revoke all on public.konten_web_pmb from public, anon, authenticated;
grant select on public.konten_web_pmb to anon, authenticated;
create policy baca_konten_web on public.konten_web_pmb for select to anon,authenticated
 using (status='terbit' or (select public.admin_pmb()));

insert into public.konten_web_pmb(status,isi,terbit_pada)
values ('terbit','{"hero":{"alumniCount":7500}}'::jsonb,now());

create function public.validasi_isi_konten_web(p_isi jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare v_key text;
begin
 if p_isi is null or jsonb_typeof(p_isi)<>'object' or length(p_isi::text)>250000 then
  raise exception 'Isi konten web tidak valid atau terlalu besar'; end if;
 foreach v_key in array array['hero','contact','kip'] loop
  if p_isi ? v_key and jsonb_typeof(p_isi->v_key)<>'object' and not (v_key='kip' and p_isi->v_key='null'::jsonb) then raise exception 'Bagian % harus berupa objek',v_key; end if;
 end loop;
 foreach v_key in array array['announcements','faq','programs','pathways','gallery','testimonials'] loop
  if p_isi ? v_key and jsonb_typeof(p_isi->v_key)<>'array' then raise exception 'Bagian % harus berupa daftar',v_key; end if;
  if p_isi ? v_key and jsonb_array_length(p_isi->v_key)>80 then raise exception 'Terlalu banyak item pada %',v_key; end if;
 end loop;
 if p_isi ? 'hero' and (p_isi->'hero') ? 'alumniCount' and
   (jsonb_typeof(p_isi->'hero'->'alumniCount')<>'number' or (p_isi->'hero'->>'alumniCount')::numeric not between 0 and 100000000) then
   raise exception 'Jumlah lulusan harus antara 0 dan 100 juta'; end if;
end $$;
revoke all on function public.validasi_isi_konten_web(jsonb) from public,anon,authenticated;

create function public.simpan_rancangan_konten_web(p_isi jsonb,p_revisi integer default 0)
returns public.konten_web_pmb language plpgsql security definer set search_path='' as $$
declare v public.konten_web_pmb%rowtype;
begin
 if not public.admin_pmb() then raise exception 'Hanya Admin yang dapat mengubah konten web'; end if;
 perform public.validasi_isi_konten_web(p_isi);
 select * into v from public.konten_web_pmb where status='rancangan' for update;
 if found then
  if v.revisi<>p_revisi then raise exception 'Rancangan telah berubah. Muat ulang sebelum menyimpan'; end if;
  update public.konten_web_pmb set isi=p_isi,revisi=revisi+1,diperbarui_pada=now(),dibuat_oleh=auth.uid()
   where id=v.id returning * into v;
 else
  if p_revisi<>0 then raise exception 'Rancangan tidak ditemukan. Muat ulang halaman'; end if;
  insert into public.konten_web_pmb(status,isi,dibuat_oleh) values('rancangan',p_isi,auth.uid()) returning * into v;
 end if;
 return v;
end $$;
revoke all on function public.simpan_rancangan_konten_web(jsonb,integer) from public,anon,authenticated;
grant execute on function public.simpan_rancangan_konten_web(jsonb,integer) to authenticated;

create function public.terbitkan_konten_web(p_id uuid,p_revisi integer)
returns public.konten_web_pmb language plpgsql security definer set search_path='' as $$
declare v public.konten_web_pmb%rowtype;
begin
 if not public.admin_pmb() then raise exception 'Hanya Admin yang dapat menerbitkan konten web'; end if;
 select * into v from public.konten_web_pmb where id=p_id and status='rancangan' for update;
 if not found or v.revisi<>p_revisi then raise exception 'Rancangan berubah. Muat ulang sebelum menerbitkan'; end if;
 perform public.validasi_isi_konten_web(v.isi);
 update public.konten_web_pmb set status='arsip' where status='terbit';
 update public.konten_web_pmb set status='terbit',terbit_pada=now(),diperbarui_pada=now()
  where id=v.id returning * into v;
 return v;
end $$;
revoke all on function public.terbitkan_konten_web(uuid,integer) from public,anon,authenticated;
grant execute on function public.terbitkan_konten_web(uuid,integer) to authenticated;

create function public.pulihkan_rancangan_konten_web(p_id uuid)
returns public.konten_web_pmb language plpgsql security definer set search_path='' as $$
declare v_isi jsonb;v public.konten_web_pmb%rowtype;
begin
 if not public.admin_pmb() then raise exception 'Hanya Admin yang dapat memulihkan konten web'; end if;
 select isi into v_isi from public.konten_web_pmb where id=p_id and status in ('arsip','terbit');
 if not found then raise exception 'Versi konten tidak ditemukan'; end if;
 select * into v from public.konten_web_pmb where status='rancangan' for update;
 if found then
  update public.konten_web_pmb set isi=v_isi,revisi=revisi+1,dibuat_oleh=auth.uid(),diperbarui_pada=now()
   where id=v.id returning * into v;
 else
  insert into public.konten_web_pmb(status,isi,dibuat_oleh) values('rancangan',v_isi,auth.uid()) returning * into v;
 end if;
 return v;
end $$;
revoke all on function public.pulihkan_rancangan_konten_web(uuid) from public,anon,authenticated;
grant execute on function public.pulihkan_rancangan_konten_web(uuid) to authenticated;

