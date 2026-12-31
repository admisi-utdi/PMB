-- Peringkat TPA KIP berdasarkan nilai aktif, termasuk peserta impor yang belum PMB.
-- Nilai lama yang dibatalkan karena jadwal ulang tidak digunakan.
create function public.peringkat_tpa_kip_pmb(p_tahun integer,p_jenis text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare hasil jsonb;
begin
 if auth.uid() is null or public.admin_pmb() is not true then
  raise exception 'Peringkat TPA hanya untuk Admin' using errcode='42501';
 end if;
 if p_tahun is null or p_tahun not between 2000 and 2099 or
    p_jenis is null or p_jenis not in ('reguler','aspirasi') then
  raise exception 'Tahun atau jenis KIP tidak valid';
 end if;
 with peserta as (
  select c.id,c.nomor,coalesce(c.nama,k.nama,'Tanpa nama') nama,coalesce(c.nik,k.nik) nik,
   coalesce(s.jenis_kip,a.jenis_kip) jenis_kip,
   coalesce(s.nilai_tpa,a.nilai_tpa) nilai_tpa,
   coalesce(s.hasil_wawancara,a.hasil_wawancara,'belum') hasil_wawancara,
   coalesce(ps.nama,k.prodi_1,'Belum ada prodi') prodi,
   n.nim,
   case when c.id is null then 'Belum PMB'
    when c.mundur_pada is not null or s.mundur_pada is not null then 'Mundur'
    when c.hasil_pembiayaan='tidak_lolos' then 'Tidak lolos KIP'
    when n.nim is not null then 'NIM aktif'
    when s.ditetapkan_pada is not null then 'Ditetapkan'
    when s.dicalonkan_pada is not null then 'Dicalonkan'
    else 'Seleksi' end tahap,
   c.id is not null and k.nik is not null as cocok_web_kip
  from (select * from pmb_private.kip_calon_terdaftar where tahun=p_tahun) c
  full join (select * from pmb_private.kip_portal_pmb where tahun=p_tahun) k on k.nik=c.nik
  left join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=c.id
  left join pmb_private.kip_penilaian_portal a on (a.tahun,a.nik)=(k.tahun,k.nik) and c.id is null
  left join public.program_studi ps on ps.kode=coalesce(s.prodi_dicalonkan,c.kode_prodi)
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

revoke all on function public.peringkat_tpa_kip_pmb(integer,text) from public,anon;
grant execute on function public.peringkat_tpa_kip_pmb(integer,text) to authenticated;
notify pgrst,'reload schema';
