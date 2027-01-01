-- DRAF: terapkan sesudah fondasi dan akses RPL, dalam rilis yang menyediakan alur asesmen.
begin;

create function public.rpl_tanggapi_hasil(
  p_pengajuan uuid,
  p_asesmen uuid,
  p_keputusan text,
  p_alasan text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_pengajuan pmb_private.rpl_pengajuan%rowtype;
  v_asesmen pmb_private.rpl_asesmen%rowtype;
  v_aktor uuid := auth.uid();
  v_status text;
begin
  if v_aktor is null or not exists (
    select 1 from public.pengguna
    where id = v_aktor and peran = 'calon' and aktif
  ) then
    raise exception 'Calon tidak memiliki sesi aktif.';
  end if;
  if not exists (select 1 from pmb_private.rpl_pengaturan where aktif) then
    raise exception 'RPL belum aktif.';
  end if;
  if p_keputusan not in ('setuju', 'peninjauan') or p_keputusan is null then
    raise exception 'Keputusan hasil RPL tidak valid.';
  end if;
  if p_keputusan = 'peninjauan' and nullif(btrim(coalesce(p_alasan, '')), '') is null then
    raise exception 'Alasan peninjauan wajib diisi.';
  end if;

  select * into v_pengajuan
  from pmb_private.rpl_pengajuan
  where id = p_pengajuan and pengguna_id = v_aktor
  for update;
  if not found or v_pengajuan.status <> 'menunggu_tanggapan' then
    raise exception 'Pengajuan tidak tersedia untuk tanggapan.';
  end if;

  select * into v_asesmen
  from pmb_private.rpl_asesmen
  where id = p_asesmen and pengajuan_id = p_pengajuan and status = 'disampaikan'
  for update;
  if not found or exists (
    select 1 from pmb_private.rpl_asesmen
    where pengajuan_id = p_pengajuan and versi > v_asesmen.versi
  ) then
    raise exception 'Versi hasil yang ditanggapi bukan versi aktif.';
  end if;

  v_status := case p_keputusan when 'setuju' then 'disetujui' else 'peninjauan' end;
  insert into pmb_private.rpl_tanggapan_hasil
    (pengajuan_id, asesmen_id, pengguna_id, keputusan, alasan)
  values
    (p_pengajuan, p_asesmen, v_aktor, p_keputusan,
     case when p_keputusan = 'peninjauan' then btrim(p_alasan) else null end);
  update pmb_private.rpl_asesmen
  set status = case p_keputusan when 'setuju' then 'disetujui' else 'ditinjau_ulang' end
  where id = p_asesmen;
  update pmb_private.rpl_pengajuan set status = v_status where id = p_pengajuan;
  insert into pmb_private.rpl_riwayat
    (pengajuan_id, asesmen_id, pengguna_id, tindakan, detail)
  values
    (p_pengajuan, p_asesmen, v_aktor, 'tanggapan_hasil',
     jsonb_build_object('keputusan', p_keputusan, 'versi', v_asesmen.versi));
  return v_status;
end $$;

revoke all on function public.rpl_tanggapi_hasil(uuid,uuid,text,text) from public, anon;
grant execute on function public.rpl_tanggapi_hasil(uuid,uuid,text,text) to authenticated;

commit;
