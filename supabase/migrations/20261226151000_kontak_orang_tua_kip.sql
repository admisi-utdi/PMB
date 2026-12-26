-- Kontak ayah dan ibu dicatat terpisah sejak Tahap 2, tanpa menghapus data KIP lama.
alter table public.data_kip_pendaftaran
  add column nama_ayah text not null default '',
  add column telepon_seluler_ayah text not null default '',
  add column whatsapp_ayah text not null default '',
  add column telepon_seluler_ibu text not null default '',
  add column whatsapp_ibu text not null default '';

create or replace function public.kirim_pendaftaran_kip(p_data jsonb,p_harga jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_id uuid;
  v_paket public.paket_biaya_pmb%rowtype;
  v_prodi_2 text:=trim(coalesce(p_data->>'kode_prodi_2',''));
  v_nisn text:=trim(coalesce(p_data->>'nisn',''));
  v_kk text:=trim(coalesce(p_data->>'nomor_kk',''));
  v_kelamin text:=trim(coalesce(p_data->>'jenis_kelamin',''));
  v_rapor_4 numeric;
  v_rapor_5 numeric;
  v_rapor_6 numeric;
begin
  if not public.calon_pmb_aktif() then raise exception 'Masuk sebagai calon mahasiswa aktif'; end if;
  select * into v_paket from public.paket_biaya_pmb
    where id=nullif(p_data->>'paket_biaya_id','')::uuid
      and konfigurasi_id=nullif(p_data->>'konfigurasi_id','')::uuid
      and kode_prodi=p_data->>'kode_prodi' and kelompok='kip' and hasil='menunggu' and aktif;
  if not found then raise exception 'Paket KIP tidak tersedia untuk Prodi 1'; end if;
  if v_prodi_2='' or v_prodi_2=v_paket.kode_prodi or not exists (
    select 1 from public.paket_biaya_pmb p where p.konfigurasi_id=v_paket.konfigurasi_id
      and p.kode_prodi=v_prodi_2 and p.kelompok='kip' and p.hasil='menunggu' and p.aktif
      and (p.gelombang_id is null or p.gelombang_id=v_paket.gelombang_id)
  ) then raise exception 'Pilih Prodi 2 KIP yang berbeda dan tersedia'; end if;
  if v_nisn !~ '^[0-9]{10}$' or v_kk !~ '^[0-9]{16}$' or
    p_data->>'jenis_identitas'<>'nik' or v_kelamin not in ('L','P') then
    raise exception 'Periksa NISN, nomor KK, NIK, dan jenis kelamin'; end if;
  if length(trim(coalesce(p_data->>'npsn','')))=0 or length(trim(coalesce(p_data->>'nama_ibu_kandung','')))<3 or
    length(trim(coalesce(p_data->>'rt','')))=0 or length(trim(coalesce(p_data->>'rw','')))=0 or
    length(trim(coalesce(p_data->>'dusun','')))=0 or
    length(trim(coalesce(p_data->>'telepon_calon','')))<8 or
    length(trim(coalesce(p_data->>'telepon_orang_tua','')))<8 or
    length(trim(coalesce(p_data->>'whatsapp_orang_tua','')))<8 then
    raise exception 'Lengkapi data alamat, keluarga, dan kontak KIP'; end if;
  if coalesce(p_data->>'nilai_rapor_4','') !~ '^[0-9]{1,3}([.][0-9]{1,2})?$' or
    coalesce(p_data->>'nilai_rapor_5','') !~ '^[0-9]{1,3}([.][0-9]{1,2})?$' or
    (nullif(p_data->>'nilai_rapor_6','') is not null and p_data->>'nilai_rapor_6' !~ '^[0-9]{1,3}([.][0-9]{1,2})?$') then
    raise exception 'Nilai rata-rata rapor harus angka 0 sampai 100'; end if;
  v_rapor_4:=(p_data->>'nilai_rapor_4')::numeric;
  v_rapor_5:=(p_data->>'nilai_rapor_5')::numeric;
  v_rapor_6:=nullif(p_data->>'nilai_rapor_6','')::numeric;
  if v_rapor_4>100 or v_rapor_5>100 or v_rapor_6>100 then raise exception 'Nilai rata-rata rapor maksimal 100'; end if;
  if greatest(length(trim(coalesce(p_data->>'telepon_seluler_ayah',''))),
    length(trim(coalesce(p_data->>'whatsapp_ayah',''))),
    length(trim(coalesce(p_data->>'telepon_seluler_ibu',''))),
    length(trim(coalesce(p_data->>'whatsapp_ibu','')))) < 8 then
    raise exception 'Isi minimal satu kontak aktif ayah atau ibu'; end if;
  v_id:=public.kirim_pendaftaran_tahap2(p_data,p_harga);
  insert into public.data_kip_pendaftaran
    (pendaftaran_id,kode_prodi_2,nisn,jenis_kelamin,telepon_calon,telepon_orang_tua,whatsapp_orang_tua,
     nomor_kk,nama_ibu_kandung,nama_ayah,telepon_seluler_ayah,whatsapp_ayah,telepon_seluler_ibu,whatsapp_ibu,
     rt,rw,dusun,nilai_rapor_4,nilai_rapor_5,nilai_rapor_6,prestasi_khusus)
  values (v_id,v_prodi_2,v_nisn,v_kelamin,trim(p_data->>'telepon_calon'),trim(p_data->>'telepon_orang_tua'),
    trim(p_data->>'whatsapp_orang_tua'),v_kk,trim(p_data->>'nama_ibu_kandung'),
    trim(coalesce(p_data->>'nama_ayah','')),trim(coalesce(p_data->>'telepon_seluler_ayah','')),
    trim(coalesce(p_data->>'whatsapp_ayah','')),trim(coalesce(p_data->>'telepon_seluler_ibu','')),
    trim(coalesce(p_data->>'whatsapp_ibu','')),trim(p_data->>'rt'),
    trim(p_data->>'rw'),trim(p_data->>'dusun'),v_rapor_4,v_rapor_5,v_rapor_6,
    left(trim(coalesce(p_data->>'prestasi_khusus','')),1000));
  return v_id;
end $$;

