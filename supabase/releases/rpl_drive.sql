create or replace function public.rpl_catat_drive(p_pemilik uuid,p_versi integer,p_pengajuan uuid,p_jenis text,p_kategori text,p_lokasi text,p_nama text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_j pmb_private.rpl_pengajuan%rowtype; v_id uuid; v_versi integer; v_asesmen uuid;
begin
 if p_pemilik is null or not exists(select 1 from public.pengguna where id=p_pemilik and peran='calon' and aktif)
  then raise exception 'Sesi calon diperlukan.'; end if;
 if not exists(select 1 from pmb_private.rpl_pengaturan where aktif) then raise exception 'RPL belum aktif.'; end if;
 select * into v_j from pmb_private.rpl_pengajuan where id=p_pengajuan and pengguna_id=p_pemilik for update;
 if not found or v_j.status not in ('menunggu_berkas','revisi_berkas','peninjauan') then
  raise exception 'Berkas tidak dapat diunggah pada tahap ini.'; end if;
 if p_kategori not in ('awal','susulan') or p_kategori is null or
  (v_j.status='peninjauan') is distinct from (p_kategori='susulan') or
  (p_kategori='susulan') is distinct from (p_jenis in ('bukti_tambahan','bukti_tambahan_2')) or
  p_jenis !~ '^(a1_(ijazah|pindah|pengunduran_diri)|a([2-9]|1[0-6])|bukti_tambahan(_2)?)$' or
  p_lokasi !~ '^drive:[A-Za-z0-9_-]{15,128}$' or
  length(coalesce(p_nama,'')) not between 1 and 180 then raise exception 'Identitas berkas tidak valid.'; end if;
 if not exists(select 1 from pmb_private.rpl_jenis_dokumen_asesmen
  where kode=p_jenis and aktif) then raise exception 'Jenis berkas tidak aktif.'; end if;
 if v_j.status='revisi_berkas' and exists(
  select 1 from pmb_private.rpl_berkas b where b.pengajuan_id=p_pengajuan and b.kategori=p_kategori
   and b.jenis=p_jenis and b.status='sesuai' and b.versi=(select max(x.versi) from pmb_private.rpl_berkas x
    where x.pengajuan_id=b.pengajuan_id and x.kategori=b.kategori and x.jenis=b.jenis)) then
  raise exception 'Berkas sudah sesuai dan tidak perlu diganti.';
 end if;
 select coalesce(max(versi),0)+1 into v_versi from pmb_private.rpl_berkas
  where pengajuan_id=p_pengajuan and kategori=p_kategori and jenis=p_jenis;
 if v_versi<>p_versi then raise exception 'Versi berkas telah berubah. Coba lagi.'; end if;
 if p_kategori='susulan' then
  select id into v_asesmen from pmb_private.rpl_asesmen where pengajuan_id=p_pengajuan
   and status='ditinjau_ulang' order by versi desc limit 1;
  if v_asesmen is null then raise exception 'Versi hasil peninjauan tidak tersedia.'; end if;
 end if;
 insert into pmb_private.rpl_berkas(pengajuan_id,asesmen_id,kategori,jenis,versi,nama_asli,lokasi,pengunggah_id)
 values(p_pengajuan,v_asesmen,p_kategori,p_jenis,v_versi,p_nama,p_lokasi,p_pemilik) returning id into v_id;
 insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan,detail)
 values(p_pengajuan,p_pemilik,'unggah_berkas',jsonb_build_object('berkas_id',v_id,'jenis',p_jenis,'versi',v_versi));
 return v_id;
end $$;

revoke all on function public.rpl_catat_drive(uuid,integer,uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.rpl_catat_drive(uuid,integer,uuid,text,text,text,text) to service_role;
alter table pmb_private.rpl_berkas add column lokasi_sebelum_drive text;
create function public.rpl_antrean_drive() returns table(id uuid,pendaftaran uuid,lama text,lokasi text,nama text)
language sql stable security definer set search_path='' as $$
 select b.id,j.pendaftaran_id,coalesce(b.lokasi_sebelum_drive,b.lokasi),b.lokasi,
 p.nomor||' - '||coalesce(d.nama,b.jenis)||' - v'||b.versi||'.'||substring(coalesce(b.lokasi_sebelum_drive,b.lokasi) from '[^.]+$')
 from pmb_private.rpl_berkas b join pmb_private.rpl_pengajuan j on j.id=b.pengajuan_id
 join public.pendaftaran p on p.id=j.pendaftaran_id left join pmb_private.rpl_jenis_dokumen_asesmen d on d.kode=b.jenis
 where coalesce(b.lokasi_sebelum_drive,b.lokasi) like '%/rpl/%' order by b.id limit 1;
$$;
create function public.rpl_pindah_drive(p_id uuid,p_lama text,p_baru text,p_nama text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if p_baru is null then
 update pmb_private.rpl_berkas set lokasi_sebelum_drive=null where id=p_id and lokasi_sebelum_drive=p_lama and lokasi like 'drive:%';
 else
 update pmb_private.rpl_berkas set lokasi_sebelum_drive=lokasi,lokasi=p_baru,nama_asli=p_nama where id=p_id and lokasi=p_lama and lokasi like '%/rpl/%';
 end if;
 return found;
end $$;
revoke all on function public.rpl_antrean_drive(), public.rpl_pindah_drive(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.rpl_antrean_drive(), public.rpl_pindah_drive(uuid,text,text,text) to service_role;
