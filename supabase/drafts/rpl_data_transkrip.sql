-- DRAF: sumber data PDF; hanya hasil yang diterbitkan dan dapat diakses per peran.
begin;
create function public.rpl_data_transkrip(p_asesmen uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'nomorPendaftaran', p.nomor,
    'namaCalon', p.nama,
    'prodi', ps.nama,
    'periode', concat(k.tahun_akademik_mulai,'/',k.tahun_akademik_mulai+1,' ',k.semester_masuk),
    'versi', a.versi,
    'sksDasar', a.sks_dasar,
    'diterbitkanPada', a.selesai_pada,
    'mataKuliah', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'kode',m.kode,'nama',m.nama,'sks',m.sks,
        'jenis',am.jenis_pengakuan,'bukti',am.mk_asal_atau_bukti,'sksLama',am.sks_lama,
        'nilai',am.nilai_huruf,'bobot',am.bobot_nilai,'catatan',am.catatan
      ) order by m.semester,m.kode),'[]'::jsonb)
      from pmb_private.rpl_asesmen_mk am
      join pmb_private.rpl_mata_kuliah m on m.id=am.mata_kuliah_id
      where am.asesmen_id=a.id
    )
  )
  from pmb_private.rpl_asesmen a
  join pmb_private.rpl_pengajuan j on j.id=a.pengajuan_id
  join public.pendaftaran p on p.id=j.pendaftaran_id
  join public.program_studi ps on ps.kode=j.kode_prodi
  join public.konfigurasi_pmb k on k.id=p.konfigurasi_id
  join public.pengguna u on u.id=auth.uid() and u.aktif
  where a.id=p_asesmen and a.status in ('selesai','disampaikan','disetujui','ditinjau_ulang')
    and exists(select 1 from pmb_private.rpl_pengaturan where aktif)
    and (
      (u.peran='calon' and j.pengguna_id=u.id and a.status in ('disampaikan','disetujui','ditinjau_ulang'))
      or (u.peran in ('admin','operator') and public.petugas_pmb())
      or (u.peran='kaprodi' and auth.jwt()->>'aal'='aal2' and exists(
        select 1 from pmb_private.rpl_akses_prodi ap
        where ap.pengguna_id=u.id and ap.kode_prodi=j.kode_prodi and ap.aktif
      ))
    );
$$;
revoke all on function public.rpl_data_transkrip(uuid) from public,anon;
grant execute on function public.rpl_data_transkrip(uuid) to authenticated;
commit;
