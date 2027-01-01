-- DRAF: Admisi menyampaikan hasil menggunakan tarif snapshot paket PMB saat mendaftar.
begin;
create function public.rpl_sampaikan_hasil(p_asesmen uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_aktor uuid := auth.uid();
  v_asesmen pmb_private.rpl_asesmen%rowtype;
  v_pengajuan pmb_private.rpl_pengajuan%rowtype;
  v_tarif bigint;
begin
  if v_aktor is null or not public.petugas_pmb() then
    raise exception 'Sesi petugas Admisi diperlukan.';
  end if;
  if not exists(select 1 from pmb_private.rpl_pengaturan where aktif) then
    raise exception 'RPL belum aktif.';
  end if;
  select * into v_asesmen from pmb_private.rpl_asesmen
  where id=p_asesmen and status='selesai' for update;
  if not found then raise exception 'Hasil Kaprodi belum siap disampaikan.'; end if;
  select * into v_pengajuan from pmb_private.rpl_pengajuan
  where id=v_asesmen.pengajuan_id and status='hasil_kaprodi' for update;
  if not found or v_pengajuan.pendaftaran_id is null then
    raise exception 'Pengajuan belum siap untuk penyampaian hasil.';
  end if;
  select (p.rincian_biaya->>'anvullen_per_sks')::bigint into v_tarif
  from public.pendaftaran p
  where p.id=v_pengajuan.pendaftaran_id and p.kode_prodi=v_pengajuan.kode_prodi
    and p.paket_biaya_id is not null;
  if v_tarif is null or v_tarif < 0 or v_tarif > 2147483647 then
    raise exception 'Tarif resmi RPL pada snapshot pendaftaran belum tersedia.';
  end if;
  update pmb_private.rpl_asesmen set status='disampaikan',
    tarif_per_sks=v_tarif::integer,disampaikan_pada=now() where id=p_asesmen;
  update pmb_private.rpl_pengajuan set status='menunggu_tanggapan'
  where id=v_pengajuan.id;
  insert into pmb_private.rpl_riwayat
    (pengajuan_id,asesmen_id,pengguna_id,tindakan,detail)
  values (v_pengajuan.id,p_asesmen,v_aktor,'sampaikan_hasil',
    jsonb_build_object('versi',v_asesmen.versi,'tarif_per_sks',v_tarif));
  return jsonb_build_object('asesmen_id',p_asesmen,'versi',v_asesmen.versi,
    'tarif_per_sks',v_tarif,'sks_sisa',v_asesmen.sisa_sks,
    'estimasi_anvullen',v_asesmen.sisa_sks::bigint*v_tarif);
end $$;
revoke all on function public.rpl_sampaikan_hasil(uuid) from public,anon;
grant execute on function public.rpl_sampaikan_hasil(uuid) to authenticated;
commit;
