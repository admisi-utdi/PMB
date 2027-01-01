-- Catatan perbaikan Admin sekaligus membuka penggantian berkas oleh calon.
create or replace function public.rpl_periksa_berkas(p_berkas uuid,p_status text,p_catatan text default null)
returns void language plpgsql security definer set search_path='' as $$
declare b pmb_private.rpl_berkas%rowtype; j pmb_private.rpl_pengajuan%rowtype;
begin
 if not public.admin_pmb() then raise exception 'Hanya Admin PMB.'; end if;
 select * into b from pmb_private.rpl_berkas where id=p_berkas;
 if not found then raise exception 'Berkas tidak tersedia.'; end if;
 select * into j from pmb_private.rpl_pengajuan where id=b.pengajuan_id for update;
 select * into b from pmb_private.rpl_berkas where id=p_berkas for update;
 if j.status not in ('verifikasi_berkas','revisi_berkas','peninjauan')
  or (j.status='peninjauan' and b.kategori<>'susulan')
  or (j.status<>'peninjauan' and b.kategori<>'awal')
  or p_status not in ('sesuai','perbaiki') or p_status is null
  or (p_status='perbaiki' and nullif(btrim(coalesce(p_catatan,'')),'') is null)
 then raise exception 'Pemeriksaan berkas tidak valid.'; end if;
 if exists(select 1 from pmb_private.rpl_berkas x where x.pengajuan_id=b.pengajuan_id
  and x.kategori=b.kategori and x.jenis=b.jenis and x.versi>b.versi)
 then raise exception 'Periksa versi berkas terbaru.'; end if;
 update pmb_private.rpl_berkas set status=p_status,catatan=nullif(btrim(p_catatan),''),
  pemeriksa_id=auth.uid(),diperiksa_pada=now() where id=b.id;
 insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan,detail)
 values(j.id,auth.uid(),'periksa_berkas',jsonb_build_object('berkas_id',b.id,'status',p_status,'catatan',p_catatan));
 if p_status='perbaiki' and j.status='verifikasi_berkas' then
  update pmb_private.rpl_pengajuan set status='revisi_berkas' where id=j.id;
  insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan,detail)
  values(j.id,auth.uid(),'minta_perbaikan',jsonb_build_object('dari',j.status,'ke','revisi_berkas','catatan',p_catatan));
 end if;
end $$;
revoke all on function public.rpl_periksa_berkas(uuid,text,text) from public,anon;
grant execute on function public.rpl_periksa_berkas(uuid,text,text) to authenticated;

-- Saat revisi, calon tidak dapat menimpa berkas yang sudah dinyatakan sesuai.
do $$
declare kode text;baru text;
begin
 select pg_get_functiondef('public.rpl_catat_berkas(uuid,text,text,text,text)'::regprocedure) into kode;
 baru:=replace(kode,' select coalesce(max(versi),0)+1 into v_versi',
 $sql$ if v_j.status='revisi_berkas' and exists(
  select 1 from pmb_private.rpl_berkas b where b.pengajuan_id=p_pengajuan and b.kategori=p_kategori
   and b.jenis=p_jenis and b.status='sesuai' and b.versi=(select max(x.versi) from pmb_private.rpl_berkas x
    where x.pengajuan_id=b.pengajuan_id and x.kategori=b.kategori and x.jenis=b.jenis)) then
  raise exception 'Berkas sudah sesuai dan tidak perlu diganti.';
 end if;
 select coalesce(max(versi),0)+1 into v_versi$sql$);
 if baru=kode then raise exception 'Definisi pencatatan berkas berubah'; end if;
 execute baru;
end $$;

-- Pengajuan yang sudah diberi catatan tetapi belum dikembalikan ikut terbuka.
with dibuka as (
 update pmb_private.rpl_pengajuan j set status='revisi_berkas'
 where j.status='verifikasi_berkas' and exists(
  select 1 from pmb_private.rpl_berkas b where b.pengajuan_id=j.id and b.kategori='awal'
   and b.status='perbaiki' and b.versi=(select max(x.versi) from pmb_private.rpl_berkas x
    where x.pengajuan_id=b.pengajuan_id and x.kategori=b.kategori and x.jenis=b.jenis))
 returning j.id,(select b.pemeriksa_id from pmb_private.rpl_berkas b
  where b.pengajuan_id=j.id and b.kategori='awal' and b.status='perbaiki'
  and b.pemeriksa_id is not null order by b.diperiksa_pada desc limit 1) as pemeriksa_id
)
insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan,detail)
select id,pemeriksa_id,'buka_koreksi_berkas',jsonb_build_object('dari','verifikasi_berkas','ke','revisi_berkas',
 'catatan','Membuka koreksi yang sudah diminta Admin; penyelarasan sistem') from dibuka where pemeriksa_id is not null;
