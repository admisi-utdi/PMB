-- Klaim alumni tetap diperiksa petugas; NIM atau identitas terkait boleh menyusul.
create or replace function public.kirim_pendaftaran_dengan_klaim(
 p_konfigurasi uuid,p_prodi text,p_seleksi text,p_kuliah text,
 p_nama text,p_telepon text,p_sekolah text,p_harga jsonb,
 p_alumni boolean,p_identitas_alumni text
) returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid;sim jsonb;estimasi jsonb;
begin
 if coalesce(p_alumni,false) and length(trim(coalesce(p_identitas_alumni,''))) between 1 and 2 then
  raise exception 'Identitas alumni minimal 3 karakter jika diisi';
 end if;
 sim:=public.simulasi_potongan_spa(p_konfigurasi,p_prodi,p_seleksi,p_alumni);
 v:=public.kirim_pendaftaran(p_konfigurasi,p_prodi,p_seleksi,p_kuliah,p_nama,p_telepon,p_sekolah,p_harga);
 if (sim->>'menunggu_verifikasi')::boolean then
  estimasi:=jsonb_build_object('nama',sim->'harga'->'nama_potongan_khusus',
   'potongan_ipi',sim->'harga'->'potongan_ipi',
   'tagihan_pertama',sim->'harga'->'tagihan_pertama',
   'semester_1',sim->'harga'->'semester_1');
 end if;
 update public.pendaftaran set alumni_utdi=coalesce(p_alumni,false),
  identitas_alumni=case when p_alumni then trim(coalesce(p_identitas_alumni,'')) else '' end,
  rincian_biaya=rincian_biaya||jsonb_build_object('status_potongan','menunggu_verifikasi','estimasi_potongan',estimasi)
 where id=v;
 return v;
end $$;
