-- DRAF: nilai dan SKS hasil asesmen bersumber dari baris mata kuliah yang tersimpan.
begin;

create function public.rpl_simpan_penilaian_mk(
  p_asesmen uuid, p_mata_kuliah uuid, p_jenis text,
  p_bukti text, p_sks_lama integer, p_nilai text, p_catatan text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_aktor uuid := auth.uid();
  v_asesmen pmb_private.rpl_asesmen%rowtype;
  v_mk pmb_private.rpl_mata_kuliah%rowtype;
  v_bobot numeric(4,2);
  v_id uuid;
begin
  if v_aktor is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not exists (
    select 1 from public.pengguna where id=v_aktor and peran='kaprodi' and aktif
  ) then raise exception 'Sesi Kaprodi dengan MFA diperlukan.'; end if;
  if not exists(select 1 from pmb_private.rpl_pengaturan where aktif) then
    raise exception 'RPL belum aktif.';
  end if;
  select * into v_asesmen from pmb_private.rpl_asesmen
  where id=p_asesmen and status='draf' and asesor_id=v_aktor for update;
  if not found then raise exception 'Draf asesmen tidak tersedia.'; end if;
  if not exists (
    select 1 from pmb_private.rpl_pengajuan j
    join pmb_private.rpl_akses_prodi a
      on a.kode_prodi=j.kode_prodi and a.pengguna_id=v_aktor and a.aktif
    where j.id=v_asesmen.pengajuan_id and j.status='asesmen'
  ) then raise exception 'Kaprodi tidak memiliki akses ke pengajuan.'; end if;
  select * into v_mk from pmb_private.rpl_mata_kuliah
  where id=p_mata_kuliah and kurikulum_id=v_asesmen.kurikulum_id and aktif;
  if not found then raise exception 'Mata kuliah tidak ada dalam kurikulum asesmen.'; end if;
  if p_jenis is not null and p_jenis not in ('transfer','perolehan') then
    raise exception 'Dasar rekognisi tidak valid.';
  end if;
  if p_jenis is not null then
    if nullif(btrim(coalesce(p_bukti,'')),'') is null or p_nilai is null then
      raise exception 'Bukti dan nilai wajib untuk mata kuliah yang diakui.';
    end if;
    select bobot into v_bobot from pmb_private.rpl_skala_nilai
    where huruf=p_nilai and aktif;
    if not found then raise exception 'Nilai tidak tersedia pada skala aktif.'; end if;
  else
    if p_sks_lama is not null or p_nilai is not null then
      raise exception 'Mata kuliah tidak diakui tidak boleh memiliki SKS lama atau nilai.';
    end if;
  end if;
  insert into pmb_private.rpl_asesmen_mk
    (asesmen_id,pengajuan_id,kurikulum_id,mata_kuliah_id,sks_mk,diakui,
     jenis_pengakuan,mk_asal_atau_bukti,sks_lama,nilai_huruf,bobot_nilai,catatan)
  values
    (v_asesmen.id,v_asesmen.pengajuan_id,v_asesmen.kurikulum_id,v_mk.id,v_mk.sks,
     p_jenis is not null,p_jenis,nullif(btrim(coalesce(p_bukti,'')),''),
     case when p_jenis is not null then p_sks_lama else null end,
     case when p_jenis is not null then p_nilai else null end,v_bobot,
     nullif(btrim(coalesce(p_catatan,'')),''))
  on conflict (asesmen_id,mata_kuliah_id) do update set
    diakui=excluded.diakui,jenis_pengakuan=excluded.jenis_pengakuan,
    mk_asal_atau_bukti=excluded.mk_asal_atau_bukti,sks_lama=excluded.sks_lama,
    nilai_huruf=excluded.nilai_huruf,bobot_nilai=excluded.bobot_nilai,
    catatan=excluded.catatan
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.rpl_simpan_penilaian_mk(uuid,uuid,text,text,integer,text,text) from public,anon;
grant execute on function public.rpl_simpan_penilaian_mk(uuid,uuid,text,text,integer,text,text) to authenticated;

create function public.rpl_terbitkan_hasil(p_asesmen uuid,p_komentar text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_aktor uuid := auth.uid();
  v_asesmen pmb_private.rpl_asesmen%rowtype;
  v_pengajuan pmb_private.rpl_pengajuan%rowtype;
  v_total integer;
  v_dinilai integer;
  v_diakui integer;
begin
  if v_aktor is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not exists (
    select 1 from public.pengguna where id=v_aktor and peran='kaprodi' and aktif
  ) then raise exception 'Sesi Kaprodi dengan MFA diperlukan.'; end if;
  if not exists(select 1 from pmb_private.rpl_pengaturan where aktif) then
    raise exception 'RPL belum aktif.';
  end if;
  if nullif(btrim(coalesce(p_komentar,'')),'') is null then
    raise exception 'Komentar hasil wajib diisi.';
  end if;
  select * into v_asesmen from pmb_private.rpl_asesmen
  where id=p_asesmen and status='draf' and asesor_id=v_aktor for update;
  if not found then raise exception 'Draf asesmen tidak tersedia.'; end if;
  select * into v_pengajuan from pmb_private.rpl_pengajuan
  where id=v_asesmen.pengajuan_id and status='asesmen' for update;
  if not found or not exists (
    select 1 from pmb_private.rpl_akses_prodi
    where pengguna_id=v_aktor and kode_prodi=v_pengajuan.kode_prodi and aktif
  ) then raise exception 'Kaprodi tidak memiliki akses ke pengajuan.'; end if;
  select count(*) into v_total from pmb_private.rpl_mata_kuliah
  where kurikulum_id=v_asesmen.kurikulum_id and aktif;
  select count(*),coalesce(sum(sks_diakui),0) into v_dinilai,v_diakui
  from pmb_private.rpl_asesmen_mk where asesmen_id=v_asesmen.id;
  if v_total=0 or v_total<>v_dinilai or v_diakui>v_asesmen.sks_dasar then
    raise exception 'Penilaian setiap mata kuliah belum lengkap atau SKS tidak valid.';
  end if;
  update pmb_private.rpl_asesmen set status='selesai',komentar=btrim(p_komentar),
    sks_diakui=v_diakui,lokasi_transkrip='rpl://asesmen/'||v_asesmen.id::text,selesai_pada=now()
  where id=v_asesmen.id;
  update pmb_private.rpl_pengajuan set status='hasil_kaprodi'
  where id=v_asesmen.pengajuan_id;
  insert into pmb_private.rpl_riwayat
    (pengajuan_id,asesmen_id,pengguna_id,tindakan,detail)
  values (v_asesmen.pengajuan_id,v_asesmen.id,v_aktor,'terbitkan_hasil',
    jsonb_build_object('versi',v_asesmen.versi,'sks_diakui',v_diakui));
  return jsonb_build_object('asesmen_id',v_asesmen.id,'versi',v_asesmen.versi,
    'sks_dasar',v_asesmen.sks_dasar,'sks_diakui',v_diakui,
    'sisa_sks',v_asesmen.sks_dasar-v_diakui);
end $$;
revoke all on function public.rpl_terbitkan_hasil(uuid,text) from public,anon;
grant execute on function public.rpl_terbitkan_hasil(uuid,text) to authenticated;

commit;
