import 'server-only';
import nodemailer from 'nodemailer';
import {buatPesanPmb} from './email-layout';
import {smtpResetSiap} from './email-reset-sandi';

export async function kirimUndanganKaprodi(email:string,nama:string,url:string){
 if(!smtpResetSiap())throw Error('SMTP PMB belum tersedia');
 const {PMB_SMTP_HOST:host,PMB_SMTP_PORT:port,PMB_SMTP_USER:user,PMB_SMTP_APP_PASSWORD:pass}=process.env;
 const transport=nodemailer.createTransport({host,port:Number(port),secure:Number(port)===465,
  auth:{user,pass},connectionTimeout:10000,socketTimeout:20000});
 await transport.sendMail({from:'"PMB UTDI" <admisi@utdi.ac.id>',to:{address:email,name:nama},
  ...buatPesanPmb({site:new URL(url).origin,subject:'Undangan Kaprodi RPL — PMB UTDI',
   kategori:'Akses Kaprodi RPL',judul:'Siapkan akun Kaprodi RPL',isi:[
    `Halo, ${nama}. Admin PMB UTDI telah membuat akses Kaprodi RPL untuk Anda.`,
    'Gunakan tautan pribadi ini untuk membuat kata sandi akun. Setelah masuk, aktifkan autentikator di menu Akun.',
    {tautan:url,tombol:'Buat kata sandi akun'},
    {catatan:'Jika Anda tidak mengenali undangan ini, abaikan email dan hubungi Admisi UTDI.'},
   ]})});
}

