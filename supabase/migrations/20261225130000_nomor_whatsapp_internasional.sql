-- Terima nomor WhatsApp format E.164 dari semua negara; awalan + wajib.
update public.pengguna set whatsapp = '+' || whatsapp
where whatsapp ~ '^628[0-9]{8,11}$';
alter table public.pengguna drop constraint format_whatsapp_pmb;
alter table public.pengguna add constraint format_whatsapp_pmb
  check (whatsapp is null or whatsapp ~ '^\+[1-9][0-9]{7,14}$');

create or replace function public.buat_pengguna_pmb()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_data jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_wa text := nullif(trim(coalesce(v_data->>'whatsapp', '')), '');
  v_jk text := nullif(trim(coalesce(v_data->>'jenis_kelamin', '')), '');
  v_tantangan uuid;
begin
  if v_data->>'sumber_akun' = 'pmb-web' then
    if length(trim(coalesce(v_data->>'full_name', ''))) < 3
       or v_jk is null or v_jk not in ('L', 'P')
       or v_wa is null or v_wa !~ '^\+[1-9][0-9]{7,14}$'
       or coalesce((v_data->>'persetujuan_data')::boolean, false) is not true then
      raise exception 'Data pembuatan akun PMB belum lengkap';
    end if;
    v_tantangan := nullif(v_data->>'tantangan_akun_id', '')::uuid;
    update public.tantangan_akun_pmb set akun_dibuat_pada = now()
    where id = v_tantangan and terpakai_pada is not null
      and terpakai_pada > now() - interval '5 minutes'
      and akun_dibuat_pada is null;
    if not found then raise exception 'Jawaban keamanan pembuatan akun tidak valid'; end if;
  end if;
  insert into public.pengguna
    (id, nama, email_pendaftaran, whatsapp, jenis_kelamin,
     persetujuan_data_pada, dibuat_pada)
  values
    (new.id, coalesce(v_data->>'full_name', ''), lower(new.email), v_wa, v_jk,
     case when v_data->>'sumber_akun' = 'pmb-web' then now() else null end,
     new.created_at);
  return new;
end $$;

create or replace function public.kirim_pendaftaran_awal(p_data jsonb, p_harga jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_email text;
  v_paket public.paket_biaya_pmb%rowtype;
  v_konfigurasi public.konfigurasi_pmb%rowtype;
  v_prodi public.program_studi%rowtype;
  v_nama text := trim(coalesce(p_data->>'nama', ''));
  v_telepon text := trim(coalesce(p_data->>'telepon', ''));
  v_asal text := trim(coalesce(p_data->>'asal_sekolah', ''));
  v_kota text := trim(coalesce(p_data->>'kota_kabupaten_asal', ''));
  v_provinsi text := trim(coalesce(p_data->>'provinsi_asal', ''));
  v_npsn text := nullif(trim(coalesce(p_data->>'npsn', '')), '');
  v_status text := p_data->>'status_kelulusan';
  v_tahun integer;
  v_jalur text;
  v_rapor text := nullif(trim(coalesce(p_data->>'rapor_path', '')), '');
  v_nomor_berkas text := trim(coalesce(p_data->>'rapor_nama', ''));
  v_pendaftaran uuid;
  v_paket_id uuid;
  v_konfigurasi_id uuid;
  v_kode_prodi text;
  v_pilihan jsonb;
begin
  if v_user is null or not public.calon_pmb_aktif() then
    raise exception 'Masuk sebagai calon mahasiswa aktif';
  end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' or p_harga is null then
    raise exception 'Lengkapi data dan perhitungan biaya';
  end if;
  if length(v_nama) < 3 or length(v_asal) < 2 or length(v_kota) < 2 or length(v_provinsi) < 2 then
    raise exception 'Lengkapi nama dan asal sekolah atau perguruan tinggi';
  end if;
  if v_telepon !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'Nomor WhatsApp tidak valid'; end if;
  if coalesce((p_data->>'setuju_dihubungi')::boolean, false) is not true then
    raise exception 'Persetujuan untuk dihubungi harus diberikan';
  end if;
  if v_status not in ('kelas_12', 'sudah_lulus') then raise exception 'Isi status kelulusan'; end if;
  if nullif(p_data->>'tahun_lulus', '') is not null then
    v_tahun := (p_data->>'tahun_lulus')::integer;
  end if;
  if v_status = 'sudah_lulus' and (v_tahun is null or v_tahun < 1970 or v_tahun > extract(year from now() at time zone 'Asia/Jakarta')::integer) then
    raise exception 'Tahun lulus tidak valid';
  end if;
  if v_status = 'kelas_12' then v_tahun := null; end if;
  select email into v_email from auth.users where id = v_user and email_confirmed_at is not null;
  if v_email is null then raise exception 'Konfirmasikan email akun terlebih dahulu'; end if;
  v_paket_id := nullif(p_data->>'paket_biaya_id', '')::uuid;
  if v_paket_id is not null then
    select * into v_paket from public.paket_biaya_pmb where id = v_paket_id and aktif for share;
    if not found then raise exception 'Paket tidak tersedia'; end if;
    v_jalur := v_paket.jalur;
    v_konfigurasi_id := v_paket.konfigurasi_id;
    v_kode_prodi := v_paket.kode_prodi;
  else
    v_jalur := 'non_rpl';
    v_konfigurasi_id := nullif(p_data->>'konfigurasi_id', '')::uuid;
    v_kode_prodi := p_data->>'kode_prodi';
  end if;
  select * into v_konfigurasi from public.konfigurasi_pmb where id = v_konfigurasi_id;
  select * into v_prodi from public.program_studi where kode = v_kode_prodi;
  if v_konfigurasi.id is null or v_prodi.kode is null then raise exception 'Pilihan PMB tidak valid'; end if;
  if v_jalur = 'non_rpl' and v_prodi.jenjang = 'S1' then
    if v_npsn is null or v_npsn !~ '^[0-9]{8}$' then raise exception 'Isi NPSN sekolah (8 angka)'; end if;
    if v_rapor is null then raise exception 'Unggah rapor semester 4 atau 5'; end if;
  elsif v_npsn is not null and v_npsn !~ '^[0-9]{8}$' then
    raise exception 'NPSN harus terdiri dari 8 angka';
  end if;
  if v_rapor is not null and not exists (
    select 1 from storage.objects o where o.bucket_id = 'berkas-pmb'
      and o.name = v_rapor and (storage.foldername(o.name))[1] = v_user::text
      and o.owner_id = v_user::text
  ) then raise exception 'Berkas rapor tidak ditemukan pada akun ini'; end if;
  if v_rapor is not null and (length(v_nomor_berkas) < 3 or length(v_nomor_berkas) > 180) then
    raise exception 'Nama berkas rapor tidak valid';
  end if;
  if length(coalesce(p_data->>'catatan_calon', '')) > 1000 then
    raise exception 'Catatan terlalu panjang';
  end if;
  if v_paket_id is null then
    v_pendaftaran := public.kirim_pendaftaran_dengan_klaim(
      v_konfigurasi_id, v_kode_prodi, p_data->>'dasar_seleksi',
      p_data->>'cara_kuliah', v_nama, v_telepon, v_asal, p_harga,
      coalesce((p_data->>'alumni_utdi')::boolean, false),
      coalesce(p_data->>'identitas_alumni', ''));
  else
    v_pendaftaran := public.kirim_pendaftaran_paket(
      v_paket_id, v_nama, v_telepon, v_asal, p_harga);
  end if;
  v_pilihan := jsonb_build_object(
    'konfigurasi', v_konfigurasi.nama,
    'program_studi', v_prodi.nama,
    'jalur_masuk', v_jalur,
    'gelombang_id', (select gelombang_id from public.pendaftaran where id = v_pendaftaran),
    'paket', case when v_paket_id is null then null else v_paket.nama end,
    'syarat', case when v_paket_id is null then
      (select syarat from public.pengaturan_prodi where konfigurasi_id = v_konfigurasi_id and kode_prodi = v_kode_prodi)
      else v_paket.syarat end,
    'rincian_biaya', (select rincian_biaya from public.pendaftaran where id = v_pendaftaran));
  insert into public.data_awal_pendaftaran(
    pendaftaran_id, email, jalur_masuk, npsn, kota_kabupaten_asal,
    provinsi_asal, status_kelulusan, tahun_lulus, pembiayaan_diminati,
    sumber_informasi, catatan_calon, persetujuan_kontak_pada, pilihan_saat_daftar)
  values (
    v_pendaftaran, lower(v_email), v_jalur, v_npsn, v_kota, v_provinsi,
    v_status, v_tahun, nullif(trim(coalesce(p_data->>'pembiayaan_diminati', '')), ''),
    nullif(trim(coalesce(p_data->>'sumber_informasi', '')), ''),
    trim(coalesce(p_data->>'catatan_calon', '')), now(), v_pilihan);
  if v_rapor is not null then
    insert into public.berkas_pendaftaran(pendaftaran_id, jenis, lokasi_berkas, nama_asli)
    values (v_pendaftaran, 'rapor', v_rapor, v_nomor_berkas);
  end if;
  return v_pendaftaran;
end $$;
revoke all on function public.kirim_pendaftaran_awal(jsonb, jsonb) from public, anon;
grant execute on function public.kirim_pendaftaran_awal(jsonb, jsonb) to authenticated;
