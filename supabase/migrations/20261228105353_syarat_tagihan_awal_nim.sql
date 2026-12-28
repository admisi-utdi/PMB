CREATE OR REPLACE FUNCTION public.saran_nim_pmb(p_pendaftaran uuid)
 RETURNS text
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare v_prefix text;v_kelas text;v_urut integer;v_hasil text;v_total_awal bigint;
begin
 select right(k.tahun_akademik_mulai::text,2)||s.kode_jenjang_nim||s.kode_prodi_nim||s.kode_fakultas_nim,
  case when b.kelas='karyawan' then '1' else '0' end,p.hasil_pembiayaan,(p.rincian_biaya->>'tagihan_pertama')::bigint
 into v_prefix,v_kelas,v_hasil,v_total_awal
 from public.pendaftaran p join public.konfigurasi_pmb k on k.id=p.konfigurasi_id
 join public.program_studi s on s.kode=p.kode_prodi
 left join public.paket_biaya_pmb b on b.id=p.paket_biaya_id
 where p.id=p_pendaftaran and p.status='diterima' and p.mundur_pada is null;
 if v_prefix is null or length(v_prefix)<>5 then raise exception 'Kode NIM program studi atau tahun akademik belum lengkap'; end if;
 if exists(select 1 from public.penerbitan_nim_pmb where pendaftaran_id=p_pendaftaran) then
  raise exception 'Pendaftaran ini sudah memiliki riwayat NIM'; end if;
 if v_hasil='menunggu' then raise exception 'Keputusan pembiayaan calon masih menunggu'; end if;
 if v_hasil is distinct from 'lolos' and not exists (
  select 1 from public.tagihan where pendaftaran_id=p_pendaftaran and jenis='kuliah_pertama'
   and pembayar='calon' and (nominal>0 or status='lunas' and exists(
    select 1 from public.pendaftaran m where m.id=p_pendaftaran and m.rincian_biaya ? 'individual'))
 ) and not exists (
  select 1 from public.tagihan where pendaftaran_id=p_pendaftaran and jenis='ipi'
   and urutan=1 and pembayar='calon' and nominal>0 and nominal=v_total_awal
 ) then raise exception 'Tagihan kuliah pertama belum tersedia'; end if;
 if exists(select 1 from public.tagihan where pendaftaran_id=p_pendaftaran and (jenis='kuliah_pertama' or (jenis='ipi' and urutan=1) or jenis='pendaftaran')
  and pembayar='calon' and nominal>0 and status<>'lunas') then
  raise exception 'Pembayaran kuliah pertama belum sah'; end if;
 select g into v_urut from generate_series(1,999) g where not exists (
  select 1 from public.penerbitan_nim_pmb n where n.status_nim='berlaku'
   and left(n.nim,5)=v_prefix and right(n.nim,3)=lpad(g::text,3,'0')
 ) order by g limit 1;
 if v_urut is null then raise exception 'Nomor urut NIM untuk prodi ini sudah penuh'; end if;
 return v_prefix||v_kelas||lpad(v_urut::text,3,'0');
end $function$
;
