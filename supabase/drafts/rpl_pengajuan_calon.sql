-- DRAF: pengajuan RPL memakai pendaftaran PMB sebagai sumber identitas dan periode.
begin;
create function public.rpl_mulai_pengajuan(p_pendaftaran uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_aktor uuid:=auth.uid(); v_p public.pendaftaran%rowtype; v_id uuid;
begin
  if v_aktor is null or not exists(select 1 from public.pengguna where id=v_aktor and peran='calon' and aktif) then
    raise exception 'Sesi calon diperlukan.';
  end if;
  if not exists(select 1 from pmb_private.rpl_pengaturan where aktif) then raise exception 'RPL belum aktif.'; end if;
  select * into v_p from public.pendaftaran where id=p_pendaftaran and pengguna_id=v_aktor;
  if not found or v_p.paket_biaya_id is null or not exists(
    select 1 from public.paket_biaya_pmb b
    where b.id=v_p.paket_biaya_id and b.jalur='rpl' and b.kode_prodi=v_p.kode_prodi
  ) or not exists(
    select 1 from public.data_awal_pendaftaran a
    where a.pendaftaran_id=v_p.id and a.jalur_masuk='rpl'
  ) then raise exception 'Pendaftaran PMB RPL tidak tersedia untuk akun ini.'; end if;
  insert into pmb_private.rpl_pengajuan(pendaftaran_id,pengguna_id,kode_prodi)
  values(v_p.id,v_aktor,v_p.kode_prodi)
  on conflict (pendaftaran_id) do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from pmb_private.rpl_pengajuan
    where pendaftaran_id=p_pendaftaran and pengguna_id=v_aktor;
  else
    insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan)
    values(v_id,v_aktor,'mulai_pengajuan');
  end if;
  if v_id is null then raise exception 'Pengajuan RPL tidak dapat dibuka.'; end if;
  return v_id;
end $$;
revoke all on function public.rpl_mulai_pengajuan(uuid) from public,anon;
grant execute on function public.rpl_mulai_pengajuan(uuid) to authenticated;

create function public.rpl_simpan_biodata(p_pengajuan uuid,p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_aktor uuid:=auth.uid(); v_status text;
begin
  if v_aktor is null or not exists(select 1 from public.pengguna where id=v_aktor and peran='calon' and aktif) then
    raise exception 'Sesi calon diperlukan.';
  end if;
  if p_data is null or jsonb_typeof(p_data)<>'object' or length(p_data::text)>8192 then
    raise exception 'Biodata RPL tidak valid.';
  end if;
  select status into v_status from pmb_private.rpl_pengajuan
  where id=p_pengajuan and pengguna_id=v_aktor for update;
  if v_status not in ('draf','revisi_berkas') or v_status is null then
    raise exception 'Biodata tidak dapat diubah pada tahap ini.';
  end if;
  update pmb_private.rpl_pengajuan set
    kasus_a1=nullif(btrim(p_data->>'kasus_a1'),''),
    status_perkawinan=nullif(btrim(p_data->>'status_perkawinan'),''),
    kebangsaan=nullif(btrim(p_data->>'kebangsaan'),''),
    alamat_ktp=nullif(btrim(p_data->>'alamat_ktp'),''),
    kode_pos=nullif(btrim(p_data->>'kode_pos'),''),
    pendidikan_terakhir=nullif(btrim(p_data->>'pendidikan_terakhir'),''),
    institusi_asal=nullif(btrim(p_data->>'institusi_asal'),''),
    prodi_asal=nullif(btrim(p_data->>'prodi_asal'),''),
    tahun_lulus=nullif(p_data->>'tahun_lulus','')::integer,
    instansi_pekerjaan=nullif(btrim(p_data->>'instansi_pekerjaan'),''),
    telepon_rumah=nullif(btrim(p_data->>'telepon_rumah'),''),
    telepon_kantor=nullif(btrim(p_data->>'telepon_kantor'),''),
    dasar_rekognisi=nullif(btrim(p_data->>'dasar_rekognisi'),''),
    riwayat_pekerjaan=coalesce(p_data->'riwayat_pekerjaan','[]'::jsonb)
  where id=p_pengajuan;
  insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan)
  values(p_pengajuan,v_aktor,'simpan_biodata');
end $$;
revoke all on function public.rpl_simpan_biodata(uuid,jsonb) from public,anon;
grant execute on function public.rpl_simpan_biodata(uuid,jsonb) to authenticated;

create function public.rpl_kirim_pengajuan(p_pengajuan uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_aktor uuid:=auth.uid(); v_p pmb_private.rpl_pengajuan%rowtype;
begin
  if v_aktor is null or not exists(select 1 from public.pengguna where id=v_aktor and peran='calon' and aktif) then
    raise exception 'Sesi calon diperlukan.';
  end if;
  select * into v_p from pmb_private.rpl_pengajuan
  where id=p_pengajuan and pengguna_id=v_aktor for update;
  if not found or v_p.status<>'draf' or v_p.pendaftaran_id is null then
    raise exception 'Draf pengajuan RPL tidak tersedia.';
  end if;
  if v_p.kasus_a1 is null or v_p.status_perkawinan is null or
     nullif(btrim(coalesce(v_p.kebangsaan,'')),'') is null or
     nullif(btrim(coalesce(v_p.pendidikan_terakhir,'')),'') is null or
     nullif(btrim(coalesce(v_p.institusi_asal,'')),'') is null or
     v_p.dasar_rekognisi is null then
    raise exception 'Biodata wajib RPL belum lengkap.';
  end if;
  update pmb_private.rpl_pengajuan set status='validasi_biaya_pendaftaran' where id=p_pengajuan;
  insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan)
  values(p_pengajuan,v_aktor,'kirim_pengajuan');
end $$;
revoke all on function public.rpl_kirim_pengajuan(uuid) from public,anon;
grant execute on function public.rpl_kirim_pengajuan(uuid) to authenticated;
commit;
