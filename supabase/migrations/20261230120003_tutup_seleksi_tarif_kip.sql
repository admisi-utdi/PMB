-- Data tambahan untuk kedua tampilan Admin, tanpa kueri lanjut dari browser.
-- Semua RPC mempertahankan hak akses, paginasi dan pembatasan kepemilikan awal.
do $migrasi$
declare def text;
begin
 def:=pg_get_functiondef('pmb_private.daftar_prodi_kip(integer,text,integer,integer,text)'::regprocedure);
 if strpos(def,'select h.*,coalesce(s.jenis_kip')=0 or strpos(def,'c.status status_pmb')=0
  then raise exception 'Definisi antrean KIP berubah'; end if;
 def:=replace(def,'c.status status_pmb',$baru$c.status status_pmb,p.rincian_biaya->>'verifikasi_tarif_kip' verifikasi_tarif_kip$baru$);
 execute replace(def,'select h.*,coalesce(s.jenis_kip',
  'select h.*,s.alasan_mundur,
    case when h.id is null then pmb_private.riwayat_wawancara_portal(p_tahun,h.nik) end riwayat_wawancara,
    coalesce(s.jenis_kip');

 def:=pg_get_functiondef('pmb_private.rekap_pencalonan_kip_pmb(integer)'::regprocedure);
 if strpos(def,$lama$'desil',k.desil,$lama$)=0 then raise exception 'Definisi rekap KIP berubah'; end if;
 execute replace(def,$lama$'desil',k.desil,$lama$,$baru$'desil',k.desil,
   'status_prodi',case when k.nik is null then 'belum'
     else pmb_private.status_prodi_kip(
       coalesce((select d.kode_prodi_1 from public.data_kip_pendaftaran d where d.pendaftaran_id=c.id),c.kode_prodi),
       c.kode_prodi_2,pmb_private.kode_web_kip(k.prodi_1),pmb_private.kode_web_kip(k.prodi_2),k.tinjau_prodi)
     end,$baru$);

 -- Tidak lolos menutup pencalonan segera, meski hasil_pembiayaan baru
 -- berubah saat verifikasi tarif. Pertahankan riwayat untuk rekap Admin.
 def:=pg_get_functiondef('public.status_seleksi_kip_calon_pmb()'::regprocedure);
 if strpos(def,'where public.calon_pmb_aktif()')=0 then raise exception 'Definisi status calon berubah'; end if;
 execute replace(def,'where public.calon_pmb_aktif()',$baru$where public.calon_pmb_aktif()
  and c.hasil_pembiayaan is distinct from 'tidak_lolos'
  and not exists(select 1 from public.pendaftaran p where p.id=c.id and p.rincian_biaya ? 'verifikasi_tarif_kip')$baru$);

 -- kirim_berkas_pencalonan_kip_pmb juga memeriksa aturan ini setelah
 -- mengunci pendaftaran. Tab lama pun tidak bisa menimpa dokumen.
 foreach def in array array[
  pg_get_functiondef('public.aturan_unggah_kip_pmb(uuid,uuid,text)'::regprocedure),
  pg_get_functiondef('public.periksa_berkas_pencalonan_kip_pmb(uuid,uuid,uuid,text,text)'::regprocedure)
 ] loop
  if strpos(def,$lama$p.hasil_pembiayaan='menunggu'$lama$)=0 then raise exception 'Definisi berkas KIP berubah'; end if;
  execute replace(def,$lama$p.hasil_pembiayaan='menunggu'$lama$,
    $baru$p.hasil_pembiayaan='menunggu' and not (p.rincian_biaya ? 'verifikasi_tarif_kip')$baru$);
 end loop;
end $migrasi$;

-- Tolak keputusan dari tab lama bila pencalonan sudah ditutup.
create function pmb_private.jaga_keputusan_tidak_lolos_kip() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if old.status not in ('dikirim','diperiksa') or old.mundur_pada is not null
  or exists(select 1 from pmb_private.kip_seleksi_pmb s where s.pendaftaran_id=old.id
    and (s.mundur_pada is not null or s.ditetapkan_pada is not null))
  or exists(select 1 from public.penerbitan_nim_pmb n where n.pendaftaran_id=old.id and n.status_nim='berlaku')
 then raise exception 'Seleksi KIP telah ditutup. Muat ulang data calon.'; end if;
 return new;
end $$;
revoke all on function pmb_private.jaga_keputusan_tidak_lolos_kip() from public,anon,authenticated;
create trigger jaga_keputusan_tidak_lolos_kip before update of rincian_biaya on public.pendaftaran
 for each row when (new.rincian_biaya->>'verifikasi_tarif_kip'='menunggu'
   and old.rincian_biaya->>'verifikasi_tarif_kip' is distinct from 'menunggu')
 execute function pmb_private.jaga_keputusan_tidak_lolos_kip();
notify pgrst,'reload schema';
