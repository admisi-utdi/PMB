import 'server-only';
import nodemailer from 'nodemailer';
import {buatPesanPmb,situsPmb} from './email-layout';
import {aturanBuktiKip,aturanPdfKip,grupBelumAda,labelSyaratKip,petunjukKip,tautanGrupKip,type PanduanKip} from '../panduan-kip';

type Pesan={id:string;nama:string;nomor:string;email:string;panduan:PanduanKip};

export function buatPesanKip({nama,nomor,panduan}:Pesan){
 const site=situsPmb();
 const grup=tautanGrupKip(panduan.tautan);
 const tahap=panduan.dicalonkan?'Anda sudah dicalonkan. Unggah berkas di menu Pendaftaran.':'Anda dapat mengunggah berkas setelah dicalonkan. Cek daftar terbaru di Beranda.';
 const syarat=panduan.syarat.map(b=>({judul:b.nama+' · '+labelSyaratKip(b),isi:petunjukKip(b)}));
 const format=syarat.length?[aturanPdfKip,panduan.syarat.some(b=>b.prioritas_kip!=null)&&aturanBuktiKip].filter(Boolean).join(' '):'Daftar persyaratan akan tersedia di Beranda.';
 return buatPesanPmb({site,subject:`Pendaftaran KIP ${nomor} sudah tercatat — PMB UTDI`,kategori:'Pendaftaran KIP Kuliah',judul:'Pendaftaran KIP berhasil',isi:[
  `Halo, ${nama}. Pendaftaran KIP Kuliah Anda di UTDI sudah tercatat.`,
  {rincian:[['Nomor pendaftaran',nomor]]},
  'Pantau jadwal TPA dan wawancara di akun PMB. Pastikan Anda juga terdaftar di portal KIP Kuliah Kementerian.',
  grup?{tautan:grup,tombol:'Gabung grup WhatsApp KIP'}:grupBelumAda,
  {judul:'Berkas yang perlu disiapkan'},
  tahap+' '+format,
  {daftar:syarat},
  'Jika Admisi meminta perbaikan, baca catatannya lalu unggah PDF pengganti di menu Pendaftaran.',
  {tautan:site+'/calon',tombol:'Buka Beranda PMB'},
 ]});
}

export async function kirimPesanKip(pesan:Pesan){
 const {PMB_SMTP_HOST:host,PMB_SMTP_PORT:port,PMB_SMTP_USER:user,PMB_SMTP_APP_PASSWORD:pass}=process.env;
 if(!host||!port||!user||!pass||!pesan.email)throw Error('Email KIP belum dapat dikirim.');
 const transport=nodemailer.createTransport({host,port:Number(port),secure:Number(port)===465,auth:{user,pass},
  connectionTimeout:15000,greetingTimeout:15000,socketTimeout:30000});
 await transport.sendMail({from:'"PMB UTDI" <admisi@utdi.ac.id>',to:{address:pesan.email,name:''},
  messageId:`<pendaftaran-kip-${pesan.id}@utdi.ac.id>`,...buatPesanKip(pesan)});
}
