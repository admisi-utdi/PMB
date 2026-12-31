-- Bukti sosial KIP bersifat alternatif. Rapor PMB semester 4/5 bukan rapor
-- lengkap KIP, sehingga tidak boleh lagi dipakai sebagai padanan otomatis.
create or replace function pmb_private.isi_persyaratan_kip(p_konfigurasi uuid) returns void
language sql set search_path='' as $$
 insert into public.persyaratan_pmb(konfigurasi_id,tahap,jenis,nama,keterangan,kelompok,kategori_kip,prioritas_kip,wajib,urutan)
 select p_konfigurasi,4,'kip_pasca_'||d.jenis,d.nama,d.keterangan,'kip',d.kategori,d.prioritas,d.wajib,d.urutan
 from (values
  ('desil','Bukti desil DTSEN/DTKS','Unggah bukti desil yang menampilkan nama dan tingkat desil. Desil 1–5 menjadi prioritas; tingkat lain tetap diperiksa Admisi.','Bukti sosial',1,false,10),
  ('penghasilan_sktm','Surat Keterangan Penghasilan ≤ UMP + SKTM','Cukup salah satu bukti sosial: bukti desil atau surat penghasilan ≤ UMP beserta SKTM dalam satu PDF.','Bukti sosial',2,false,20),
  ('kartu_peserta','Kartu Peserta KIP Kuliah',null,'Dokumen KIP',null,true,30),
  ('formulir_peserta','Formulir Peserta KIP Kuliah',null,'Dokumen KIP',null,true,40),
  ('ktp','Kartu Tanda Penduduk (KTP)',null,'Identitas',null,true,50),
  ('kk','Kartu Keluarga',null,'Identitas',null,true,60),
  ('rapor','Rapor sekolah lengkap','Gabungkan seluruh halaman rapor mulai dari sampul/cover, identitas, hingga semua semester yang tersedia dalam satu PDF.','Akademik',null,true,70),
  ('ijazah_skl','Ijazah atau Surat Keterangan Lulus',null,'Akademik',null,true,80),
  ('prestasi','Sertifikat Prestasi',null,'Akademik',null,false,90),
  ('rekening_listrik','Bukti Kepemilikan Rekening Listrik',null,'Aset/Utilitas',null,true,100),
  ('pbb','Tagihan PBB Terbaru',null,'Aset/Utilitas',null,true,110)
 ) d(jenis,nama,keterangan,kategori,prioritas,wajib,urutan)
 on conflict(konfigurasi_id,jenis) where tahap=4 do nothing
$$;

update public.persyaratan_pmb
set nama='Bukti desil DTSEN/DTKS',
    keterangan='Unggah bukti desil yang menampilkan nama dan tingkat desil. Desil 1–5 menjadi prioritas; tingkat lain tetap diperiksa Admisi.'
where tahap=4 and jenis='kip_pasca_desil'
  and nama='Terdaftar DTKS Desil 1–4';

update public.persyaratan_pmb
set keterangan='Cukup salah satu bukti sosial: bukti desil atau surat penghasilan ≤ UMP beserta SKTM dalam satu PDF.'
where tahap=4 and jenis='kip_pasca_penghasilan_sktm'
  and (keterangan is null or btrim(keterangan)='');

update public.persyaratan_pmb
set nama='Rapor sekolah lengkap',
    keterangan='Gabungkan seluruh halaman rapor mulai dari sampul/cover, identitas, hingga semua semester yang tersedia dalam satu PDF. Rapor semester 4 atau 5 dari pendaftaran PMB tidak menggantikan berkas ini.'
where tahap=4 and jenis='kip_pasca_rapor'
  and nama='Rapor Sekolah';

create or replace function pmb_private.padanan_berkas_pmb(p_id uuid, p_tahap integer)
returns table(jenis text,berkas_id uuid,mime text)
language sql stable security invoker set search_path='' as $$
 select m.tujuan,b.id,coalesce(u.mime,o.metadata->>'mimetype')
 from (values
  (4,'ijazah_skl','kip_pasca_ijazah_skl'),
  (4,'bukti_desil','kip_pasca_desil'),
  (4,'prestasi','kip_pasca_prestasi'),
  (3,'kip_pasca_kk','kartu_keluarga'),
  (3,'kip_pasca_ktp','ktp')
 ) m(tahap,asal,tujuan)
 join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=p_id
 join pmb_private.aturan_berkas_kip(p_id) a on a.jenis=case when m.tahap=4 then m.tujuan else m.asal end
 join public.berkas_pendaftaran b on b.pendaftaran_id=p_id and b.jenis=m.asal
 left join public.unggahan_drive_pmb u on u.lokasi_berkas=b.lokasi_berkas and u.pendaftaran_id=b.pendaftaran_id and u.jenis=b.jenis
 left join storage.objects o on o.bucket_id='berkas-pmb' and o.name=b.lokasi_berkas
 left join pmb_private.kip_periksa_berkas_pmb v on v.berkas_id=b.id
 where m.tahap=p_tahap and s.mundur_pada is null
  and not exists(select 1 from public.berkas_pendaftaran d where d.pendaftaran_id=p_id and d.jenis=m.tujuan)
  and (
   (m.tahap=4 and coalesce(u.mime,o.metadata->>'mimetype')='application/pdf'
     and 'application/pdf'=any(a.format_berkas) and (s.ditetapkan_pada is null or v.status='sesuai'))
   or (m.tahap=3 and v.status='sesuai' and s.ditetapkan_pada is not null)
  )
$$;

create or replace function pmb_private.berkas_kip_siap(p_id uuid) returns boolean
language sql stable set search_path='' as $$
 select count(*)>0
  and count(*) filter(where wajib and prioritas_kip is null and status<>'sesuai')=0
  and (count(prioritas_kip)=0 or count(prioritas_kip) filter(where status='sesuai')>0)
  and count(*) filter(where berkas_id is not null and status<>'sesuai' and prioritas_kip is null)=0
 from public.berkas_pencalonan_kip_pmb(p_id)
$$;

