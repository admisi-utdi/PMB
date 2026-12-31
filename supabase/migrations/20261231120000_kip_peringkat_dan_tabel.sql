-- Email dan tanggal berasal dari ekspor Web KIP, bukan akun PMB atau waktu impor.
alter table pmb_private.kip_portal_pmb
 add column email_kip text check (length(email_kip)<=254),
 add column tanggal_daftar date;
alter table public.akreditasi_prodi_kip_pmb
 add column usulan_ukt_spp bigint check (usulan_ukt_spp>=0);

-- Tambahkan dua kolom ke impor yang sudah berjalan tanpa mengubah aturan cocok NIK.
do $migrasi$
declare def text;
begin
 def:=pg_get_functiondef('public.impor_portal_kip_pmb(integer,jsonb,boolean)'::regprocedure);
 if strpos(def,'prodi_2 text)')=0 or strpos(def,'prodi_2,diimpor_oleh)')=0 then
  raise exception 'Definisi impor KIP berubah'; end if;
 def:=replace(def,'prodi_2 text)','prodi_2 text,email_kip text,tanggal_daftar date)');
 def:=replace(def,'prodi_2,diimpor_oleh)','prodi_2,email_kip,tanggal_daftar,diimpor_oleh)');
 def:=replace(def,$asal$nullif(left(btrim(b.prodi_2),150),''),auth.uid()$asal$,
  $baru$nullif(left(btrim(b.prodi_2),150),''),nullif(left(btrim(b.email_kip),254),''),b.tanggal_daftar,auth.uid()$baru$);
 def:=replace(def,'prodi_2=coalesce(excluded.prodi_2,lama.prodi_2),diimpor_pada',
  'prodi_2=coalesce(excluded.prodi_2,lama.prodi_2),email_kip=coalesce(excluded.email_kip,lama.email_kip),tanggal_daftar=coalesce(excluded.tanggal_daftar,lama.tanggal_daftar),diimpor_pada');
 def:=replace(def,'where (lama.nomor_kip,lama.nama,lama.nisn,lama.kartu_kip,lama.desil,lama.prodi_1,lama.prodi_2)',
  'where (lama.nomor_kip,lama.nama,lama.nisn,lama.kartu_kip,lama.desil,lama.prodi_1,lama.prodi_2,lama.email_kip,lama.tanggal_daftar)');
 def:=replace(def,'coalesce(excluded.prodi_2,lama.prodi_2))',
  'coalesce(excluded.prodi_2,lama.prodi_2),coalesce(excluded.email_kip,lama.email_kip),coalesce(excluded.tanggal_daftar,lama.tanggal_daftar))');
 execute def;
end $migrasi$;

create or replace function public.simpan_akreditasi_prodi_kip_pmb(p_tahun integer,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare item record; lama public.akreditasi_prodi_kip_pmb%rowtype;
begin
 if auth.uid() is null or public.admin_pmb() is not true then
  raise exception 'Pengaturan KIP hanya untuk Admin aktif' using errcode='42501'; end if;
 if p_tahun not between 2000 and 2099 or not exists
  (select 1 from public.konfigurasi_pmb where tahun_akademik_mulai=p_tahun) then
  raise exception 'Tahun akademik tidak tersedia'; end if;
 if jsonb_typeof(p_data) is distinct from 'array' or jsonb_array_length(p_data) not between 1 and 20 then
  raise exception 'Periksa daftar pengaturan prodi'; end if;
 for item in select * from jsonb_to_recordset(p_data)
  as r(kode_prodi text,kategori text,revisi uuid,usulan_ukt_spp bigint) order by kode_prodi
 loop
  if item.kategori not in ('A','B','C') or not exists
   (select 1 from public.program_studi where kode=item.kode_prodi and jenjang='S1') or
   (item.usulan_ukt_spp is not null and item.usulan_ukt_spp>1000000000) then
   raise exception 'Akreditasi, usulan UKT/SPP, atau prodi tidak valid'; end if;
  select * into lama from public.akreditasi_prodi_kip_pmb
   where (tahun,kode_prodi)=(p_tahun,item.kode_prodi) for update;
  if lama.revisi is distinct from item.revisi then
   raise exception 'Pengaturan berubah. Muat ulang sebelum menyimpan.'; end if;
  if lama.kategori=item.kategori and lama.usulan_ukt_spp is not distinct from item.usulan_ukt_spp then continue; end if;
  if lama.revisi is null then
   insert into public.akreditasi_prodi_kip_pmb(tahun,kode_prodi,kategori,usulan_ukt_spp)
    values(p_tahun,item.kode_prodi,item.kategori,item.usulan_ukt_spp) on conflict do nothing;
   if not found then raise exception 'Pengaturan berubah. Muat ulang sebelum menyimpan.'; end if;
  else
   update public.akreditasi_prodi_kip_pmb set kategori=item.kategori,usulan_ukt_spp=item.usulan_ukt_spp
    where (tahun,kode_prodi)=(p_tahun,item.kode_prodi);
  end if;
 end loop;
end $$;

create or replace function public.peringkat_tpa_kip_pmb(p_tahun integer,p_jenis text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare hasil jsonb;
begin
 if auth.uid() is null or public.admin_pmb() is not true then
  raise exception 'Peringkat TPA hanya untuk Admin' using errcode='42501'; end if;
 if p_tahun is null or p_tahun not between 2000 and 2099 or
  p_jenis is null or p_jenis not in ('reguler','aspirasi') then
  raise exception 'Tahun atau jenis KIP tidak valid'; end if;
 with peserta as (
  select c.id,c.nomor,coalesce(c.nama,k.nama,'Tanpa nama') nama,coalesce(c.nik,k.nik) nik,
   k.nomor_kip,k.email_kip,k.tanggal_daftar,
   coalesce(s.jenis_kip,a.jenis_kip) jenis_kip,
   coalesce(s.nilai_tpa,a.nilai_tpa) nilai_tpa,
   coalesce(ps.nama,k.prodi_1,'Belum ada prodi') prodi,
   ak.usulan_ukt_spp,n.nim,
   c.id is not null and k.nik is not null as cocok_web_kip
  from (select * from pmb_private.kip_calon_terdaftar where tahun=p_tahun) c
  full join (select * from pmb_private.kip_portal_pmb where tahun=p_tahun) k on k.nik=c.nik
  left join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=c.id
  left join pmb_private.kip_penilaian_portal a on (a.tahun,a.nik)=(k.tahun,k.nik) and c.id is null
  left join public.program_studi ps on ps.kode=coalesce(s.prodi_dicalonkan,c.kode_prodi)
  left join public.akreditasi_prodi_kip_pmb ak on (ak.tahun,ak.kode_prodi)=(p_tahun,coalesce(ps.kode,pmb_private.kode_web_kip(k.prodi_1)))
  left join public.penerbitan_nim_pmb n on n.pendaftaran_id=c.id and n.status_nim='berlaku'
  where (c.mundur_pada is null or c.id is null) and s.mundur_pada is null
 ), peringkat as (
  select p.*,
   case when p.nilai_tpa is not null then rank() over(order by p.nilai_tpa desc nulls last) end peringkat_jenis,
   case when p.nilai_tpa is not null then rank() over(partition by p.prodi order by p.nilai_tpa desc nulls last) end peringkat_prodi
  from peserta p where p.jenis_kip=p_jenis
 )
 select coalesce(jsonb_agg(to_jsonb(peringkat) order by nilai_tpa desc nulls last,nama,nik),'[]'::jsonb)
 into hasil from peringkat;
 return hasil;
end $$;

-- Tambahan NIK hanya untuk tampilan Admin; kebijakan akses RPC tetap berlaku.
do $migrasi$
declare def text;
begin
 def:=pg_get_functiondef('pmb_private.rekap_pencalonan_kip_pmb(integer)'::regprocedure);
 if strpos(def,$asal$'id',c.id,$asal$)=0 then raise exception 'Definisi rekap KIP berubah'; end if;
 execute replace(def,$asal$'id',c.id,$asal$,$baru$'id',c.id,'nik',c.nik,$baru$);
 def:=pg_get_functiondef('public.data_dokumen_pernyataan_kip_pmb(integer,uuid)'::regprocedure);
 if strpos(def,'select p.id,p.nomor,p.nama,p.asal_sekolah')=0 then raise exception 'Definisi dokumen KIP berubah'; end if;
 execute replace(def,'select p.id,p.nomor,p.nama,p.asal_sekolah',
  'select p.id,p.nomor,p.nama,a.nomor_identitas as nik,p.asal_sekolah');
end $migrasi$;
notify pgrst,'reload schema';
