create function pmb_private.rpl_salin_baris_revisi(p_draf uuid) returns void
language sql set search_path='' as $$
 insert into pmb_private.rpl_asesmen_mk
 (asesmen_id,pengajuan_id,kurikulum_id,mata_kuliah_id,sks_mk,diakui,jenis_pengakuan,mk_asal_atau_bukti,sks_lama,nilai_huruf,bobot_nilai,catatan)
 select d.id,d.pengajuan_id,d.kurikulum_id,m.mata_kuliah_id,m.sks_mk,m.diakui,m.jenis_pengakuan,m.mk_asal_atau_bukti,m.sks_lama,m.nilai_huruf,m.bobot_nilai,m.catatan
 from pmb_private.rpl_asesmen d join pmb_private.rpl_asesmen asal
 on asal.id=d.sebelumnya_id and asal.pengajuan_id=d.pengajuan_id and asal.kurikulum_id=d.kurikulum_id
 join pmb_private.rpl_asesmen_mk m on m.asesmen_id=asal.id
 where d.id=p_draf and d.status='draf' and asal.status='ditinjau_ulang'
 on conflict (asesmen_id,mata_kuliah_id) do nothing;
$$;
revoke all on function pmb_private.rpl_salin_baris_revisi(uuid) from public,anon,authenticated;

do $$
declare definisi text:=pg_get_functiondef('public.rpl_buat_draf_asesmen(uuid)'::regprocedure);
begin
 if strpos(definisi,'returning id into v_id;')=0 then raise exception 'Definisi draf tidak dikenali'; end if;
 execute replace(definisi,'returning id into v_id;', 'returning id into v_id;
  perform pmb_private.rpl_salin_baris_revisi(v_id);');
end $$;
select pmb_private.rpl_salin_baris_revisi(id) from pmb_private.rpl_asesmen where status='draf' and sebelumnya_id is not null;
