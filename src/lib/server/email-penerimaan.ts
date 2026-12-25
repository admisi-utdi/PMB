import 'server-only';
import nodemailer from 'nodemailer';

const escape=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));

export async function kirimEmailPenerimaan(input:{email:string;nama:string;nomor:string;prodi:string;url:string}){
 const {PMB_SMTP_HOST:host,PMB_SMTP_PORT:port,PMB_SMTP_USER:user,PMB_SMTP_APP_PASSWORD:pass}=process.env;
 if(!host||!port||!user||!pass)throw Error('SMTP surat penerimaan belum dikonfigurasi.');
 const transport=nodemailer.createTransport({host,port:Number(port),secure:Number(port)===465,auth:{user,pass}});
 const nama=escape(input.nama),nomor=escape(input.nomor),prodi=escape(input.prodi),link=escape(input.url);
 const html=`<!doctype html><html lang="id"><head><meta charset="utf-8"></head><body style="margin:0;background:#f3f6fa;font-family:Arial,sans-serif;color:#172b45"><table role="presentation" style="width:100%;max-width:600px;margin:24px auto;border-spacing:0;background:#fff;border-radius:16px;overflow:hidden"><tr><td style="padding:22px 30px;background:#142c4a;color:#fff;font-weight:700">UTDI PMB · Universitas Teknologi Digital Indonesia</td></tr><tr><td style="padding:28px 30px"><p style="color:#2458bb;font-size:12px;font-weight:700;letter-spacing:.08em">PENERIMAAN MAHASISWA BARU</p><h1 style="font-size:24px;margin:10px 0">Selamat, ${nama}.</h1><p>Pendaftaran <strong>${nomor}</strong> untuk program studi <strong>${prodi}</strong> telah dinyatakan diterima.</p><p>Surat pemberitahuan diterima dan rincian tagihan kuliah pertama tersedia di akun PMB Anda.</p><p><a href="${link}" style="display:inline-block;padding:13px 18px;background:#2458bb;color:#fff;text-decoration:none;border-radius:8px">Lihat status dan unduh surat</a></p><p>Silakan masuk ke akun untuk memeriksa tenggat pembayaran serta melengkapi data registrasi.</p></td></tr><tr><td style="padding:20px 30px;background:#eaf0f7;font-size:12px;color:#52657b">UTDI · Jl. Raya Janti No. 143, Banguntapan, Bantul, DI Yogyakarta 55198<br>admisi@utdi.ac.id</td></tr></table></body></html>`;
 await transport.sendMail({from:'"PMB UTDI" <admisi@utdi.ac.id>',to:input.email,subject:`Pendaftaran ${input.nomor} diterima — PMB UTDI`,text:`Selamat, ${input.nama}. Pendaftaran ${input.nomor} untuk ${input.prodi} telah diterima. Lihat surat dan rincian tagihan pada ${input.url}`,html});
}
