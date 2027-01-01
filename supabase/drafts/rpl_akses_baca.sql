-- DRAF: jalankan setelah rpl_fondasi_tertutup.sql dan setelah riwayat migrasi PMB diselaraskan.
begin;

alter table public.pengguna drop constraint pengguna_peran_check;
alter table public.pengguna add constraint pengguna_peran_check
  check (peran in ('admin', 'operator', 'calon', 'kaprodi'));
create index rpl_pengajuan_pemilik on pmb_private.rpl_pengajuan(pengguna_id, dibuat_pada desc);

-- Kaprodi tidak mendapat hak langsung pada tabel privat. Akun dan penugasan prodi
-- dibuat oleh alur administrasi terpisah setelah MFA terdaftar.
create function public.rpl_ringkasan_pengajuan(p_pengajuan uuid)
returns table (id uuid, pendaftaran_id uuid, kode_prodi text, status text, dibuat_pada timestamptz)
language sql stable security definer set search_path = '' as $$
  select j.id, j.pendaftaran_id, j.kode_prodi, j.status, j.dibuat_pada
  from pmb_private.rpl_pengajuan j
  join public.pengguna u on u.id = auth.uid() and u.aktif
  where j.id = p_pengajuan
    and exists (select 1 from pmb_private.rpl_pengaturan where aktif)
    and (
      (u.peran = 'calon' and j.pengguna_id = u.id)
      or (u.peran in ('admin', 'operator') and public.petugas_pmb())
      or (u.peran = 'kaprodi'
        and auth.jwt()->>'aal' = 'aal2'
        and exists (
          select 1 from pmb_private.rpl_akses_prodi a
          where a.pengguna_id = u.id and a.kode_prodi = j.kode_prodi and a.aktif
        ))
    );
$$;
revoke all on function public.rpl_ringkasan_pengajuan(uuid) from public, anon;
grant execute on function public.rpl_ringkasan_pengajuan(uuid) to authenticated;

create function public.rpl_daftar_pengajuan()
returns table (id uuid, pendaftaran_id uuid, nomor text, nama text, kode_prodi text,
  status text, versi_terakhir integer, asesmen_id_hasil uuid, dibuat_pada timestamptz)
language sql stable security definer set search_path = '' as $$
  select j.id,j.pendaftaran_id,p.nomor,p.nama,j.kode_prodi,j.status,
    (select max(a.versi) from pmb_private.rpl_asesmen a where a.pengajuan_id=j.id),
    (select a.id from pmb_private.rpl_asesmen a where a.pengajuan_id=j.id
      and a.status in ('selesai','disampaikan','disetujui','ditinjau_ulang')
      order by a.versi desc limit 1),j.dibuat_pada
  from pmb_private.rpl_pengajuan j
  left join public.pendaftaran p on p.id=j.pendaftaran_id
  join public.pengguna u on u.id=auth.uid() and u.aktif
  where exists(select 1 from pmb_private.rpl_pengaturan where aktif)
    and (
      (u.peran='calon' and j.pengguna_id=u.id)
      or (u.peran in ('admin','operator') and public.petugas_pmb())
      or (u.peran='kaprodi' and auth.jwt()->>'aal'='aal2' and exists(
        select 1 from pmb_private.rpl_akses_prodi ap
        where ap.pengguna_id=u.id and ap.kode_prodi=j.kode_prodi and ap.aktif
      ))
    );
$$;
revoke all on function public.rpl_daftar_pengajuan() from public,anon;
grant execute on function public.rpl_daftar_pengajuan() to authenticated;

create function public.rpl_draf_asesmen(p_pengajuan uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'asesmenId',a.id,'pengajuanId',j.id,'versi',a.versi,
    'kodeProdi',j.kode_prodi,'sksDasar',a.sks_dasar,
    'mataKuliah',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'id',m.id,'kode',m.kode,'nama',m.nama,'sks',m.sks,
        'semester',m.semester,'jenis',am.jenis_pengakuan,
        'bukti',am.mk_asal_atau_bukti,'sksLama',am.sks_lama,
        'nilai',am.nilai_huruf,'catatan',am.catatan
      ) order by m.semester,m.kode),'[]'::jsonb)
      from pmb_private.rpl_mata_kuliah m
      left join pmb_private.rpl_asesmen_mk am on am.mata_kuliah_id=m.id and am.asesmen_id=a.id
      where m.kurikulum_id=a.kurikulum_id and m.aktif
    )
  )
  from pmb_private.rpl_pengajuan j
  join pmb_private.rpl_asesmen a on a.pengajuan_id=j.id and a.status='draf'
  join public.pengguna u on u.id=auth.uid() and u.peran='kaprodi' and u.aktif
  join pmb_private.rpl_akses_prodi ap on ap.pengguna_id=u.id
    and ap.kode_prodi=j.kode_prodi and ap.aktif
  where j.id=p_pengajuan and j.status='asesmen' and auth.jwt()->>'aal'='aal2'
    and exists(select 1 from pmb_private.rpl_pengaturan where aktif);
$$;
revoke all on function public.rpl_draf_asesmen(uuid) from public,anon;
grant execute on function public.rpl_draf_asesmen(uuid) to authenticated;

commit;
