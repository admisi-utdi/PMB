-- Berkas yang sedang menunggu koreksi calon tidak dapat langsung disetujui
-- oleh tab Admin yang masih menampilkan revisi lama.
create or replace function public.periksa_berkas_pencalonan_kip_pmb(
 p_id uuid,p_berkas uuid,p_revisi uuid,p_status text,p_catatan text
)
returns void language plpgsql security definer set search_path='' as $$
declare catatan_baru text:=trim(coalesce(p_catatan,''));
begin
 if not public.admin_pmb() then raise exception 'Pemeriksaan hanya untuk Admin aktif'; end if;
 if p_status is null or p_status not in ('sesuai','perbaiki') or length(catatan_baru)>1000
    or (p_status='perbaiki' and length(catatan_baru)<3) then
  raise exception 'Isi catatan perbaikan antara 3 dan 1.000 karakter';
 end if;
 perform 1 from public.pendaftaran p join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=p.id
 where p.id=p_id and p.status in ('dikirim','diperiksa') and p.hasil_pembiayaan='menunggu'
  and not (p.rincian_biaya ? 'verifikasi_tarif_kip')
  and p.mundur_pada is null and s.dicalonkan_pada is not null
  and s.ditetapkan_pada is null and s.mundur_pada is null for update of p;
 if not found then raise exception 'Pemeriksaan berkas KIP telah ditutup'; end if;
 if not exists(select 1 from public.berkas_pencalonan_kip_pmb(p_id) b
   where b.berkas_id=p_berkas and b.revisi=p_revisi) then
  raise exception 'Berkas sudah berubah. Muat ulang sebelum memeriksa';
 end if;
 if not exists(select 1 from public.berkas_pencalonan_kip_pmb(p_id) b
   where b.berkas_id=p_berkas and b.revisi=p_revisi
     and b.status<>'perbaiki' and (p_status<>'sesuai' or b.status='menunggu')) then
  raise exception 'Tunggu calon mengunggah perbaikan dan status kembali Menunggu pemeriksaan';
 end if;
 insert into pmb_private.kip_periksa_berkas_pmb(berkas_id,status,catatan)
 values(p_berkas,p_status,catatan_baru)
 on conflict(berkas_id) do update set status=excluded.status,catatan=excluded.catatan,revisi=gen_random_uuid();
end $$;
