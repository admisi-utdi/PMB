import 'server-only';
import nodemailer from 'nodemailer';
import {bingkaiEmailPmb} from './email-layout';

const aman=(v:string)=>v.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
export function smtpResetSiap(){return !!(process.env.PMB_SMTP_HOST&&process.env.PMB_SMTP_PORT&&process.env.PMB_SMTP_USER&&process.env.PMB_SMTP_APP_PASSWORD)}
export async function kirimEmailResetSandi(input:{email:string;nama:string;url:string}){
 const {PMB_SMTP_HOST:host,PMB_SMTP_PORT:port,PMB_SMTP_USER:user,PMB_SMTP_APP_PASSWORD:pass}=process.env;
 if(!smtpResetSiap())throw Error('SMTP belum tersedia');
 const transport=nodemailer.createTransport({host,port:Number(port),secure:Number(port)===465,auth:{user,pass},connectionTimeout:10000,socketTimeout:20000});
 const html=bingkaiEmailPmb(`<p style="margin:0 0 8px;font-size:10px;font-weight:700;letter-spacing:.12em">PEMULIHAN AKUN</p><h1 style="margin:0 0 12px;font-size:20px;line-height:1.3">Atur ulang kata sandi</h1><p style="font-size:13px;line-height:1.6">Halo, ${aman(input.nama)}. Admin PMB UTDI membantu mengirim tautan pemulihan akun sesuai permintaan Anda.</p><p style="margin:18px 0"><a href="${aman(input.url)}" style="display:inline-block;padding:12px 16px;background:#1d4aa7;color:#fff;text-decoration:none;border-radius:6px;font-size:13px;font-weight:700">Buat kata sandi baru</a></p><p style="font-size:12px;line-height:1.6">Tautan hanya dapat digunakan sekali selama masih berlaku. Jangan teruskan kepada orang lain. Jika tidak meminta bantuan reset sandi, abaikan email ini dan hubungi Admisi UTDI.</p>`,new URL(input.url).origin);
 await transport.sendMail({from:'"PMB UTDI" <admisi@utdi.ac.id>',to:input.email,subject:'Atur ulang kata sandi — PMB UTDI',text:`Halo, ${input.nama}. Gunakan tautan ini untuk membuat kata sandi baru: ${input.url}\nTautan bersifat rahasia dan hanya dapat digunakan sekali selama masih berlaku.`,html});
}
