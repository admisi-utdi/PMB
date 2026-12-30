import 'server-only';
import {buatPesanPmb} from './email-layout';

export function buatPesanVerifikasi(kode:string,situs:string){
 const site=new URL(situs).origin;
 return buatPesanPmb({site,subject:'Kode verifikasi akun PMB UTDI',kategori:'Verifikasi email',judul:'Konfirmasi akun PMB Anda',isi:[
  'Masukkan kode berikut pada halaman verifikasi akun PMB UTDI.',
  {kode},
  'Kode berlaku selama 10 menit. Jangan bagikan kode ini kepada siapa pun.',
  {tautan:site+'/verifikasi-akun',tombol:'Buka halaman verifikasi'},
  {catatan:'Jika Anda tidak membuat akun PMB UTDI, abaikan email ini.'},
 ]});
}

export function buatEmailVerifikasi(kode:string,situs:string){
 return buatPesanVerifikasi(kode,situs).html;
}
