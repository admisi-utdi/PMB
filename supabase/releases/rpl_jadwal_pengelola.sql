-- Jadwal sebelum asesmen, ketika draf asesmen Kaprodi belum dibuat.
create table pmb_private.rpl_jadwal_pengelola (
  pengajuan_id uuid primary key references pmb_private.rpl_pengajuan(id),
  jadwal timestamptz not null,
  lokasi text not null,
  catatan text,
  aktif boolean not null default true,
  diubah_oleh uuid not null references public.pengguna(id),
  diubah_pada timestamptz not null default now()
);
alter table pmb_private.rpl_jadwal_pengelola enable row level security;
revoke all on table pmb_private.rpl_jadwal_pengelola from public, anon, authenticated;

create function public.rpl_koordinasi_wawancara(p_pengajuan uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object(
    'telepon', case when izin.kontak then p.telepon end,
    'email', case when izin.kontak then a.email end,
    'wawancara', case when w.aktif then jsonb_build_object(
      'jadwal',w.jadwal,'lokasi',w.lokasi,'catatan',w.catatan) end)
  from pmb_private.rpl_pengajuan j
  join public.pendaftaran p on p.id=j.pendaftaran_id
  join public.pengguna u on u.id=auth.uid() and u.aktif
  left join public.data_awal_pendaftaran a on a.pendaftaran_id=p.id
  left join pmb_private.rpl_jadwal_pengelola w on w.pengajuan_id=j.id
  cross join lateral (select j.status='menunggu_pengelola' and
    (public.admin_pmb() or u.peran='pengelola_rpl') as kontak) izin
  where j.id=p_pengajuan and pmb_private.rpl_pengajuan_sudah_aktif(j.id)
    and (izin.kontak or (w.aktif and u.peran in ('admin','calon','kaprodi')
      and public.rpl_detail_pengajuan(j.id) is not null));
$$;

create function public.rpl_simpan_jadwal_pengelola(
  p_pengajuan uuid, p_jadwal timestamptz, p_lokasi text, p_catatan text
) returns void
language plpgsql security definer set search_path='' as $$
begin
  if not (public.admin_pmb() or exists (
    select 1 from public.pengguna where id=auth.uid() and aktif and peran='pengelola_rpl'
  )) then raise exception 'Hanya Admin atau Pengelola RPL.'; end if;

  perform 1 from pmb_private.rpl_pengajuan
    where id=p_pengajuan and status='menunggu_pengelola'
      and pmb_private.rpl_pengajuan_sudah_aktif(id) for update;
  if not found then raise exception 'Pengajuan belum berada di tahap Pengelola RPL.'; end if;

  if p_jadwal is null then
    update pmb_private.rpl_jadwal_pengelola set aktif=false, diubah_oleh=auth.uid(), diubah_pada=now()
      where pengajuan_id=p_pengajuan and aktif;
    if not found then return; end if;
  else
    if not isfinite(p_jadwal) or p_jadwal <= now()
      or length(btrim(coalesce(p_lokasi,''))) not between 1 and 500
      or length(coalesce(p_catatan,'')) > 1000 then
      raise exception 'Isi jadwal mendatang, lokasi atau tautan, dan catatan maksimum 1.000 karakter.';
    end if;
    insert into pmb_private.rpl_jadwal_pengelola
      (pengajuan_id,jadwal,lokasi,catatan,diubah_oleh)
      values(p_pengajuan,p_jadwal,btrim(p_lokasi),nullif(btrim(p_catatan),''),auth.uid())
    on conflict (pengajuan_id) do update set jadwal=excluded.jadwal,lokasi=excluded.lokasi,
      catatan=excluded.catatan,aktif=true,diubah_oleh=auth.uid(),diubah_pada=now();
  end if;

  insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan,detail)
    values(p_pengajuan,auth.uid(),case when p_jadwal is null then 'batalkan_wawancara_pengelola'
      else 'jadwalkan_wawancara_pengelola' end,jsonb_build_object('jadwal',p_jadwal));
end $$;

revoke all on function public.rpl_koordinasi_wawancara(uuid) from public, anon;
revoke all on function public.rpl_simpan_jadwal_pengelola(uuid,timestamptz,text,text) from public, anon;
grant execute on function public.rpl_koordinasi_wawancara(uuid) to authenticated;
grant execute on function public.rpl_simpan_jadwal_pengelola(uuid,timestamptz,text,text) to authenticated;
