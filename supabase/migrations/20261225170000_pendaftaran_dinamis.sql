-- Persyaratan per versi PMB, referensi sekolah, dan formulir dengan berkas dinamis.
create extension if not exists pg_trgm with schema extensions;

create table public.sekolah_asal_pmb (
  npsn text primary key check (npsn ~ '^[0-9]{8}$'),
  nama text not null,
  bentuk text not null default '',
  status text not null default '',
  alamat text not null default '',
  kecamatan text not null default '',
  kabupaten text not null default '',
  provinsi text not null default '',
  diperbarui_pada timestamptz not null default now()
);
create index sekolah_asal_pmb_nama_trgm on public.sekolah_asal_pmb using gin (nama extensions.gin_trgm_ops);
alter table public.sekolah_asal_pmb enable row level security;
revoke all on public.sekolah_asal_pmb from public, anon, authenticated;
grant select on public.sekolah_asal_pmb to anon, authenticated;
create policy sekolah_pmb_baca on public.sekolah_asal_pmb for select to anon, authenticated using (true);

create table public.persyaratan_pmb (
  id uuid primary key default gen_random_uuid(),
  konfigurasi_id uuid not null references public.konfigurasi_pmb(id) on delete cascade,
  jenis text not null check (jenis ~ '^[a-z][a-z0-9_]{1,49}$'),
  nama text not null check (length(trim(nama)) between 3 and 120),
  keterangan text not null default '',
  jenjang text check (jenjang in ('S1','S2')),
  jalur text check (jalur in ('non_rpl','rpl')),
  kelompok text,
  dasar_seleksi text,
  kode_prodi text references public.program_studi(kode),
  paket_id uuid references public.paket_biaya_pmb(id) on delete cascade,
  format_berkas text[] not null default array['application/pdf','image/jpeg','image/png']::text[],
  wajib boolean not null default true,
  aktif boolean not null default true,
  urutan integer not null default 100,
  dibuat_pada timestamptz not null default now(),
  check (cardinality(format_berkas) > 0)
);
create index persyaratan_pmb_pilihan on public.persyaratan_pmb(konfigurasi_id,aktif,jenjang,jalur,kelompok);
alter table public.persyaratan_pmb enable row level security;
revoke all on public.persyaratan_pmb from public, anon, authenticated;
grant select on public.persyaratan_pmb to anon, authenticated;
grant insert, update, delete on public.persyaratan_pmb to authenticated;
create policy persyaratan_pmb_baca on public.persyaratan_pmb for select to anon, authenticated
using (public.admin_pmb() or (aktif and exists
  (select 1 from public.konfigurasi_pmb k where k.id=konfigurasi_id and k.status='terbit')));
create policy persyaratan_pmb_admin_insert on public.persyaratan_pmb for insert to authenticated
with check (public.admin_pmb() and exists
  (select 1 from public.konfigurasi_pmb k where k.id=konfigurasi_id and k.status='rancangan'));
create policy persyaratan_pmb_admin_update on public.persyaratan_pmb for update to authenticated
using (public.admin_pmb() and exists
  (select 1 from public.konfigurasi_pmb k where k.id=konfigurasi_id and k.status='rancangan'))
with check (public.admin_pmb() and exists
  (select 1 from public.konfigurasi_pmb k where k.id=konfigurasi_id and k.status='rancangan'));
create policy persyaratan_pmb_admin_delete on public.persyaratan_pmb for delete to authenticated
using (public.admin_pmb() and exists
  (select 1 from public.konfigurasi_pmb k where k.id=konfigurasi_id and k.status='rancangan'));

insert into public.persyaratan_pmb
  (konfigurasi_id,jenis,nama,keterangan,jenjang,jalur,kelompok,dasar_seleksi,format_berkas,wajib,urutan)
select k.id,v.jenis,v.nama,v.keterangan,v.jenjang,v.jalur,v.kelompok,v.dasar,v.format,v.wajib,v.urutan
from public.konfigurasi_pmb k cross join (values
  ('rapor','Rapor semester 4 atau 5','Pindai satu semester yang tersedia.','S1','non_rpl',null,'rapor',array['application/pdf','image/jpeg','image/png'],true,10),
  ('ijazah_skl','Ijazah atau Surat Keterangan Lulus','Unggah SKL bila ijazah belum terbit; ijazah dapat menyusul.','S1','non_rpl',null,null,array['application/pdf'],false,20),
  ('nilai_utbk','Bukti nilai UTBK','Unggah sertifikat atau hasil UTBK.','S1','non_rpl',null,'utbk',array['application/pdf','image/jpeg','image/png'],true,12),
  ('nilai_tka','Bukti nilai TKA','Unggah hasil TKA.','S1','non_rpl',null,'tka',array['application/pdf','image/jpeg','image/png'],true,12),
  ('prestasi','Bukti prestasi','Unggah dokumen prestasi.','S1','non_rpl',null,'prestasi',array['application/pdf','image/jpeg','image/png'],true,12),
  ('surat_kerja','Surat keterangan kerja','Khusus kelas Karyawan.','S1','non_rpl','karyawan',null,array['application/pdf'],true,30),
  ('bukti_desil','Bukti desil 1–4','Khusus pendaftar KIP Kuliah.','S1','non_rpl','kip',null,array['application/pdf','image/jpeg','image/png'],true,30),
  ('ijazah_terakhir','Ijazah terakhir','Dokumen pendidikan terakhir untuk asesmen RPL.','S1','rpl',null,null,array['application/pdf'],true,10),
  ('transkrip_terakhir','Transkrip pendidikan terakhir','Dokumen nilai untuk asesmen RPL.','S1','rpl',null,null,array['application/pdf'],true,20),
  ('bukti_kerja','Dokumen pendukung pengalaman kerja','Portofolio, sertifikat, atau dokumen kerja RPL.','S1','rpl',null,null,array['application/pdf'],true,30),
  ('ijazah_s1','Ijazah S1','Wajib untuk pendaftar S2.','S2',null,null,null,array['application/pdf'],true,10),
  ('transkrip_s1','Transkrip S1','Wajib untuk pendaftar S2.','S2',null,null,null,array['application/pdf'],true,20),
  ('rekomendasi_dosen_1','Rekomendasi dosen S1 pertama','Surat rekomendasi dosen S1.','S2',null,null,null,array['application/pdf'],true,30),
  ('rekomendasi_dosen_2','Rekomendasi dosen S1 kedua','Surat rekomendasi dosen S1 lainnya.','S2',null,null,null,array['application/pdf'],true,40)
) as v(jenis,nama,keterangan,jenjang,jalur,kelompok,dasar,format,wajib,urutan);

create function public.salin_persyaratan_pmb() returns trigger language plpgsql security definer set search_path='' as $$
declare v_sumber uuid;
begin
  if new.status <> 'rancangan' then return new; end if;
  select id into v_sumber from public.konfigurasi_pmb
  where id<>new.id and status='terbit' order by dibuat_pada desc limit 1;
  if v_sumber is not null then
    insert into public.persyaratan_pmb(konfigurasi_id,jenis,nama,keterangan,jenjang,jalur,kelompok,dasar_seleksi,kode_prodi,paket_id,format_berkas,wajib,aktif,urutan)
    select new.id,jenis,nama,keterangan,jenjang,jalur,kelompok,dasar_seleksi,kode_prodi,null,format_berkas,wajib,aktif,urutan
    from public.persyaratan_pmb where konfigurasi_id=v_sumber and paket_id is null;
  end if;
  return new;
end $$;
revoke all on function public.salin_persyaratan_pmb() from public, anon, authenticated;
create trigger salin_persyaratan_pmb after insert on public.konfigurasi_pmb
for each row execute function public.salin_persyaratan_pmb();

create function public.persyaratan_untuk_pilihan(p_konfigurasi uuid,p_prodi text,p_paket uuid,p_seleksi text)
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
order by r.urutan,r.nama;
$$;
revoke all on function public.persyaratan_untuk_pilihan(uuid,text,uuid,text) from public;
grant execute on function public.persyaratan_untuk_pilihan(uuid,text,uuid,text) to anon, authenticated;

alter table public.data_awal_pendaftaran drop constraint data_awal_pendaftaran_check;
alter table public.data_awal_pendaftaran drop constraint data_awal_rpl_sudah_lulus;
alter table public.data_awal_pendaftaran alter column status_kelulusan drop not null;
alter table public.data_awal_pendaftaran add column persyaratan_saat_daftar jsonb not null default '[]'::jsonb;
drop trigger validasi_kelulusan_pendaftaran_awal on public.data_awal_pendaftaran;
drop function public.validasi_kelulusan_pendaftaran_awal();
alter table public.berkas_pendaftaran drop constraint berkas_pendaftaran_jenis_check;
alter table public.berkas_pendaftaran add constraint berkas_pendaftaran_jenis_format check (jenis ~ '^[a-z][a-z0-9_]{1,49}$');

create function public.kirim_pendaftaran_dinamis(p_data jsonb,p_harga jsonb)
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
  for v_rule in select * from public.persyaratan_untuk_pilihan(v_konfigurasi_id,v_kode_prodi,v_paket_id,v_seleksi) loop
    if v_rule.wajib and not exists(select 1 from jsonb_array_elements(v_docs) d where d->>'jenis'=v_rule.jenis) then
      raise exception 'Berkas wajib belum diunggah: %',v_rule.nama; end if;
  end loop;
  if jsonb_array_length(v_docs)>20 or (select count(distinct d->>'jenis') from jsonb_array_elements(v_docs) d)<>jsonb_array_length(v_docs) then
    raise exception 'Daftar berkas tidak valid'; end if;
  for v_doc in select value from jsonb_array_elements(v_docs) loop
    select * into v_rule from public.persyaratan_untuk_pilihan(v_konfigurasi_id,v_kode_prodi,v_paket_id,v_seleksi)
      where jenis=v_doc->>'jenis' limit 1;
    if not found then raise exception 'Jenis berkas tidak tersedia untuk pilihan ini'; end if;
    v_path:=v_doc->>'lokasi'; v_namafile:=trim(coalesce(v_doc->>'nama',''));
    if left(v_path,length(v_user::text)+1)<>v_user::text||'/' or length(v_namafile) not between 3 and 180 then
      raise exception 'Berkas tidak valid'; end if;
    select metadata->>'mimetype' into v_mime from storage.objects
      where bucket_id='berkas-pmb' and name=v_path and owner_id=v_user::text;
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
      from public.persyaratan_untuk_pilihan(v_konfigurasi_id,v_kode_prodi,v_paket_id,v_seleksi) r),'[]'::jsonb));
  for v_doc in select value from jsonb_array_elements(v_docs) loop
    insert into public.berkas_pendaftaran(pendaftaran_id,jenis,lokasi_berkas,nama_asli)
    values(v_id,v_doc->>'jenis',v_doc->>'lokasi',trim(v_doc->>'nama'));
  end loop;
  return v_id;
end $$;
revoke all on function public.kirim_pendaftaran_dinamis(jsonb,jsonb) from public, anon;
grant execute on function public.kirim_pendaftaran_dinamis(jsonb,jsonb) to authenticated;
