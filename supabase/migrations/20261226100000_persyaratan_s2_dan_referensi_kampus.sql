-- Referensi perguruan tinggi untuk pencarian asal S2.
create table public.perguruan_tinggi_pmb (
  kode text primary key,
  nama text not null,
  kabupaten text not null default '',
  provinsi text not null default '',
  diperbarui_pada timestamptz not null default now()
);
create index perguruan_tinggi_pmb_nama_trgm on public.perguruan_tinggi_pmb using gin (nama extensions.gin_trgm_ops);
alter table public.perguruan_tinggi_pmb enable row level security;
revoke all on public.perguruan_tinggi_pmb from public, anon, authenticated;
grant select on public.perguruan_tinggi_pmb to anon, authenticated;
create policy perguruan_tinggi_pmb_baca on public.perguruan_tinggi_pmb for select to anon, authenticated using (true);

-- NULL berarti persyaratan umum; alumni dan alumni_terbaik hanya berlaku pada S2.
alter table public.persyaratan_pmb add column klaim_s2 text;
alter table public.persyaratan_pmb add constraint persyaratan_pmb_klaim_s2_check
  check (klaim_s2 is null or (jenjang='S2' and klaim_s2 in ('alumni','alumni_terbaik')));

create function public.persyaratan_untuk_pilihan_klaim(
  p_konfigurasi uuid,p_prodi text,p_paket uuid,p_seleksi text,p_klaim_s2 text)
returns setof public.persyaratan_pmb language sql stable security invoker set search_path='' as $$
select r.* from public.persyaratan_pmb r
join public.program_studi ps on ps.kode=p_prodi
left join public.paket_biaya_pmb p on p.id=p_paket and p.konfigurasi_id=p_konfigurasi and p.kode_prodi=p_prodi and p.aktif
where r.konfigurasi_id=p_konfigurasi and r.aktif
  and (r.jenjang is null or r.jenjang=ps.jenjang)
  and (r.jalur is null or r.jalur=coalesce(p.jalur,'non_rpl'))
  and (r.kelompok is null or r.kelompok=coalesce(p.kelompok,'reguler'))
  and (r.dasar_seleksi is null or r.dasar_seleksi=p_seleksi)
  and (r.kode_prodi is null or r.kode_prodi=p_prodi)
  and (r.paket_id is null or r.paket_id=p_paket)
  and (r.klaim_s2 is null or (ps.jenjang='S2' and r.klaim_s2=p_klaim_s2))
order by r.urutan,r.nama;
$$;
revoke all on function public.persyaratan_untuk_pilihan_klaim(uuid,text,uuid,text,text) from public;
grant execute on function public.persyaratan_untuk_pilihan_klaim(uuid,text,uuid,text,text) to anon, authenticated;

-- Disalin dari fungsi pendaftaran terbaru, dengan filter klaim S2.
create or replace function public.kirim_pendaftaran_dinamis(p_data jsonb,p_harga jsonb)
returns uuid language plpgsql security definer set search_path='' as $$
declare
  v_user uuid:=auth.uid(); v_email text; v_paket public.paket_biaya_pmb%rowtype;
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
  if v_user is null or not public.calon_pmb_aktif() then raise exception 'Masuk sebagai calon mahasiswa aktif'; end if;
  if p_data is null or jsonb_typeof(p_data)<>'object' or p_harga is null or jsonb_typeof(v_docs)<>'array' then
    raise exception 'Data pendaftaran tidak lengkap'; end if;
  if length(v_nama)<3 or length(v_asal)<2 or length(v_kota)<2 or length(v_provinsi)<2 then
    raise exception 'Lengkapi nama dan asal pendidikan'; end if;
  if v_telepon !~ '^\+[1-9][0-9]{7,14}$' then raise exception 'Nomor WhatsApp internasional tidak valid'; end if;
  if coalesce((p_data->>'setuju_dihubungi')::boolean,false) is not true then
    raise exception 'Persetujuan kontak diperlukan'; end if;
  if v_npsn is not null and v_npsn !~ '^[0-9]{8}$' then raise exception 'NPSN harus 8 angka'; end if;
  select email into v_email from auth.users where id=v_user and email_confirmed_at is not null;
  if v_email is null then raise exception 'Konfirmasikan email akun terlebih dahulu'; end if;
  v_paket_id:=nullif(p_data->>'paket_biaya_id','')::uuid;
  if v_paket_id is not null then
    select * into v_paket from public.paket_biaya_pmb where id=v_paket_id and aktif for share;
    if not found then raise exception 'Paket tidak tersedia'; end if;
    v_jalur:=v_paket.jalur; v_konfigurasi_id:=v_paket.konfigurasi_id;
    v_kode_prodi:=v_paket.kode_prodi; v_seleksi:=case when v_jalur='rpl' then 'asesmen_rpl' else 'paket_khusus' end;
  else
    v_jalur:='non_rpl'; v_konfigurasi_id:=nullif(p_data->>'konfigurasi_id','')::uuid;
    v_kode_prodi:=p_data->>'kode_prodi'; v_seleksi:=p_data->>'dasar_seleksi';
  end if;
  select * into v_konfigurasi from public.konfigurasi_pmb where id=v_konfigurasi_id and status='terbit';
  select * into v_prodi from public.program_studi where kode=v_kode_prodi;
  if v_konfigurasi.id is null or v_prodi.kode is null then raise exception 'Pilihan PMB tidak valid'; end if;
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
          and u.pendaftaran_id is null and u.dibuat_pada>now()-interval '24 hours'
        for update;
    else
      select metadata->>'mimetype' into v_mime from storage.objects
        where bucket_id='berkas-pmb' and name=v_path and owner_id=v_user::text;
    end if;
    if v_mime is null or not (v_mime=any(v_rule.format_berkas)) then
      raise exception 'Berkas % tidak ditemukan atau formatnya salah',v_rule.nama; end if;
  end loop;
  if length(coalesce(p_data->>'catatan_calon',''))>1000 then raise exception 'Catatan terlalu panjang'; end if;
  if v_paket_id is null then
    v_id:=public.kirim_pendaftaran_dengan_klaim(v_konfigurasi_id,v_kode_prodi,v_seleksi,p_data->>'cara_kuliah',
      v_nama,v_telepon,v_asal,p_harga,coalesce((p_data->>'alumni_utdi')::boolean,false),coalesce(p_data->>'identitas_alumni',''));
  else
    v_id:=public.kirim_pendaftaran_paket(v_paket_id,v_nama,v_telepon,v_asal,p_harga);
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
      where lokasi_berkas=v_doc->>'lokasi' and pengguna_id=v_user and pendaftaran_id is null;
  end loop;
  return v_id;
end $$;


create or replace function public.salin_persyaratan_pmb() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_sumber uuid;
begin
  if new.status <> 'rancangan' then return new; end if;
  select id into v_sumber from public.konfigurasi_pmb
  where id<>new.id and status='terbit' order by terbit_pada desc nulls last limit 1;
  if v_sumber is null then return new; end if;

  insert into public.persyaratan_pmb
    (konfigurasi_id,jenis,nama,keterangan,jenjang,jalur,kelompok,dasar_seleksi,
     kode_prodi,paket_id,klaim_s2,format_berkas,wajib,aktif,urutan)
  select new.id,r.jenis,r.nama,r.keterangan,r.jenjang,r.jalur,r.kelompok,
    r.dasar_seleksi,r.kode_prodi,pbaru.id,r.klaim_s2,r.format_berkas,r.wajib,r.aktif,r.urutan
  from public.persyaratan_pmb r
  left join public.paket_biaya_pmb plama on plama.id=r.paket_id
  left join lateral (
    select p.id from public.paket_biaya_pmb p
    left join public.gelombang_pmb gl on gl.id=plama.gelombang_id
    left join public.gelombang_pmb gb on gb.id=p.gelombang_id
    where p.konfigurasi_id=new.id and p.kode_prodi=plama.kode_prodi
      and p.nama=plama.nama and p.kelompok=plama.kelompok
      and p.program is not distinct from plama.program
      and p.hasil=plama.hasil
      and gb.nama is not distinct from gl.nama
    order by p.id limit 1
  ) pbaru on true
  where r.konfigurasi_id=v_sumber
    and (r.paket_id is null or pbaru.id is not null);
  return new;
end $$;


