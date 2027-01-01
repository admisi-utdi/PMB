-- SKS dasar adalah beban kelulusan. Katalog dapat menawarkan pilihan tambahan.
create or replace function public.rpl_terbitkan_kurikulum(p_kurikulum uuid)
returns void language plpgsql security definer set search_path='' as $$
declare
  v_k pmb_private.rpl_kurikulum%rowtype;
  v_sks_total integer;
  v_sks_wajib integer;
begin
  if not public.admin_pmb() then raise exception 'Hanya admin PMB.'; end if;

  select * into v_k from pmb_private.rpl_kurikulum
    where id=p_kurikulum for update;
  if not found or v_k.status<>'rancangan' then
    raise exception 'Rancangan kurikulum tidak tersedia.';
  end if;

  select coalesce(sum(sks),0),
    coalesce(sum(sks) filter (where sifat is distinct from 'pilihan'),0)
  into v_sks_total,v_sks_wajib
  from pmb_private.rpl_mata_kuliah
  where kurikulum_id=p_kurikulum and aktif;

  if v_k.sks_dasar < v_sks_wajib or v_k.sks_dasar > v_sks_total then
    raise exception 'SKS dasar harus mencakup seluruh SKS wajib dan tidak melebihi total SKS katalog.';
  end if;

  update pmb_private.rpl_kurikulum set status='arsip'
    where kode_prodi=v_k.kode_prodi and status='terbit';
  update pmb_private.rpl_kurikulum set status='terbit',terbit_pada=now()
    where id=v_k.id;
end $$;
revoke all on function public.rpl_terbitkan_kurikulum(uuid) from public,anon;
grant execute on function public.rpl_terbitkan_kurikulum(uuid) to authenticated;
