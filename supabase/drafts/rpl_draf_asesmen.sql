-- DRAF: terapkan setelah fondasi dan akses RPL; publikasi hasil dibuat terpisah.
begin;

create unique index rpl_satu_draf_asesmen_per_pengajuan
  on pmb_private.rpl_asesmen(pengajuan_id) where status = 'draf';

create function public.rpl_buat_draf_asesmen(p_pengajuan uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_aktor uuid := auth.uid();
  v_pengajuan pmb_private.rpl_pengajuan%rowtype;
  v_sebelumnya pmb_private.rpl_asesmen%rowtype;
  v_sks integer;
  v_versi integer;
  v_id uuid;
begin
  if v_aktor is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not exists (
    select 1 from public.pengguna
    where id = v_aktor and peran = 'kaprodi' and aktif
  ) then
    raise exception 'Sesi Kaprodi dengan MFA diperlukan.';
  end if;
  if not exists (select 1 from pmb_private.rpl_pengaturan where aktif) then
    raise exception 'RPL belum aktif.';
  end if;

  select * into v_pengajuan from pmb_private.rpl_pengajuan
  where id = p_pengajuan for update;
  if not found or v_pengajuan.status <> 'asesmen' or v_pengajuan.kurikulum_id is null then
    raise exception 'Pengajuan belum siap untuk asesmen.';
  end if;
  if not exists (
    select 1 from pmb_private.rpl_akses_prodi
    where pengguna_id = v_aktor and kode_prodi = v_pengajuan.kode_prodi and aktif
  ) then
    raise exception 'Kaprodi tidak ditugaskan pada prodi pengajuan.';
  end if;
  if exists (
    select 1 from pmb_private.rpl_asesmen
    where pengajuan_id = p_pengajuan and status = 'draf'
  ) then
    raise exception 'Draf asesmen sudah ada.';
  end if;

  select sks_dasar into v_sks from pmb_private.rpl_kurikulum
  where id = v_pengajuan.kurikulum_id and kode_prodi = v_pengajuan.kode_prodi;
  if v_sks is null then raise exception 'Kurikulum RPL belum tersedia.'; end if;
  select * into v_sebelumnya from pmb_private.rpl_asesmen
  where pengajuan_id = p_pengajuan order by versi desc limit 1;
  v_versi := coalesce(v_sebelumnya.versi, 0) + 1;

  insert into pmb_private.rpl_asesmen
    (pengajuan_id, kurikulum_id, versi, sebelumnya_id, asesor_id, sks_dasar)
  values
    (p_pengajuan, v_pengajuan.kurikulum_id, v_versi, v_sebelumnya.id, v_aktor, v_sks)
  returning id into v_id;
  insert into pmb_private.rpl_riwayat
    (pengajuan_id, asesmen_id, pengguna_id, tindakan, detail)
  values
    (p_pengajuan, v_id, v_aktor, 'buat_draf_asesmen',
     jsonb_build_object('versi', v_versi, 'sebelumnya_id', v_sebelumnya.id));
  return jsonb_build_object('id', v_id, 'versi', v_versi);
end $$;

revoke all on function public.rpl_buat_draf_asesmen(uuid) from public, anon;
grant execute on function public.rpl_buat_draf_asesmen(uuid) to authenticated;

commit;
