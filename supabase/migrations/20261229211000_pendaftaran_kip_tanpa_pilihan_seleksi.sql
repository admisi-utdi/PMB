-- KIP keeps the school report in its checklist regardless of regular selection methods.
insert into public.persyaratan_pmb
 (konfigurasi_id,tahap,jenis,nama,keterangan,jenjang,jalur,kelompok,format_berkas,wajib,urutan)
select k.id,2,'pas_foto','Pas foto calon','Wajib diunggah saat mendaftar KIP Kuliah.',
 'S1','non_rpl','kip',array['image/jpeg','image/png'],true,25
from public.konfigurasi_pmb k where k.status in ('terbit','rancangan')
and not exists(select 1 from public.persyaratan_pmb r where r.konfigurasi_id=k.id
 and r.tahap=2 and r.kelompok='kip' and r.jenis='pas_foto' and r.aktif);

insert into public.persyaratan_pmb
 (konfigurasi_id,tahap,jenis,nama,keterangan,jenjang,jalur,kelompok,kode_prodi,kelas,format_berkas,wajib,urutan)
select r.konfigurasi_id,2,r.jenis,r.nama,r.keterangan,r.jenjang,r.jalur,'kip',r.kode_prodi,r.kelas,r.format_berkas,r.wajib,r.urutan
from public.persyaratan_pmb r join public.konfigurasi_pmb k on k.id=r.konfigurasi_id
where k.status in ('terbit','rancangan') and r.tahap=2 and r.jenis='rapor' and r.aktif
 and r.kelompok is null and r.paket_id is null and r.dasar_seleksi='rapor' and r.jenjang='S1'
 and not exists(select 1 from public.persyaratan_pmb s where s.konfigurasi_id=k.id and s.tahap=2
  and s.kelompok='kip' and s.jenis=r.jenis and s.kode_prodi is not distinct from r.kode_prodi and s.kelas is not distinct from r.kelas and s.aktif);

create or replace function public.persyaratan_untuk_pilihan(p_konfigurasi uuid,p_prodi text,p_paket uuid,p_seleksi text)
returns setof public.persyaratan_pmb language sql stable set search_path='' as $$
with cocok as (
select r, p.kelompok as kelompok_paket from public.persyaratan_pmb r
join public.program_studi ps on ps.kode=p_prodi
left join public.paket_biaya_pmb p on p.id=p_paket and p.konfigurasi_id=p_konfigurasi and p.kode_prodi=p_prodi and p.aktif
where r.konfigurasi_id=p_konfigurasi and r.aktif and r.tahap=2
 and (r.jenjang is null or r.jenjang=ps.jenjang)
 and (r.jalur is null or r.jalur=coalesce(p.jalur,'non_rpl'))
 and (r.kelompok is null or r.kelompok=coalesce(p.kelompok,'reguler'))
 and (r.kelas is null or (ps.jenjang='S1' and r.kelas=coalesce(p.kelas,'reguler')))
 and (r.dasar_seleksi is null or r.dasar_seleksi=p_seleksi)
 and (r.kode_prodi is null or r.kode_prodi=p_prodi)
 and (r.paket_id is null or r.paket_id=p_paket)
 )
select (c.r).* from cocok c
where c.kelompok_paket is distinct from 'kip' or (c.r).kelompok is not null
   or not exists (select 1 from cocok prioritas where (prioritas.r).kelompok='kip'
                  and (prioritas.r).jenis=(c.r).jenis)
order by (c.r).urutan,(c.r).nama;
$$;


create or replace function public.persyaratan_untuk_pilihan_klaim(p_konfigurasi uuid,p_prodi text,p_paket uuid,p_seleksi text,p_klaim_s2 text)
returns setof public.persyaratan_pmb language sql stable set search_path='' as $$
select r.* from public.persyaratan_untuk_pilihan(p_konfigurasi,p_prodi,p_paket,p_seleksi) r
join public.program_studi ps on ps.kode=p_prodi
where r.klaim_s2 is null or (ps.jenjang='S2' and r.klaim_s2=p_klaim_s2)
order by r.urutan,r.nama;
$$;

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
    v_kode_prodi:=v_paket.kode_prodi; v_seleksi:=case when v_paket.kelompok='kip' then 'paket_khusus' when v_jalur='rpl' then 'asesmen_rpl' else nullif(p_data->>'dasar_seleksi','') end;
  else
    v_jalur:='non_rpl'; v_konfigurasi_id:=nullif(p_data->>'konfigurasi_id','')::uuid;
    v_kode_prodi:=p_data->>'kode_prodi'; v_seleksi:=p_data->>'dasar_seleksi';
  end if;
  select * into v_konfigurasi from public.konfigurasi_pmb where id=v_konfigurasi_id and status='terbit';
  select * into v_prodi from public.program_studi where kode=v_kode_prodi;
  if v_konfigurasi.id is null or v_prodi.kode is null then raise exception 'Pilihan PMB tidak valid'; end if;
  if v_paket_id is not null and v_paket.kelompok<>'kip' and v_jalur='non_rpl' and v_prodi.jenjang='S1' and not exists(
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
