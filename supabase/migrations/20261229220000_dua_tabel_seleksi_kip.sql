-- Kedua halaman dibaca dari satu snapshot, dengan urutan dan paginasi masing-masing.
create function public.daftar_pencocokan_kip_pmb(p_tahun integer,p_cari text default '',
 p_offset_pmb integer default 0,p_offset_impor integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare hasil jsonb;
begin
 if not public.admin_pmb() then raise exception 'Pencocokan KIP hanya untuk Admin aktif'; end if;
 with calon as (
  select c.*,count(*) over w jumlah,count(*) filter(where c.mundur_pada is null) over w aktif
  from pmb_private.kip_calon_terdaftar c where c.tahun=p_tahun
  window w as (partition by c.nik)
 ), portal as (
  select * from pmb_private.kip_portal_pmb where tahun=p_tahun
 ), pasangan as (
  select c.id,c.nomor,coalesce(c.nama,k.nama) nama,coalesce(c.nik,k.nik) nik,
   c.kode_prodi,c.kode_prodi_2,k.nomor_kip,k.desil,k.kartu_kip,k.prodi_1,k.prodi_2,n.nim,
   c.mundur_pada is not null pmb_mundur,
   c.hasil_pembiayaan='menunggu' and c.status in ('dikirim','diperiksa') bisa_dicalonkan,
   case when c.id is null and exists(select 1 from calon d where d.nik=k.nik) then 'periksa'
    when c.id is null then 'belum_pmb' when k.nik is not null then 'cocok'
    when c.aktif>1 and exists(select 1 from portal d where d.nik=c.nik) then 'periksa'
    else 'belum' end status_portal
  from calon c full join portal k on c.nik=k.nik and
   (c.jumlah=1 or (c.aktif=1 and c.mundur_pada is null))
  left join public.penerbitan_nim_pmb n on n.pendaftaran_id=c.id and n.status_nim='berlaku'
  where strpos(lower(concat_ws(' ',c.nomor,c.nama,k.nama,c.nik,k.nik,k.nomor_kip,k.kartu_kip,n.nim)),
    lower(left(trim(coalesce(p_cari,'')),100)))>0
 ), halaman as (
  (select * from pasangan where id is not null order by nomor desc,id limit 21 offset greatest(0,p_offset_pmb))
  union all
  (select * from pasangan where id is null order by nama nulls last,nik limit 21 offset greatest(0,p_offset_impor))
 ), baris as (
  select h.*,coalesce(s.jenis_kip,a.jenis_kip) jenis_kip,coalesce(s.nilai_tpa,a.nilai_tpa) nilai_tpa,
   coalesce(s.jadwal_wawancara,a.jadwal_wawancara) jadwal_wawancara,
   coalesce(s.hasil_wawancara,a.hasil_wawancara,'belum') hasil_wawancara,coalesce(s.catatan,a.catatan) catatan,
   coalesce(s.revisi,a.revisi) revisi,s.prodi_dicalonkan,s.dicalonkan_pada,s.ditetapkan_pada,s.mundur_pada,
   case when s.dicalonkan_pada is not null and s.ditetapkan_pada is null then pmb_private.berkas_kip_siap(h.id) else false end berkas_siap
  from halaman h left join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=h.id
  left join pmb_private.kip_penilaian_portal a on (a.tahun,a.nik)=(p_tahun,h.nik) and h.id is null
 )
 select jsonb_build_object(
  'pmb',coalesce(jsonb_agg(to_jsonb(b) order by nomor desc,id) filter(where id is not null),'[]'::jsonb),
  'impor',coalesce(jsonb_agg(to_jsonb(b) order by nama nulls last,nik) filter(where id is null),'[]'::jsonb))
 into hasil from baris b;
 return hasil;
end $$;
revoke all on function public.daftar_pencocokan_kip_pmb(integer,text,integer,integer) from public,anon;
grant execute on function public.daftar_pencocokan_kip_pmb(integer,text,integer,integer) to authenticated;
notify pgrst,'reload schema';
