import 'server-only';
import {buatPesanPmb,catatanEmail,situsPmb} from './email-layout';

// Hanya templat. Modul RPL belum terhubung ke PMB atau antrean pengiriman.
type PratinjauRpl={nama:string;nomor:string;prodi:string}&(
 |{jenis:'wawancara';jadwal:Date}
 |{jenis:'perbaikan';berkas:string;catatan:string}
 |{jenis:'hasil';diteruskanAdmisi:boolean}
);

export function buatContohEmailRpl(input:PratinjauRpl){
 const site=situsPmb(),kategori='Rekognisi Pembelajaran Lampau';
 const rincian:[string,string][]=[['Nomor pendaftaran',input.nomor],['Program studi',input.prodi]];
 const keAkun={tautan:site+'/calon',tombol:'Buka akun PMB'};
 if(input.jenis==='wawancara'){
  const wib=new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',dateStyle:'full',timeStyle:'short'}).format(input.jadwal);
  rincian.push(['Jadwal wawancara',wib+' WIB']);
  return buatPesanPmb({site,kategori,subject:'Jadwal wawancara RPL — PMB UTDI',judul:'Wawancara RPL telah dijadwalkan',isi:[
   `Halo, ${input.nama}. Silakan ikuti wawancara daring untuk asesmen RPL Anda.`,
   {rincian},'Periksa petunjuk wawancara dan tautan pertemuan di akun PMB Anda.',keAkun,
  ]});
 }
 if(input.jenis==='perbaikan'){
  rincian.push(['Berkas yang perlu diperbaiki',input.berkas],['Catatan Admisi',catatanEmail(input.catatan)]);
  return buatPesanPmb({site,kategori,subject:'Perbaikan berkas RPL — PMB UTDI',judul:'Berkas RPL perlu diperbaiki',isi:[
   `Halo, ${input.nama}. Mohon perbaiki berkas berikut agar Admisi dapat melanjutkan pemeriksaan.`,
   {rincian},'Unggah berkas pengganti melalui akun PMB Anda, lalu kirim untuk diperiksa kembali.',keAkun,
  ]});
 }
 if(!input.diteruskanAdmisi)throw Error('Hasil penyetaraan belum diteruskan oleh Admisi.');
 return buatPesanPmb({site,kategori,subject:'Hasil penyetaraan SKS RPL — PMB UTDI',judul:'Hasil penyetaraan siap ditinjau',isi:[
  `Halo, ${input.nama}. Admisi telah meneruskan hasil asesmen RPL dari program studi Anda.`,
  {rincian},'Tinjau mata kuliah dan SKS yang diakui. Jika hasilnya sesuai, berikan persetujuan di akun PMB. Jika perlu ditinjau kembali, sampaikan alasan dan unggah bukti tambahan.',keAkun,
 ]});
}
