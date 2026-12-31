-- Koreksi istilah prioritas: Desil 1–4, bukan Desil 1–5.
update public.persyaratan_pmb
set keterangan=replace(keterangan,'Desil 1–5','Desil 1–4')
where tahap=4 and jenis='kip_pasca_desil'
  and keterangan like '%Desil 1–5%';

create or replace function pmb_private.isi_persyaratan_kip(p_konfigurasi uuid) returns void
language sql set search_path='' as $$
 insert into public.persyaratan_pmb(konfigurasi_id,tahap,jenis,nama,keterangan,kelompok,kategori_kip,prioritas_kip,wajib,urutan)
 select p_konfigurasi,4,'kip_pasca_'||d.jenis,d.nama,d.keterangan,'kip',d.kategori,d.prioritas,d.wajib,d.urutan
 from (values
  ('desil','Bukti desil DTSEN/DTKS','Unggah bukti desil yang menampilkan nama dan tingkat desil. Desil 1–4 menjadi prioritas; tingkat lain tetap diperiksa Admisi.','Bukti sosial',1,false,10),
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

