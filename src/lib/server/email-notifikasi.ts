import 'server-only';
import nodemailer from 'nodemailer';
import {buatPesanPmb,catatanEmail,situsPmb} from './email-layout';

export type PesanNotifikasi={id:string;nama:string;nomor:string;email:string}&(
 |{jenis:'pendaftaran';prodi?:string|null;biayaDaftar:number|null}
 |{jenis:'koreksi_kip'|'koreksi_tahap3';berkas:string;catatan:string;jenisBerkas:string}
 |{jenis:'perbaikan_berkas'|'hasil_asesmen'|'tagihan_registrasi'}
);

export function buatPesanNotifikasi(input:PesanNotifikasi){
 const site=situsPmb();
 const {nama,nomor}=input;
 if(input.jenis==='pendaftaran'){
  const rincian:[string,string][]=[['Nomor pendaftaran',nomor]];
  if(input.prodi)rincian.push(['Program studi',input.prodi]);
  const biaya=input.biayaDaftar;
  if(biaya!=null){
   if(!Number.isSafeInteger(biaya)||biaya<0)throw Error('Biaya pendaftaran belum valid.');
   rincian.push(['Biaya pendaftaran',biaya?'Rp'+biaya.toLocaleString('id-ID'):'Rp0 · Tidak ditagih']);
  }
  return buatPesanPmb({site,subject:`Pendaftaran ${nomor} sudah tercatat — PMB UTDI`,kategori:'Pendaftaran',judul:'Pendaftaran berhasil',isi:[
   `Halo, ${nama}. Kami sudah menerima formulir pendaftaran Anda di Universitas Teknologi Digital Indonesia.`,
   {rincian},
   biaya?'Periksa status tagihan di menu Pembayaran. Jika masih ada tagihan yang belum lunas, ikuti petunjuk pembayaran di akun PMB Anda.':'Pantau hasil pemeriksaan Admisi dan langkah berikutnya di Beranda akun PMB Anda.',
   {tautan:site+(biaya?'/calon/tagihan':'/calon'),tombol:biaya?'Periksa pembayaran':'Buka Beranda PMB'},
  ]});
 }
 if (input.jenis === 'perbaikan_berkas' || input.jenis === 'hasil_asesmen' || input.jenis === 'tagihan_registrasi') {
  const pesan = input.jenis === 'perbaikan_berkas'
   ? 'Admisi meminta perbaikan berkas RPL Anda. Buka pengajuan untuk melihat dokumen dan catatannya.'
   : input.jenis === 'hasil_asesmen'
   ? 'Hasil asesmen RPL telah disampaikan. Buka pengajuan untuk membaca transkrip dan memberi tanggapan pada versi hasil terbaru.'
   : 'Tagihan registrasi telah diterbitkan berdasarkan hasil RPL yang Anda setujui. Periksa rincian dan petunjuk pembayaran di akun PMB.';
  const tujuan = input.jenis === 'tagihan_registrasi' ? '/calon/tagihan' : '/calon/rpl';
  return buatPesanPmb({site,subject:`Pembaruan RPL ${nomor} — PMB UTDI`,kategori:'RPL',judul:'Status RPL diperbarui',isi:[
   `Halo, ${nama}. ${pesan}`, {rincian:[['Nomor pendaftaran',nomor]]},
   {tautan:site+tujuan,tombol:input.jenis === 'tagihan_registrasi' ? 'Periksa tagihan' : 'Buka pengajuan RPL'},
   {catatan:'Gunakan akun PMB Anda untuk melihat rincian. Abaikan pesan ini bila Anda sudah menyelesaikan langkah tersebut.'},
  ]});
 }
 if (input.jenis !== 'koreksi_kip' && input.jenis !== 'koreksi_tahap3') throw Error('Jenis email tidak dikenal.');
 const kip=input.jenis==='koreksi_kip';
 const tujuan=kip?'Pendaftaran':'Registrasi & NIM';
 const jalur=kip?'/calon/pendaftaran':'/calon/registrasi';
 const jenis=input.jenisBerkas?.trim();
 const hash=jenis?'#'+(kip?'':'tahap3-')+encodeURIComponent(jenis):'';
 const rincian:[string,string][]=[['Nomor pendaftaran',nomor],['Berkas yang perlu diperbaiki',input.berkas]];
 rincian.push(['Catatan Admisi',catatanEmail(input.catatan)]);
 return buatPesanPmb({site,subject:`Perbaikan berkas ${kip?'KIP Kuliah':'registrasi'} · ${nomor} — PMB UTDI`,kategori:kip?'KIP Kuliah':'Registrasi & NIM',judul:'Berkas Anda perlu diperbaiki',isi:[
  `Halo, ${nama}. Admisi UTDI meminta Anda memperbaiki berkas berikut.`,
  {rincian},
  `Buka menu ${tujuan}, pilih berkas yang ditandai, lalu unggah ${kip?'PDF':'berkas'} pengganti sesuai catatan Admisi.`,
  {tautan:site+jalur+hash,tombol:'Perbaiki berkas'},
  {catatan:'Kirim berkas hanya melalui akun PMB Anda. Jika sudah mengunggah pengganti, pantau hasil pemeriksaan di akun tersebut.'},
 ]});
}

export async function kirimPesanNotifikasi(input:PesanNotifikasi){
 const {PMB_SMTP_HOST:host,PMB_SMTP_PORT:port,PMB_SMTP_USER:user,PMB_SMTP_APP_PASSWORD:pass}=process.env;
 if(!host||!port||!user||!pass||!input.email)throw Error('Email PMB belum dapat dikirim.');
 const pesan=buatPesanNotifikasi(input);
 const transport=nodemailer.createTransport({host,port:Number(port),secure:Number(port)===465,auth:{user,pass},
  connectionTimeout:8000,greetingTimeout:8000,socketTimeout:12000});
 await transport.sendMail({from:'"PMB UTDI" <admisi@utdi.ac.id>',to:{address:input.email,name:''},
  messageId:`<pmb-${input.jenis}-${input.id}@utdi.ac.id>`,...pesan});
}

export function buatPesanNimAktif(){
 const site=situsPmb();
 return buatPesanPmb({site,subject:'NIM Anda sudah aktif — PMB UTDI',kategori:'Registrasi & NIM',judul:'NIM Anda sudah aktif',isi:[
  'Selamat bergabung di Universitas Teknologi Digital Indonesia! Nomor Induk Mahasiswa (NIM) Anda sudah aktif.',
  'Masuk ke akun PMB UTDI untuk melihat NIM dan mengunduh bukti registrasi. Simpan dokumen tersebut untuk keperluan akademik.',
  {tautan:site+'/calon/nim',tombol:'Lihat NIM dan bukti registrasi'},
  {catatan:'Tetap pantau Beranda untuk mengetahui hasil pemeriksaan berkas registrasi.'},
 ]});
}
