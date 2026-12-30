import 'server-only';
import nodemailer from 'nodemailer';
import {bingkaiEmailPmb} from './email-layout';

const infoKip='Biaya registrasi Anda sudah LUNAS dan ditanggung oleh KIP Kuliah (100%). Kewajiban pembayaran Anda Rp0. Pantau penerbitan Nomor Induk Mahasiswa (NIM) di akun PMB dan lengkapi data registrasi setelah NIM terbit.';

const escape=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));

export async function kirimEmailPenerimaan(input:{email:string;nama:string;nomor:string;prodi:string;url:string;id:string;kip?:boolean}){
 const {PMB_SMTP_HOST:host,PMB_SMTP_PORT:port,PMB_SMTP_USER:user,PMB_SMTP_APP_PASSWORD:pass}=process.env;
 if(!host||!port||!user||!pass)throw Error('SMTP surat penerimaan belum dikonfigurasi.');
 const transport=nodemailer.createTransport({host,port:Number(port),secure:Number(port)===465,auth:{user,pass},connectionTimeout:15000,greetingTimeout:15000,socketTimeout:30000});
 const nama=escape(input.nama),nomor=escape(input.nomor),prodi=escape(input.prodi),link=escape(input.url);
 const site=escape(new URL(input.url).origin);
 const html=bingkaiEmailPmb(`<p style="margin:0 0 8px;color:#315ca8;font-size:10px;font-weight:700;letter-spacing:.12em">HASIL PENDAFTARAN</p><h1 style="margin:0 0 10px;font-size:20px;line-height:1.25;color:#142b49">Selamat, ${nama}!</h1><p style="margin:0 0 16px;font-size:13px;line-height:1.6">Anda dinyatakan <strong>diterima</strong> di Universitas Teknologi Digital Indonesia pada program studi <strong>${prodi}</strong>.</p><p style="margin:0 0 16px;padding:14px;background:#f4f7fc;border:1px solid #cbd9eb;border-radius:8px;font-size:13px;line-height:1.6">Nomor pendaftaran: <strong>${nomor}</strong><br>Surat penerimaan Anda sudah tersedia di akun PMB.</p><p style="margin:0 0 16px;font-size:13px;line-height:1.6">${input.kip?infoKip:'Silakan lanjutkan registrasi dengan memeriksa tagihan resmi dan mengikuti petunjuk pembayaran dari Keuangan UTDI.'}</p><p style="margin:0 0 14px"><a href="${link}" style="display:inline-block;padding:11px 15px;background:#1d4aa7;color:#fff;text-decoration:none;border-radius:6px;font-size:12px;font-weight:700">${input.kip?'Lihat surat penerimaan':'Lihat surat dan tagihan'}</a></p><p style="margin:0;font-size:11px;line-height:1.5">Jika ada pertanyaan, tim Admisi UTDI siap membantu.</p>`,site);
 await transport.sendMail({from:'"PMB UTDI" <admisi@utdi.ac.id>',to:{address:input.email,name:''},messageId:`<pmb-diterima-${input.id}@utdi.ac.id>`,subject:`Pendaftaran ${input.nomor} diterima — PMB UTDI`,text:input.kip?`Selamat, ${input.nama}! Anda diterima di Universitas Teknologi Digital Indonesia (UTDI) pada Program Studi ${input.prodi}.\n\n${infoKip}\n\nUnduh surat penerimaan di ${input.url}`:`Selamat, ${input.nama}. Anda diterima di ${input.prodi}. Surat penerimaan dan tagihan tersedia di ${input.url}`,html});
}
