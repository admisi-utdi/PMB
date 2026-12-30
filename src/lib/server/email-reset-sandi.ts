import 'server-only';
import nodemailer from 'nodemailer';
import {buatPesanPmb} from './email-layout';

type Permintaan={email:string;nama:string;url:string};
export function smtpResetSiap(){return !!(process.env.PMB_SMTP_HOST&&process.env.PMB_SMTP_PORT&&process.env.PMB_SMTP_USER&&process.env.PMB_SMTP_APP_PASSWORD)}

export function buatPesanResetSandi(url:string,nama?:string){
 return buatPesanPmb({site:new URL(url).origin,subject:'Atur ulang kata sandi — PMB UTDI',kategori:'Pemulihan akun',judul:'Atur ulang kata sandi',isi:[
  nama?`Halo, ${nama}. Admisi UTDI mengirimkan tautan pemulihan akun PMB atas permintaan Anda.`:'Kami menerima permintaan untuk mengatur ulang kata sandi akun PMB Anda.',
  'Gunakan tombol berikut untuk membuat kata sandi baru. Tautan ini bersifat pribadi dan hanya bisa digunakan sekali selama masih berlaku.',
  {tautan:url,tombol:'Buat kata sandi baru'},
  {catatan:'Jangan teruskan tautan ini kepada orang lain. Jika Anda tidak meminta penggantian kata sandi, abaikan email ini dan hubungi Admisi UTDI.'},
 ]});
}

export async function kirimEmailResetSandi(input:Permintaan){
 const {PMB_SMTP_HOST:host,PMB_SMTP_PORT:port,PMB_SMTP_USER:user,PMB_SMTP_APP_PASSWORD:pass}=process.env;
 if(!smtpResetSiap())throw Error('SMTP belum tersedia');
 const transport=nodemailer.createTransport({host,port:Number(port),secure:Number(port)===465,auth:{user,pass},connectionTimeout:10000,socketTimeout:20000});
 await transport.sendMail({from:'"PMB UTDI" <admisi@utdi.ac.id>',to:{address:input.email,name:''},...buatPesanResetSandi(input.url,input.nama)});
}
