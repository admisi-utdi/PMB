-- Pengingat pekerjaan NIM: tetap ada sampai NIM beserta PDF sudah diterbitkan.
create function pmb_private.hitung_nim_siap() returns bigint
language sql stable security definer set search_path='' as $$
 select count(*) from public.pendaftaran p
 where p.status='diterima' and p.mundur_pada is null and coalesce(p.hasil_pembiayaan,'')<>'menunggu'
 and not exists(select 1 from public.penerbitan_nim_pmb n where n.pendaftaran_id=p.id and (n.status_nim='dilepas' or n.id_drive is not null))
 and (coalesce((p.rincian_biaya->>'biaya_daftar')::numeric,0)=0
  or exists(select 1 from public.tagihan_aktif_pmb t where t.pendaftaran_id=p.id and t.jenis='pendaftaran' and t.pembayar='calon' and t.nominal>0))
 and not exists(select 1 from public.tagihan_aktif_pmb t where t.pendaftaran_id=p.id and t.jenis='pendaftaran' and t.pembayar='calon' and t.nominal>0 and t.status<>'lunas')
 and not exists(select 1 from public.tagihan_aktif_pmb t where t.pendaftaran_id=p.id and t.pembayar='calon' and (t.jenis='kuliah_pertama' or t.jenis='ipi' and t.urutan=1) and t.nominal>0 and t.status<>'lunas')
 and (p.hasil_pembiayaan='lolos'
  or exists(select 1 from public.tagihan_aktif_pmb t where t.pendaftaran_id=p.id and t.pembayar='calon' and t.jenis='kuliah_pertama' and (t.nominal>0 or p.rincian_biaya ? 'individual' and t.status='lunas'))
  or coalesce((p.rincian_biaya->>'tagihan_pertama')::numeric,0)>0 and exists(select 1 from public.tagihan_aktif_pmb t where t.pendaftaran_id=p.id and t.pembayar='calon' and t.jenis='ipi' and t.urutan=1 and t.nominal=(p.rincian_biaya->>'tagihan_pertama')::numeric));
$$;
revoke all on function pmb_private.hitung_nim_siap() from public,anon,authenticated;
do $migrasi$
declare definisi text;
begin
 definisi:=pg_get_functiondef('public.badge_menu_petugas_pmb(text)'::regprocedure);
 if position('return hasil;' in definisi)=0 then raise exception 'Definisi badge tidak sesuai'; end if;
 definisi:=replace(definisi,'return hasil;','return hasil || jsonb_build_object(''nim'',pmb_private.hitung_nim_siap());');
 execute definisi;
end $migrasi$;
