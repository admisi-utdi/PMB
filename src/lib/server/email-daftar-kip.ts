import 'server-only';
import nodemailer from 'nodemailer';
import {bingkaiEmailPmb} from './email-layout';
import {aturanBuktiKip,aturanPdfKip,grupBelumAda,labelSyaratKip,petunjukKip,tautanGrupKip,type PanduanKip} from '../panduan-kip';

type Pesan={id:string;nama:string;nomor:string;email:string;panduan:PanduanKip};
const aman=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));

export function buatPesanKip({nama,nomor,panduan}:Pesan){
 const site=new URL(process.env.NEXT_PUBLIC_SITE_URL??'https://pmb-xi.vercel.app').origin;
 const dashboard=site+'/calon';
 const grup=tautanGrupKip(panduan.tautan);
 const salam=`Halo, ${nama}. Pendaftaran KIP Kuliah Anda di UTDI sudah tercatat dengan nomor ${nomor}.`;
 const info='Pantau jadwal TPA dan wawancara di akun PMB. Pastikan Anda juga terdaftar di portal KIP Kuliah Kementerian.';
 const ajakan='Gabung grup WhatsApp KIP';
 const tahap=panduan.dicalonkan?'Anda sudah dicalonkan. Unggah berkas di menu Pendaftaran.':'Anda dapat mengunggah berkas setelah dicalonkan. Cek daftar terbaru di Beranda.';
 const syarat=panduan.syarat.map(b=>({judul:b.nama+' · '+labelSyaratKip(b),isi:petunjukKip(b)}));
 const format=syarat.length?[aturanPdfKip,panduan.syarat.some(b=>b.prioritas_kip!=null)&&aturanBuktiKip].filter(Boolean).join(' '):'Daftar persyaratan akan tersedia di Beranda.';
 const tombol=(url:string,teks:string)=>`<p><a style="display:inline-block;background:#1d4aa7;color:#fff;text-decoration:none;padding:11px 14px;border-radius:6px;font-weight:700" href="${aman(url)}">${teks}</a></p>`;
 const html=bingkaiEmailPmb(`<div style="font-size:14px;line-height:1.5;overflow-wrap:anywhere">
  <h1 style="font-size:20px;margin:0">Pendaftaran KIP sudah tercatat</h1>
  <p>${aman(salam)}</p><p>${info}</p>
  ${grup?tombol(grup,ajakan):'<p>'+grupBelumAda+'</p>'}
  <h2 style="font-size:16px">Berkas yang perlu disiapkan</h2>
  <p>${tahap} ${format}</p>
  <ol style="padding-left:20px">${syarat.map(b=>`<li style="margin-bottom:10px"><strong>${aman(b.judul)}</strong><br>${aman(b.isi)}</li>`).join('')}</ol>
  <p>Jika Admisi meminta perbaikan, baca catatannya lalu unggah PDF pengganti di menu Pendaftaran.</p>
  ${tombol(dashboard,'Buka Beranda PMB')}</div>`,site);
 const text=[salam,info,grup?ajakan+'\n'+grup:grupBelumAda,tahap,format,...syarat.map((b,i)=>`${i+1}. ${b.judul}\n${b.isi}`),
  'Jika Admisi meminta perbaikan, baca catatannya lalu unggah PDF pengganti di menu Pendaftaran.',dashboard].join('\n\n');
 return {subject:`Pendaftaran KIP ${nomor} sudah tercatat — PMB UTDI`,html,text};
}

export async function kirimPesanKip(pesan:Pesan){
 const {PMB_SMTP_HOST:host,PMB_SMTP_PORT:port,PMB_SMTP_USER:user,PMB_SMTP_APP_PASSWORD:pass}=process.env;
 if(!host||!port||!user||!pass||!pesan.email)throw Error('Email KIP belum dapat dikirim.');
 const transport=nodemailer.createTransport({host,port:Number(port),secure:Number(port)===465,auth:{user,pass},
  connectionTimeout:15000,greetingTimeout:15000,socketTimeout:30000});
 await transport.sendMail({from:'"PMB UTDI" <admisi@utdi.ac.id>',to:{address:pesan.email,name:''},
  messageId:`<pendaftaran-kip-${pesan.id}@utdi.ac.id>`,...buatPesanKip(pesan)});
}
