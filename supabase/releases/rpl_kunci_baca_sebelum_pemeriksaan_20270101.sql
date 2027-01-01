-- Detail pengajuan RPL tidak dapat dibaca sebelum keputusan pemeriksaan PMB.
create or replace function pmb_private.rpl_pengajuan_sudah_aktif(p_pengajuan uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(
  select 1 from pmb_private.rpl_pengajuan j
  join public.pendaftaran p on p.id=j.pendaftaran_id
  join public.paket_biaya_pmb b on b.id=p.paket_biaya_id
   and b.jalur='rpl' and b.kode_prodi=j.kode_prodi
  where j.id=p_pengajuan and p.status in ('diperiksa','diterima')
   and j.status not in ('draf','validasi_biaya_pendaftaran')
   and exists(select 1 from public.data_awal_pendaftaran a
     where a.pendaftaran_id=p.id and a.jalur_masuk='rpl')
 );
$$;
revoke all on function pmb_private.rpl_pengajuan_sudah_aktif(uuid) from public,anon,authenticated;

do $$
declare nama text; kode text; baru text; lama text;
begin
 foreach nama in array array['rpl_detail_pengajuan','rpl_ringkasan_pengajuan','rpl_akses_berkas'] loop
  select pg_get_functiondef(p.oid) into kode from pg_proc p
   join pg_namespace n on n.oid=p.pronamespace
   where n.nspname='public' and p.proname=nama;
  if kode is null then raise exception 'Fungsi RPL % tidak tersedia',nama; end if;
  lama:=case nama
   when 'rpl_detail_pengajuan' then 'where j.id=p_pengajuan and exists'
   when 'rpl_ringkasan_pengajuan' then 'where j.id = p_pengajuan'
   else 'where b.id=p_berkas and exists' end;
  baru:=replace(kode,lama,
   replace(lama,' and exists','')||' and pmb_private.rpl_pengajuan_sudah_aktif(j.id)'||
   case when nama='rpl_ringkasan_pengajuan' then '' else ' and exists' end);
  if baru=kode then raise exception 'Pola akses RPL % berubah',nama; end if;
  execute baru;
 end loop;
end $$;

