insert into pmb_private.rpl_jenis_dokumen_asesmen(kode,nama,wajib,aktif,format_berkas)
values ('bukti_tambahan_2','Bukti sanggahan 2',false,true,array['application/pdf']);
update pmb_private.rpl_jenis_dokumen_asesmen set nama='Bukti sanggahan 1',format_berkas=array['application/pdf']
where kode='bukti_tambahan';
create or replace function public.rpl_daftar_syarat_berkas() returns table(kode text,nama text,wajib boolean,aktif boolean,format_berkas text[])
language sql stable security definer set search_path='' as $$
 select d.kode,d.nama,d.wajib,d.aktif,d.format_berkas from pmb_private.rpl_jenis_dokumen_asesmen d
 where d.kode ~ '^(a1_|a([2-9]|1[0-6])$|bukti_tambahan(_2)?$)'
 and exists(select 1 from public.pengguna u where u.id=auth.uid() and u.aktif)
 and (exists(select 1 from pmb_private.rpl_pengaturan where aktif) or public.admin_pmb())
 order by d.kode;
$$;
create or replace function public.rpl_catat_berkas(p_pengajuan uuid,p_jenis text,p_kategori text,p_lokasi text,p_nama text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_j pmb_private.rpl_pengajuan%rowtype; v_id uuid; v_versi integer; v_asesmen uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.pengguna where id=auth.uid() and peran='calon' and aktif)
  then raise exception 'Sesi calon diperlukan.'; end if;
 if not exists(select 1 from pmb_private.rpl_pengaturan where aktif) then raise exception 'RPL belum aktif.'; end if;
 select * into v_j from pmb_private.rpl_pengajuan where id=p_pengajuan and pengguna_id=auth.uid() for update;
 if not found or v_j.status not in ('menunggu_berkas','revisi_berkas','peninjauan') then
  raise exception 'Berkas tidak dapat diunggah pada tahap ini.'; end if;
 if p_kategori not in ('awal','susulan') or p_kategori is null or
  (v_j.status='peninjauan') is distinct from (p_kategori='susulan') or
  (p_kategori='susulan') is distinct from (p_jenis in ('bukti_tambahan','bukti_tambahan_2')) or
  p_jenis !~ '^(a1_(ijazah|pindah|pengunduran_diri)|a([2-9]|1[0-6])|bukti_tambahan(_2)?)$' or
  p_lokasi !~ ('^'||auth.uid()::text||'/rpl/'||p_pengajuan::text||'/[a-f0-9-]+[.](pdf|jpg|png)$') or
  length(coalesce(p_nama,'')) not between 1 and 180 then raise exception 'Identitas berkas tidak valid.'; end if;
 if not exists(select 1 from pmb_private.rpl_jenis_dokumen_asesmen
  where kode=p_jenis and aktif) then raise exception 'Jenis berkas tidak aktif.'; end if;
 if not exists(select 1 from storage.objects o join pmb_private.rpl_jenis_dokumen_asesmen d on d.kode=p_jenis
  where o.bucket_id='berkas-pmb' and o.name=p_lokasi and o.metadata->>'mimetype'=any(d.format_berkas)) then
  raise exception 'Berkas belum ada atau format tidak sesuai.'; end if;
 if v_j.status='revisi_berkas' and exists(
  select 1 from pmb_private.rpl_berkas b where b.pengajuan_id=p_pengajuan and b.kategori=p_kategori
   and b.jenis=p_jenis and b.status='sesuai' and b.versi=(select max(x.versi) from pmb_private.rpl_berkas x
    where x.pengajuan_id=b.pengajuan_id and x.kategori=b.kategori and x.jenis=b.jenis)) then
  raise exception 'Berkas sudah sesuai dan tidak perlu diganti.';
 end if;
 select coalesce(max(versi),0)+1 into v_versi from pmb_private.rpl_berkas
  where pengajuan_id=p_pengajuan and kategori=p_kategori and jenis=p_jenis;
 if p_kategori='susulan' then
  select id into v_asesmen from pmb_private.rpl_asesmen where pengajuan_id=p_pengajuan
   and status='ditinjau_ulang' order by versi desc limit 1;
  if v_asesmen is null then raise exception 'Versi hasil peninjauan tidak tersedia.'; end if;
 end if;
 insert into pmb_private.rpl_berkas(pengajuan_id,asesmen_id,kategori,jenis,versi,nama_asli,lokasi,pengunggah_id)
 values(p_pengajuan,v_asesmen,p_kategori,p_jenis,v_versi,p_nama,p_lokasi,auth.uid()) returning id into v_id;
 insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan,detail)
 values(p_pengajuan,auth.uid(),'unggah_berkas',jsonb_build_object('berkas_id',v_id,'jenis',p_jenis,'versi',v_versi));
 return v_id;
end $$;
