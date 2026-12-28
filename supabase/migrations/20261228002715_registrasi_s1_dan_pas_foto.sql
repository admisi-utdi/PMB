-- S1 non-RPL, termasuk pilihan KIP. Aturan berkas jalur lain tetap terpisah.
update public.persyaratan_pmb r set kelompok=null, wajib=false,
 keterangan='Foto wajah terbaru dengan latar polos. Boleh diunggah di Tahap 3 sebelum aktivasi NIM.'
from public.konfigurasi_pmb k
where k.id=r.konfigurasi_id and k.status in ('terbit','rancangan')
 and r.jenis='pas_foto' and r.jenjang='S1' and r.jalur='non_rpl' and r.kelompok='kip'
 and r.paket_id is null and r.kode_prodi is null and r.dasar_seleksi is null and r.kelas is null;

insert into public.persyaratan_pmb
 (konfigurasi_id,jenis,nama,keterangan,jenjang,jalur,format_berkas,wajib,aktif,urutan)
select k.id,'pas_foto','Pas foto calon',
 'Foto wajah terbaru dengan latar polos. Boleh diunggah di Tahap 3 sebelum aktivasi NIM.',
 'S1','non_rpl',array['image/jpeg','image/png'],false,true,25
from public.konfigurasi_pmb k where k.status in ('terbit','rancangan')
 and not exists (select 1 from public.persyaratan_pmb r where r.konfigurasi_id=k.id
  and r.jenis='pas_foto' and r.jenjang='S1' and r.jalur='non_rpl' and r.kelompok is null
  and r.paket_id is null and r.kode_prodi is null and r.dasar_seleksi is null and r.kelas is null and r.aktif);

alter table public.registrasi_lanjutan
 add column nama_wali text,
 add column telepon_wali text,
 add column kelengkapan_s1_pada timestamptz;

alter function public.simpan_registrasi_lanjutan(uuid,jsonb) rename to simpan_registrasi_sebelum_berkas_s1;
revoke all on function public.simpan_registrasi_sebelum_berkas_s1(uuid,jsonb) from public,anon,authenticated;

create function public.simpan_registrasi_lanjutan(p_pendaftaran uuid,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
 pemilik uuid:=auth.uid();
 s1_non_rpl boolean;
 aktif_nim boolean;
 ayah_meninggal boolean;
 ibu_meninggal boolean;
 kontak_ayah text;
 kontak_ibu text;
 nama_wali_baru text;
 telepon_wali_baru text;
 sekolah record;
 dokumen jsonb;
 dok jsonb;
 tipe text;
 lokasi text;
 nama text;
 format text[];
 aturan record;
begin
 select coalesce(pr.jenjang='S1' and aw.jalur_masuk='non_rpl',false) as s1_non_rpl,p.asal_sekolah,
  aw.jenis_sekolah,aw.jurusan_sekolah,aw.tahun_lulus,p.mundur_pada
 into sekolah
 from public.pendaftaran p join public.program_studi pr on pr.kode=p.kode_prodi
 left join public.data_awal_pendaftaran aw on aw.pendaftaran_id=p.id
 where p.id=p_pendaftaran and p.pengguna_id=pemilik for update of p;
 if not found or not public.calon_pmb_aktif() then raise exception 'Pendaftaran tidak tersedia untuk akun ini'; end if;
 s1_non_rpl:=sekolah.s1_non_rpl;
 if not s1_non_rpl then
  perform public.simpan_registrasi_sebelum_berkas_s1(p_pendaftaran,p_data);
  return;
 end if;
 if sekolah.mundur_pada is not null or jsonb_typeof(p_data) is distinct from 'object' then
  raise exception 'Data registrasi tidak dapat disimpan';
 end if;

 ayah_meninggal:=coalesce(p_data->>'ayah_meninggal','')='true';
 ibu_meninggal:=coalesce(p_data->>'ibu_meninggal','')='true';
 kontak_ayah:=case when not ayah_meninggal then nullif(trim(p_data->>'telepon_ayah'),'') end;
 kontak_ibu:=case when not ibu_meninggal then nullif(trim(p_data->>'telepon_ibu'),'') end;
 if least(length(trim(coalesce(p_data->>'nama_ayah',''))),length(trim(coalesce(p_data->>'nama_ibu',''))))<2 then
  raise exception 'Isi nama ayah dan ibu';
 end if;
 if coalesce(p_data->>'jumlah_saudara_kandung','') !~ '^([0-9]|[12][0-9]|30)$' then
  raise exception 'Isi jumlah saudara kandung dari 0 sampai 30';
 end if;
 if ayah_meninggal and ibu_meninggal then
  nama_wali_baru:=trim(coalesce(p_data->>'nama_wali',''));
  telepon_wali_baru:=trim(coalesce(p_data->>'telepon_wali',''));
  if length(nama_wali_baru)<2 or telepon_wali_baru !~ '^[+][1-9][0-9]{7,14}$' then
   raise exception 'Isi nama dan nomor telepon/WhatsApp wali dengan format internasional';
  end if;
 elsif kontak_ayah is null and kontak_ibu is null then
  raise exception 'Isi minimal satu nomor telepon/WhatsApp orang tua yang masih hidup';
 end if;

 select exists (select 1 from public.penerbitan_nim_pmb where pendaftaran_id=p_pendaftaran
  and status_nim='berlaku' and diaktivasi_pada is not null) into aktif_nim;
 dokumen:=coalesce(p_data->'berkas_registrasi','[]'::jsonb);
 if jsonb_typeof(dokumen) is distinct from 'array' then raise exception 'Daftar berkas registrasi tidak valid'; end if;
 if jsonb_array_length(dokumen)>3 then raise exception 'Daftar berkas registrasi tidak valid'; end if;
 for dok in select value from jsonb_array_elements(dokumen) loop
  tipe:=dok->>'jenis';
  lokasi:=dok->>'lokasi';
  nama:=left(trim(coalesce(dok->>'nama','')),180);
  if tipe is null or tipe not in ('pas_foto','kartu_keluarga','surat_bebas_narkoba') or lokasi is null or nama='' then
   raise exception 'Berkas registrasi tidak valid';
  end if;
  if exists (select 1 from public.berkas_pendaftaran where pendaftaran_id=p_pendaftaran and jenis=tipe) then
   if exists (select 1 from public.berkas_pendaftaran where pendaftaran_id=p_pendaftaran and jenis=tipe and lokasi_berkas=lokasi) then
    continue;
   end if;
   raise exception 'Berkas sudah tersimpan. Muat ulang halaman terlebih dahulu.';
  end if;
  format:=case when tipe='pas_foto' then array['image/jpeg','image/png'] else array['application/pdf','image/jpeg','image/png'] end;
  if starts_with(lokasi,pemilik::text||'/drive/') then
   update public.unggahan_drive_pmb set pendaftaran_id=p_pendaftaran
   where lokasi_berkas=lokasi and pengguna_id=pemilik and jenis=tipe and mime=any(format)
    and pendaftaran_id is null returning nama_asli into nama;
   if not found then raise exception 'Berkas belum terunggah atau formatnya tidak sesuai'; end if;
  elsif not starts_with(lokasi,pemilik::text||'/'||tipe||'/') or not exists (
   select 1 from storage.objects o where o.bucket_id='berkas-pmb' and o.name=lokasi
    and o.metadata->>'mimetype'=any(format) and (o.metadata->>'size')::numeric between 1 and 6291456
  ) then
   raise exception 'Berkas belum terunggah atau formatnya tidak sesuai';
  end if;
  insert into public.berkas_pendaftaran(pendaftaran_id,jenis,lokasi_berkas,nama_asli)
   values(p_pendaftaran,tipe,lokasi,nama);
 end loop;
 if not aktif_nim then
  for aturan in select * from (values ('pas_foto','Pas foto'),('kartu_keluarga','Kartu Keluarga'),
   ('surat_bebas_narkoba','Surat Keterangan Bebas Narkoba')) as v(jenis,nama)
  loop
   if not exists (select 1 from public.berkas_pendaftaran where pendaftaran_id=p_pendaftaran and jenis=aturan.jenis) then
    raise exception 'Unggah % sebelum menyimpan',aturan.nama;
   end if;
  end loop;
 end if;

 perform public.simpan_registrasi_sebelum_berkas_s1(p_pendaftaran,(p_data-'berkas_registrasi')||jsonb_build_object(
  'jenis_pendidikan',coalesce(nullif(sekolah.jenis_sekolah,''), (select nullif(r.jenis_pendidikan,'') from public.registrasi_lanjutan r where r.pendaftaran_id=p_pendaftaran), 'Belum tercatat'),
  'nama_institusi',sekolah.asal_sekolah,
  'jurusan_atau_prodi',coalesce(nullif(sekolah.jurusan_sekolah,''), (select nullif(r.jurusan_atau_prodi,'') from public.registrasi_lanjutan r where r.pendaftaran_id=p_pendaftaran), 'Belum tercatat'),
  'nomor_ijazah',(select r.nomor_ijazah from public.registrasi_lanjutan r where r.pendaftaran_id=p_pendaftaran),
  'tahun_lulus',coalesce(sekolah.tahun_lulus,(select r.tahun_lulus from public.registrasi_lanjutan r where r.pendaftaran_id=p_pendaftaran))
 ));
 update public.registrasi_lanjutan set nama_wali=nama_wali_baru,telepon_wali=telepon_wali_baru,
  kelengkapan_s1_pada=now() where pendaftaran_id=p_pendaftaran;
end $$;
revoke all on function public.simpan_registrasi_lanjutan(uuid,jsonb) from public,anon;
grant execute on function public.simpan_registrasi_lanjutan(uuid,jsonb) to authenticated;

alter function public.aktivasi_nim_pmb(uuid) rename to aktivasi_nim_sebelum_berkas_s1;
revoke all on function public.aktivasi_nim_sebelum_berkas_s1(uuid) from public,anon,authenticated;

create function public.aktivasi_nim_pmb(p_pendaftaran uuid)
returns void language plpgsql security definer set search_path='' as $$
declare s1_non_rpl boolean;
begin
 select coalesce(pr.jenjang='S1' and aw.jalur_masuk='non_rpl',false) into s1_non_rpl
 from public.pendaftaran p join public.program_studi pr on pr.kode=p.kode_prodi
 left join public.data_awal_pendaftaran aw on aw.pendaftaran_id=p.id
 where p.id=p_pendaftaran and p.pengguna_id=auth.uid() for update of p;
 if not found or not public.calon_pmb_aktif() then raise exception 'Pendaftaran belum dapat diaktivasi'; end if;

 if s1_non_rpl
  and not exists (select 1 from public.penerbitan_nim_pmb where pendaftaran_id=p_pendaftaran
    and status_nim='berlaku' and diaktivasi_pada is not null)
  and (not exists (select 1 from public.registrasi_lanjutan where pendaftaran_id=p_pendaftaran and kelengkapan_s1_pada is not null)
    or (select count(*) from public.berkas_pendaftaran where pendaftaran_id=p_pendaftaran
      and jenis in ('pas_foto','kartu_keluarga','surat_bebas_narkoba'))<>3) then
  raise exception 'Lengkapi dan simpan data beserta berkas Tahap 3 sebelum aktivasi NIM';
 end if;
 perform public.aktivasi_nim_sebelum_berkas_s1(p_pendaftaran);
end $$;
revoke all on function public.aktivasi_nim_pmb(uuid) from public,anon;
grant execute on function public.aktivasi_nim_pmb(uuid) to authenticated;
