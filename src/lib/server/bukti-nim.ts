import 'server-only';
import {formatTanggalId} from '@/lib/format-tanggal-id';
import {dokumenAdmisi,warna,type IdentitasSurat} from './pdf-admisi';

export async function buatBuktiNim(data:IdentitasSurat&{nim:string;tanggal:string}){
 const surat=await dokumenAdmisi(data,'Surat Penerbitan NIM','nim');
 const {paragraf,bagian,jarak}=surat;
 paragraf('Bukti registrasi mahasiswa baru'+(data.kip?' · KIP Kuliah':data.jalur==='RPL'?' · Rekognisi Pembelajaran Lampau':''),10.5,surat.tebal,warna.sekunder);
 jarak(15);
 surat.nomorNim(data.nim,formatTanggalId(data.tanggal));
 paragraf('Universitas Teknologi Digital Indonesia (UTDI) telah menerbitkan Nomor Induk Mahasiswa (NIM) di atas untuk mahasiswa berikut.');
 jarak(12);
 surat.identitas();
 if(data.kip){
  bagian('Penerima KIP Kuliah');
  paragraf('KIP Kuliah menanggung 100% biaya registrasi. Kewajiban pembayaran registrasi Anda Rp0. Simpan surat ini bersama dokumen KIP Kuliah Anda.');
 }else if(data.jalur==='RPL'){
  bagian('Rekognisi Pembelajaran Lampau');
  paragraf('Gunakan NIM ini untuk administrasi akademik. Rincian mata kuliah dan SKS yang diakui tercantum dalam hasil penyetaraan dari program studi.');
 }else{
  bagian(data.tarifKip==='subsidi'?'Registrasi dengan subsidi UTDI':'Registrasi mahasiswa');
  paragraf(data.tarifKip==='subsidi'
   ?'Admisi telah menyetujui tarif subsidi UTDI. Simpan surat ini bersama bukti pembayaran registrasi. Informasi biaya berikutnya mengikuti ketentuan Keuangan UTDI.'
   :'Gunakan NIM ini untuk administrasi akademik. Simpan surat ini sebagai bukti registrasi. Informasi biaya berikutnya mengikuti ketentuan Keuangan UTDI.');
 }
 jarak(14);
 bagian('Penggunaan dan status NIM');
 paragraf('Periksa nama dan program studi di atas. Jika ada perbedaan, hubungi Admisi dengan menyebutkan nomor pendaftaran Anda. Periksa status aktivasi melalui menu Registrasi & NIM di akun PMB.');
 jarak(7);
 paragraf('Jika NIM dilepas atau diganti, bukti lama tidak berlaku.',9.5,surat.tebal,warna.sekunder);
 return surat.selesai();
}
