import 'server-only';
import nodemailer from 'nodemailer';
import {buatPesanPmb} from './email-layout';

type Penerimaan={email:string;nama:string;nomor:string;prodi:string;url:string;id:string;kip?:boolean};

export function buatPesanPenerimaan({nama,nomor,prodi,url,kip}:Penerimaan){
 const rincian:[string,string][]=[['Nomor pendaftaran',nomor],['Program studi',prodi]];
 if(kip)rincian.push(['Status registrasi','LUNAS · KIP Kuliah (100%)'],['Kewajiban pembayaran','Rp0']);
 return buatPesanPmb({site:new URL(url).origin,subject:`Pendaftaran ${nomor} diterima — PMB UTDI`,kategori:'Hasil penerimaan',judul:`Selamat, ${nama}!`,isi:[
  'Anda diterima sebagai mahasiswa baru di Universitas Teknologi Digital Indonesia (UTDI).',
  {rincian},
  kip?'KIP Kuliah menanggung seluruh biaya registrasi Anda. Unduh surat penerimaan dan pantau penerbitan Nomor Induk Mahasiswa (NIM) di akun PMB. Setelah NIM terbit, lengkapi data registrasi untuk mengaktifkannya.':
   'Unduh surat penerimaan dari akun PMB. Periksa status tagihan di menu Pembayaran dan ikuti petunjuk Keuangan UTDI jika masih ada biaya yang harus dibayar.',
  {tautan:url,tombol:kip?'Lihat surat penerimaan':'Lihat surat dan tagihan'},
 ]});
}

export async function kirimEmailPenerimaan(input:Penerimaan){
 const {PMB_SMTP_HOST:host,PMB_SMTP_PORT:port,PMB_SMTP_USER:user,PMB_SMTP_APP_PASSWORD:pass}=process.env;
 if(!host||!port||!user||!pass)throw Error('SMTP surat penerimaan belum dikonfigurasi.');
 const transport=nodemailer.createTransport({host,port:Number(port),secure:Number(port)===465,auth:{user,pass},connectionTimeout:15000,greetingTimeout:15000,socketTimeout:30000});
 await transport.sendMail({from:'"PMB UTDI" <admisi@utdi.ac.id>',to:{address:input.email,name:''},messageId:`<pmb-diterima-${input.id}@utdi.ac.id>`,...buatPesanPenerimaan(input)});
}
