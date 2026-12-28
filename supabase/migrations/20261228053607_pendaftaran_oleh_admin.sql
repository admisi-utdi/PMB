begin;

create schema if not exists pmb_private;
revoke all on schema pmb_private from public, anon, authenticated;

alter table public.sesi_unggah_drive_pmb
 add column pengunggah_admin_id uuid references public.pengguna(id);
alter table public.unggahan_drive_pmb
 add column pengunggah_admin_id uuid references public.pengguna(id);

create function pmb_private.calon_aktif(p_calon uuid)
returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from public.pengguna where id=p_calon and peran='calon' and aktif)
$$;
revoke all on function pmb_private.calon_aktif(uuid) from public, anon, authenticated;

-- Aksi calon dan Admin memakai implementasi yang sama. Identitas calon serta
-- pelaku dicatat eksplisit dan tidak mengubah sesi autentikasi.
CREATE OR REPLACE FUNCTION pmb_private.kirim_pendaftaran(p_calon uuid, p_admin uuid, p_konfigurasi uuid, p_prodi text, p_seleksi text, p_kuliah text, p_nama text, p_telepon text, p_sekolah text, p_harga jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid;q jsonb;g uuid;v_jenjang text;v_seleksi text;
begin
 if not pmb_private.calon_aktif(p_calon) then raise exception 'Masuk sebagai calon mahasiswa'; end if;
 if length(trim(p_nama))<3 or length(trim(p_telepon))<8 or length(trim(p_sekolah))<2 then
  raise exception 'Lengkapi biodata'; end if;
 perform 1 from public.konfigurasi_pmb
  where id=p_konfigurasi and status='terbit'
   and (now() at time zone 'Asia/Jakarta')::date between mulai and selesai for share;
 if not found then raise exception 'Periode pendaftaran tidak aktif'; end if;
 g:=public.gelombang_aktif_pmb(p_konfigurasi);
 if g is null then raise exception 'Belum ada gelombang aktif'; end if;
 select jenjang into v_jenjang from public.program_studi where kode=p_prodi;
 perform 1 from public.pengaturan_prodi
  where konfigurasi_id=p_konfigurasi and kode_prodi=p_prodi and dibuka
   and p_kuliah=any(cara_kuliah)
   and ((v_jenjang='S2' and p_seleksi is null)
    or (v_jenjang<>'S2' and p_seleksi=any(seleksi)));
 if not found then raise exception 'Pilihan tidak tersedia'; end if;
 v_seleksi:=case when v_jenjang='S2' then 'seleksi_s2' else p_seleksi end;
 q:=public.hitung_biaya_pmb(p_konfigurasi,p_prodi);
 if q is distinct from p_harga then raise exception 'Biaya atau gelombang berubah. Muat ulang simulasi'; end if;
 v:=gen_random_uuid();
 insert into public.pendaftaran(id,pengguna_id,konfigurasi_id,kode_prodi,nomor,nama,telepon,asal_sekolah,dasar_seleksi,cara_kuliah,rincian_biaya,gelombang_id)
 values(v,p_calon,p_konfigurasi,p_prodi,'UTDI-'||upper(substr(replace(v::text,'-',''),1,12)),
  trim(p_nama),trim(p_telepon),trim(p_sekolah),v_seleksi,p_kuliah,q,g);
 insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian)
 values(v,'pendaftaran',(q->>'biaya_daftar')::bigint,now()+interval '7 days',
  jsonb_build_array(jsonb_build_object('kode','pendaftaran','nominal',(q->>'biaya_daftar')::bigint)));
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,petugas_id)
 values(v,'dikirim',coalesce(p_admin,p_calon));
 return v;
end $function$;
revoke all on function pmb_private.kirim_pendaftaran(uuid, uuid, uuid, text, text, text, text, text, text, jsonb) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION pmb_private.kirim_pendaftaran_dengan_klaim(p_calon uuid, p_admin uuid, p_konfigurasi uuid, p_prodi text, p_seleksi text, p_kuliah text, p_nama text, p_telepon text, p_sekolah text, p_harga jsonb, p_alumni boolean, p_identitas_alumni text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid;sim jsonb;estimasi jsonb;
begin
 if coalesce(p_alumni,false) and length(trim(coalesce(p_identitas_alumni,''))) between 1 and 2 then
  raise exception 'Identitas alumni minimal 3 karakter jika diisi';
 end if;
 sim:=public.simulasi_potongan_spa(p_konfigurasi,p_prodi,p_seleksi,p_alumni);
 v:=pmb_private.kirim_pendaftaran(p_calon, p_admin, p_konfigurasi,p_prodi,p_seleksi,p_kuliah,p_nama,p_telepon,p_sekolah,p_harga);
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
end $function$;
revoke all on function pmb_private.kirim_pendaftaran_dengan_klaim(uuid, uuid, uuid, text, text, text, text, text, text, jsonb, boolean, text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION pmb_private.kirim_pendaftaran_paket(p_calon uuid, p_admin uuid, p_paket uuid, p_nama text, p_telepon text, p_sekolah text, p_harga jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.paket_biaya_pmb%rowtype;v uuid;q jsonb;k public.konfigurasi_pmb%rowtype;
begin
 if not pmb_private.calon_aktif(p_calon) then raise exception 'Hanya calon aktif'; end if;
 if length(trim(p_nama))<3 or length(trim(p_telepon))<8 or length(trim(p_sekolah))<2 then raise exception 'Lengkapi biodata'; end if;
 select * into s from public.paket_biaya_pmb where id=p_paket and aktif for share;
 if not found then raise exception 'Paket tidak tersedia'; end if;
 select * into k from public.konfigurasi_pmb where id=s.konfigurasi_id and status='terbit' and (now() at time zone 'Asia/Jakarta')::date between mulai and selesai for share;
 if not found then raise exception 'Periode tidak aktif'; end if;
 q:=public.hitung_paket_biaya_pmb(p_paket,null);
 if q is null or q is distinct from p_harga then raise exception 'Biaya atau gelombang berubah. Muat ulang'; end if;
 v:=gen_random_uuid();
 insert into public.pendaftaran(id,pengguna_id,konfigurasi_id,kode_prodi,nomor,nama,telepon,asal_sekolah,dasar_seleksi,cara_kuliah,rincian_biaya,gelombang_id,paket_biaya_id,hasil_pembiayaan)
 values(v,p_calon,s.konfigurasi_id,s.kode_prodi,'UTDI-'||upper(substr(replace(v::text,'-',''),1,12)),trim(p_nama),trim(p_telepon),trim(p_sekolah),case when s.jalur='rpl' then 'asesmen_rpl' else 'paket_khusus' end,s.cara_kuliah,q,(q->>'gelombang_id')::uuid,s.id,case when s.tunggu_hasil then 'menunggu' else s.hasil end);
 if s.biaya_daftar>0 and not s.tunggu_hasil then
  insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian,pembayar) values(v,'pendaftaran',s.biaya_daftar,now()+interval '7 days',jsonb_build_array(jsonb_build_object('kode','pendaftaran','nominal',s.biaya_daftar)),s.pembayar);
 end if;
 if s.ipi_saat_daftar and s.ipi>0 then
  insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian,pembayar) values(v,'ipi',s.ipi,now()+interval '7 days',jsonb_build_array(jsonb_build_object('kode','ipi','nominal',s.ipi)),s.pembayar);
 end if;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,petugas_id) values(v,'dikirim',coalesce(p_admin,p_calon));
 return v;
end $function$;
revoke all on function pmb_private.kirim_pendaftaran_paket(uuid, uuid, uuid, text, text, text, jsonb) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION pmb_private.kirim_pendaftaran_dinamis(p_calon uuid, p_admin uuid, p_data jsonb, p_harga jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_user uuid:=p_calon; v_email text; v_paket public.paket_biaya_pmb%rowtype;
  v_konfigurasi public.konfigurasi_pmb%rowtype; v_prodi public.program_studi%rowtype;
  v_paket_id uuid; v_konfigurasi_id uuid; v_kode_prodi text; v_jalur text; v_seleksi text;
  v_nama text:=trim(coalesce(p_data->>'nama',''));
  v_telepon text:=trim(coalesce(p_data->>'telepon',''));
  v_asal text:=trim(coalesce(p_data->>'asal_sekolah',''));
  v_kota text:=trim(coalesce(p_data->>'kota_kabupaten_asal',''));
  v_provinsi text:=trim(coalesce(p_data->>'provinsi_asal',''));
  v_npsn text:=nullif(trim(coalesce(p_data->>'npsn','')),'');
  v_docs jsonb:=coalesce(p_data->'berkas','[]'::jsonb); v_doc jsonb; v_rule public.persyaratan_pmb%rowtype;
  v_path text; v_namafile text; v_mime text; v_id uuid; v_pilihan jsonb;
begin
  if v_user is null or not pmb_private.calon_aktif(p_calon) then raise exception 'Masuk sebagai calon mahasiswa aktif'; end if;
  if p_data is null or jsonb_typeof(p_data)<>'object' or p_harga is null or jsonb_typeof(v_docs)<>'array' then
    raise exception 'Data pendaftaran tidak lengkap'; end if;
  if length(v_nama)<3 or length(v_asal)<2 or length(v_kota)<2 or length(v_provinsi)<2 then
    raise exception 'Lengkapi nama dan asal pendidikan'; end if;
  if v_telepon !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'Nomor WhatsApp internasional tidak valid'; end if;
  if coalesce((p_data->>'setuju_dihubungi')::boolean,false) is not true then
    raise exception 'Persetujuan kontak diperlukan'; end if;
  if v_npsn is not null and v_npsn !~ '^[0-9]{8}$' then raise exception 'NPSN harus 8 angka'; end if;
  select email into v_email from auth.users where id=v_user
    and (email_confirmed_at is not null or (p_admin is not null and raw_app_meta_data->>'pmb_dibuat_admin'='true'));
  if v_email is null then raise exception 'Konfirmasikan email akun terlebih dahulu'; end if;
  v_paket_id:=nullif(p_data->>'paket_biaya_id','')::uuid;
  if v_paket_id is not null then
    select * into v_paket from public.paket_biaya_pmb where id=v_paket_id and aktif for share;
    if not found then raise exception 'Paket tidak tersedia'; end if;
    v_jalur:=v_paket.jalur; v_konfigurasi_id:=v_paket.konfigurasi_id;
    v_kode_prodi:=v_paket.kode_prodi; v_seleksi:=case when v_jalur='rpl' then 'asesmen_rpl' else nullif(p_data->>'dasar_seleksi','') end;
  else
    v_jalur:='non_rpl'; v_konfigurasi_id:=nullif(p_data->>'konfigurasi_id','')::uuid;
    v_kode_prodi:=p_data->>'kode_prodi'; v_seleksi:=p_data->>'dasar_seleksi';
  end if;
  select * into v_konfigurasi from public.konfigurasi_pmb where id=v_konfigurasi_id and status='terbit';
  select * into v_prodi from public.program_studi where kode=v_kode_prodi;
  if v_konfigurasi.id is null or v_prodi.kode is null then raise exception 'Pilihan PMB tidak valid'; end if;
  if v_paket_id is not null and v_jalur='non_rpl' and v_prodi.jenjang='S1' and not exists(
    select 1 from public.pengaturan_prodi pp where pp.konfigurasi_id=v_konfigurasi_id
      and pp.kode_prodi=v_kode_prodi and v_seleksi=any(pp.seleksi)) then
    raise exception 'Pilih dasar seleksi yang dibuka untuk program studi'; end if;
  if v_paket_id is not null and v_prodi.jenjang='S2' and v_jalur='non_rpl' then v_seleksi:='paket_khusus'; end if;
  if v_jalur='non_rpl' and v_prodi.jenjang='S1' and v_npsn is not null
    and not exists(select 1 from public.sekolah_asal_pmb where npsn=v_npsn and nama=v_asal) then
    raise exception 'NPSN tidak cocok dengan sekolah yang dipilih'; end if;
  for v_rule in select * from public.persyaratan_untuk_pilihan_klaim(v_konfigurasi_id,v_kode_prodi,v_paket_id,v_seleksi,p_data->>'klaim_biaya_s2') loop
    if v_rule.wajib and not exists(select 1 from jsonb_array_elements(v_docs) d where d->>'jenis'=v_rule.jenis) then
      raise exception 'Berkas wajib belum diunggah: %',v_rule.nama; end if;
  end loop;
  if jsonb_array_length(v_docs)>20 or (select count(distinct d->>'jenis') from jsonb_array_elements(v_docs) d)<>jsonb_array_length(v_docs) then
    raise exception 'Daftar berkas tidak valid'; end if;
  for v_doc in select value from jsonb_array_elements(v_docs) loop
    select * into v_rule from public.persyaratan_untuk_pilihan_klaim(v_konfigurasi_id,v_kode_prodi,v_paket_id,v_seleksi,p_data->>'klaim_biaya_s2')
      where jenis=v_doc->>'jenis' limit 1;
    if not found then raise exception 'Jenis berkas tidak tersedia untuk pilihan ini'; end if;
    v_path:=v_doc->>'lokasi'; v_namafile:=trim(coalesce(v_doc->>'nama',''));
    if left(v_path,length(v_user::text)+1)<>v_user::text||'/' or length(v_namafile) not between 3 and 180 then
      raise exception 'Berkas tidak valid'; end if;
    if position('/drive/' in v_path)>0 then
      select u.mime into v_mime from public.unggahan_drive_pmb u
        where u.lokasi_berkas=v_path and u.pengguna_id=v_user and u.jenis=v_rule.jenis
          and u.pengunggah_admin_id is not distinct from p_admin
          and u.pendaftaran_id is null and u.dibuat_pada>now()-interval '24 hours'
        for update;
    elsif p_admin is null then
      select metadata->>'mimetype' into v_mime from storage.objects
        where bucket_id='berkas-pmb' and name=v_path and owner_id=v_user::text;
    end if;
    if v_mime is null or not (v_mime=any(v_rule.format_berkas)) then
      raise exception 'Berkas % tidak ditemukan atau formatnya salah',v_rule.nama; end if;
  end loop;
  if length(coalesce(p_data->>'catatan_calon',''))>1000 then raise exception 'Catatan terlalu panjang'; end if;
  if v_paket_id is null then
    v_id:=pmb_private.kirim_pendaftaran_dengan_klaim(p_calon, p_admin, v_konfigurasi_id,v_kode_prodi,v_seleksi,p_data->>'cara_kuliah',
      v_nama,v_telepon,v_asal,p_harga,coalesce((p_data->>'alumni_utdi')::boolean,false),coalesce(p_data->>'identitas_alumni',''));
  else
    v_id:=pmb_private.kirim_pendaftaran_paket(p_calon, p_admin, v_paket_id,v_nama,v_telepon,v_asal,p_harga);
    if v_jalur='non_rpl' and v_prodi.jenjang='S1' then
      update public.pendaftaran set dasar_seleksi=v_seleksi where id=v_id;
    end if;
  end if;
  v_pilihan:=jsonb_build_object('konfigurasi',v_konfigurasi.nama,'program_studi',v_prodi.nama,
    'jalur_masuk',v_jalur,'dasar_seleksi',v_seleksi,'paket',case when v_paket_id is null then null else v_paket.nama end,
    'gelombang_id',(select gelombang_id from public.pendaftaran where id=v_id),
    'rincian_biaya',(select rincian_biaya from public.pendaftaran where id=v_id));
  insert into public.data_awal_pendaftaran(pendaftaran_id,email,jalur_masuk,npsn,kota_kabupaten_asal,provinsi_asal,
    status_kelulusan,tahun_lulus,pembiayaan_diminati,sumber_informasi,catatan_calon,persetujuan_kontak_pada,
    pilihan_saat_daftar,persyaratan_saat_daftar)
  values(v_id,lower(v_email),v_jalur,v_npsn,v_kota,v_provinsi,null,null,
    nullif(trim(coalesce(p_data->>'pembiayaan_diminati','')),''),nullif(trim(coalesce(p_data->>'sumber_informasi','')),''),
    trim(coalesce(p_data->>'catatan_calon','')),now(),v_pilihan,
    coalesce((select jsonb_agg(jsonb_build_object('jenis',r.jenis,'nama',r.nama,'wajib',r.wajib,'keterangan',r.keterangan) order by r.urutan)
      from public.persyaratan_untuk_pilihan_klaim(v_konfigurasi_id,v_kode_prodi,v_paket_id,v_seleksi,p_data->>'klaim_biaya_s2') r),'[]'::jsonb));
  for v_doc in select value from jsonb_array_elements(v_docs) loop
    insert into public.berkas_pendaftaran(pendaftaran_id,jenis,lokasi_berkas,nama_asli)
    values(v_id,v_doc->>'jenis',v_doc->>'lokasi',trim(v_doc->>'nama'));
    update public.unggahan_drive_pmb set pendaftaran_id=v_id
      where lokasi_berkas=v_doc->>'lokasi' and pengguna_id=v_user
        and pengunggah_admin_id is not distinct from p_admin and pendaftaran_id is null;
  end loop;
  return v_id;
end $function$;
revoke all on function pmb_private.kirim_pendaftaran_dinamis(uuid, uuid, jsonb, jsonb) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION pmb_private.kirim_pendaftaran_tahap2_sebelum_nisn(p_calon uuid, p_admin uuid, p_data jsonb, p_harga jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare v uuid;v_jenis text:=p_data->>'jenis_identitas';v_nomor text:=upper(trim(coalesce(p_data->>'nomor_identitas','')));
 v_tanggal date;v_p public.pendaftaran%rowtype;v_klaim text;v_cara text;v_kutipan jsonb;
 v_jenis_sekolah text:=nullif(trim(coalesce(p_data->>'jenis_sekolah','')),'');
 v_jurusan_sekolah text:=nullif(trim(coalesce(p_data->>'jurusan_sekolah','')),'');
begin
 if not pmb_private.calon_aktif(p_calon) then raise exception 'Masuk sebagai calon mahasiswa aktif'; end if;
 if p_data is null or jsonb_typeof(p_data)<>'object' then raise exception 'Data pribadi belum lengkap'; end if;
 if v_jenis is null or v_jenis not in ('nik','paspor') or
  (v_jenis='nik' and v_nomor !~ '^[0-9]{16}$') or (v_jenis='paspor' and v_nomor !~ '^[A-Z0-9]{5,20}$') then
  raise exception 'NIK harus 16 angka atau nomor paspor 5–20 karakter'; end if;
 v_tanggal:=nullif(p_data->>'tanggal_lahir','')::date;
 if length(trim(coalesce(p_data->>'tempat_lahir',''))) < 2 or v_tanggal is null or
  v_tanggal < date '1900-01-01' or v_tanggal > current_date or
  length(trim(coalesce(p_data->>'agama',''))) < 2 or
  length(trim(coalesce(p_data->>'alamat_tinggal',''))) < 5 or
  length(trim(coalesce(p_data->>'desa_kelurahan_tinggal',''))) < 2 or
  length(trim(coalesce(p_data->>'kecamatan_tinggal',''))) < 2 or
  length(trim(coalesce(p_data->>'kabupaten_tinggal',''))) < 2 or
  length(trim(coalesce(p_data->>'provinsi_tinggal',''))) < 2 then
  raise exception 'Lengkapi tempat dan tanggal lahir, agama, serta alamat tinggal'; end if;
 if (v_jenis_sekolah is null) <> (v_jurusan_sekolah is null) or
  (v_jenis_sekolah is not null and v_jenis_sekolah not in ('SMA','SMK','MA','PKBM/PAKET C')) or
  (v_jurusan_sekolah is not null and length(v_jurusan_sekolah) not between 2 and 120) then
  raise exception 'Jenis sekolah dan jurusan tidak valid'; end if;
 v:=pmb_private.kirim_pendaftaran_dinamis(p_calon, p_admin, p_data,p_harga);
 update public.data_awal_pendaftaran set
  jenis_identitas=v_jenis,nomor_identitas=v_nomor,tempat_lahir=trim(p_data->>'tempat_lahir'),tanggal_lahir=v_tanggal,
  agama=trim(p_data->>'agama'),alamat_tinggal=trim(p_data->>'alamat_tinggal'),
  desa_kelurahan_tinggal=trim(p_data->>'desa_kelurahan_tinggal'),kecamatan_tinggal=trim(p_data->>'kecamatan_tinggal'),
  kabupaten_tinggal=trim(p_data->>'kabupaten_tinggal'),provinsi_tinggal=trim(p_data->>'provinsi_tinggal'),
  jenis_sekolah=v_jenis_sekolah,jurusan_sekolah=v_jurusan_sekolah
 where pendaftaran_id=v;
 select * into v_p from public.pendaftaran where id=v;
 if v_p.paket_biaya_id is null and exists(select 1 from public.program_studi where kode=v_p.kode_prodi and jenjang='S2') then
  v_cara:=p_data->>'cara_bayar_s2';v_klaim:=p_data->>'klaim_biaya_s2';
  if v_cara is null or v_klaim is null or v_cara not in ('bulanan','semesteran','lunas') or v_klaim not in ('umum','alumni','alumni_terbaik') then
   raise exception 'Pilih cara bayar dan kategori biaya S2'; end if;
  v_kutipan:=public.hitung_biaya_s2(v_p.konfigurasi_id,v_p.kode_prodi,v_cara,'umum');
  update public.pendaftaran set cara_bayar_s2=v_cara,klaim_biaya_s2=v_klaim,kategori_biaya_s2='umum',
   verifikasi_biaya_s2=(v_klaim='umum'),alumni_utdi=(v_klaim<>'umum'),rincian_biaya=v_kutipan where id=v;
 end if;
 return v;
end $function$;
revoke all on function pmb_private.kirim_pendaftaran_tahap2_sebelum_nisn(uuid, uuid, jsonb, jsonb) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION pmb_private.kirim_pendaftaran_tahap2(p_calon uuid, p_admin uuid, p_data jsonb, p_harga jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 calon_id uuid;
 nisn_baru text := nullif(trim(p_data->>'nisn'),'');
begin
 if nisn_baru is not null and nisn_baru !~ '^[0-9]{10}$' then
  raise exception 'NISN harus terdiri dari 10 angka';
 end if;
 calon_id := pmb_private.kirim_pendaftaran_tahap2_sebelum_nisn(p_calon, p_admin, p_data,p_harga);
 update public.data_awal_pendaftaran set nisn=nisn_baru where pendaftaran_id=calon_id;
 return calon_id;
end $function$;
revoke all on function pmb_private.kirim_pendaftaran_tahap2(uuid, uuid, jsonb, jsonb) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION pmb_private.kirim_pendaftaran_kip(p_calon uuid, p_admin uuid, p_data jsonb, p_harga jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid;
  v_paket public.paket_biaya_pmb%rowtype;
  v_prodi_2 text:=trim(coalesce(p_data->>'kode_prodi_2',''));
begin
  if not pmb_private.calon_aktif(p_calon) then raise exception 'Masuk sebagai calon mahasiswa aktif'; end if;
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
  perform public.validasi_data_kip_pmb(p_data);
  v_id:=pmb_private.kirim_pendaftaran_tahap2(p_calon, p_admin, p_data,p_harga);
  perform public.catat_data_kip_pmb(v_id,p_data);
  return v_id;
end $function$;
revoke all on function pmb_private.kirim_pendaftaran_kip(uuid, uuid, jsonb, jsonb) from public, anon, authenticated;

create or replace function public.kirim_pendaftaran(p_konfigurasi uuid, p_prodi text, p_seleksi text, p_kuliah text, p_nama text, p_telepon text, p_sekolah text, p_harga jsonb)
returns uuid language sql security definer set search_path='' as $$
 select pmb_private.kirim_pendaftaran(auth.uid(),null,p_konfigurasi, p_prodi, p_seleksi, p_kuliah, p_nama, p_telepon, p_sekolah, p_harga)
$$;

create or replace function public.kirim_pendaftaran_dengan_klaim(p_konfigurasi uuid, p_prodi text, p_seleksi text, p_kuliah text, p_nama text, p_telepon text, p_sekolah text, p_harga jsonb, p_alumni boolean, p_identitas_alumni text)
returns uuid language sql security definer set search_path='' as $$
 select pmb_private.kirim_pendaftaran_dengan_klaim(auth.uid(),null,p_konfigurasi, p_prodi, p_seleksi, p_kuliah, p_nama, p_telepon, p_sekolah, p_harga, p_alumni, p_identitas_alumni)
$$;

create or replace function public.kirim_pendaftaran_paket(p_paket uuid, p_nama text, p_telepon text, p_sekolah text, p_harga jsonb)
returns uuid language sql security definer set search_path='' as $$
 select pmb_private.kirim_pendaftaran_paket(auth.uid(),null,p_paket, p_nama, p_telepon, p_sekolah, p_harga)
$$;

create or replace function public.kirim_pendaftaran_dinamis(p_data jsonb, p_harga jsonb)
returns uuid language sql security definer set search_path='' as $$
 select pmb_private.kirim_pendaftaran_dinamis(auth.uid(),null,p_data, p_harga)
$$;

create or replace function public.kirim_pendaftaran_tahap2_sebelum_nisn(p_data jsonb, p_harga jsonb)
returns uuid language sql security definer set search_path='' as $$
 select pmb_private.kirim_pendaftaran_tahap2_sebelum_nisn(auth.uid(),null,p_data, p_harga)
$$;

create or replace function public.kirim_pendaftaran_tahap2(p_data jsonb, p_harga jsonb)
returns uuid language sql security definer set search_path='' as $$
 select pmb_private.kirim_pendaftaran_tahap2(auth.uid(),null,p_data, p_harga)
$$;

create or replace function public.kirim_pendaftaran_kip(p_data jsonb, p_harga jsonb)
returns uuid language sql security definer set search_path='' as $$
 select pmb_private.kirim_pendaftaran_kip(auth.uid(),null,p_data, p_harga)
$$;

create function public.kirim_pendaftaran_admin_pmb(
 p_admin uuid, p_calon uuid, p_data jsonb, p_harga jsonb
)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_constraint text;
begin
 perform 1 from public.pengguna where id=p_admin and peran='admin' and aktif for share;
 if not found then raise exception 'Hanya Admin aktif yang dapat menambah pendaftar'; end if;
 perform 1 from public.pengguna where id=p_calon and peran='calon' and aktif for share;
 if not found then raise exception 'Akun calon belum siap untuk pendaftaran'; end if;
 if exists(
  select 1 from public.paket_biaya_pmb
  where id=nullif(p_data->>'paket_biaya_id','')::uuid and kelompok='kip'
 ) then
  return pmb_private.kirim_pendaftaran_kip(p_calon,p_admin,p_data,p_harga);
 end if;
 return pmb_private.kirim_pendaftaran_tahap2(p_calon,p_admin,p_data,p_harga);
exception when unique_violation then
 get stacked diagnostics v_constraint=constraint_name;
 if v_constraint in ('pendaftaran_pengguna_id_konfigurasi_id_key','satu_pendaftaran_per_periode') then
  raise exception using errcode='23505', message='Calon sudah memiliki pendaftaran di periode ini';
 end if;
 raise;
end
$$;
revoke all on function public.kirim_pendaftaran_admin_pmb(uuid,uuid,jsonb,jsonb) from public, anon, authenticated;
grant execute on function public.kirim_pendaftaran_admin_pmb(uuid,uuid,jsonb,jsonb) to service_role;

commit;
