import 'server-only';
import {PDFDocument,StandardFonts,rgb,type PDFFont} from 'pdf-lib';
import QRCode from 'qrcode';
import {logoUtdi1bPngBase64} from '@/lib/logo-utdi-1b';
import {formatTanggalId} from '@/lib/format-tanggal-id';

const rupiah=(n:number)=>'Rp '+new Intl.NumberFormat('id-ID').format(n);
const teks=(value:unknown)=>String(value??'').replace(/[\r\n\t]+/g,' ').normalize('NFKD').replace(/[^\x20-\x7E\xA0-\xFF]/g,'?');

export async function buatSuratPenerimaan(data:{nomor:string;nama:string;prodi:string;jalur:string;diterima:string;tagihan:number;tempo:string|null;urlVerifikasi:string;kip?:boolean}){
 const pdf=await PDFDocument.create();
 const page=pdf.addPage([595.28,841.89]);
 const regular=await pdf.embedFont(StandardFonts.Helvetica);
 const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const navy=rgb(.07,.14,.25),muted=rgb(.34,.41,.49),blue=rgb(.12,.31,.59),lineColor=rgb(.82,.87,.91),pale=rgb(.95,.97,.99);
 const left=54,right=541,width=right-left;
 const draw=(value:unknown,x:number,y:number,size=10,font:PDFFont=regular,color=navy,maxWidth=width)=>{
  let shown=teks(value);
  while(shown&&font.widthOfTextAtSize(shown,size)>maxWidth)shown=shown.slice(0,-1);
  page.drawText(shown,{x,y,size,font,color});
 };

 // Kop resmi dengan logo UTDI 1B dan alamat kampus.
 page.drawRectangle({x:0,y:745,width:595.28,height:96,color:navy});
 const logo=await pdf.embedPng(Buffer.from(logoUtdi1bPngBase64,'base64'));
 page.drawImage(logo,{x:54,y:765,width:56,height:56});
 draw('UNIVERSITAS TEKNOLOGI DIGITAL INDONESIA',124,813,12,bold,rgb(1,1,1),420);
 draw('PENERIMAAN MAHASISWA BARU',124,793,9,bold,rgb(.78,.87,1),420);
 draw('Jl. Raya Janti No. 143, Banguntapan, Bantul, DI Yogyakarta 55198',124,775,8,regular,rgb(1,1,1),420);
 draw('admisi@utdi.ac.id',124,760,8,regular,rgb(1,1,1),420);

 draw('SURAT PEMBERITAHUAN DITERIMA',left,713,17,bold,blue);
 draw('Keputusan penerimaan mahasiswa baru UTDI',left,693,10,regular,muted);
 page.drawLine({start:{x:left,y:680},end:{x:right,y:680},thickness:1,color:lineColor});
 draw('Berdasarkan hasil pemeriksaan Admisi, pendaftar berikut dinyatakan:',left,655,10);

 const baris:[string,string][]=[
  ['Nomor pendaftaran',data.nomor],
  ['Nama lengkap',data.nama],
  ['Program studi',data.prodi],
  ['Jalur masuk',data.jalur],
  ['Tanggal keputusan',formatTanggalId(data.diterima)],
  ['Keputusan','DITERIMA'],
 ];
 let y=628;
 for(const [label,nilai] of baris){
  page.drawRectangle({x:left,y:y-12,width,height:30,color:Math.round((628-y)/30)%2===0?pale:rgb(1,1,1),borderColor:lineColor,borderWidth:.5});
  draw(label,left+12,y,9,regular,muted,148);
  draw(nilai,left+174,y,10,label==='Keputusan'?bold:regular,label==='Keputusan'?blue:navy,296);
  y-=30;
 }

 page.drawRectangle({x:left,y:304,width,height:118,color:pale,borderColor:lineColor,borderWidth:1});
 draw('Langkah berikutnya',left+14,398,11,bold,blue);
 if(data.kip){
  draw('1. Biaya registrasi ditanggung sepenuhnya oleh KIP Kuliah. Anda tidak perlu transfer.',left+14,376,9);
  draw('2. Pantau penerbitan Nomor Induk Mahasiswa (NIM) di akun PMB Anda.',left+14,357,9);
  draw('3. Setelah NIM terbit, lengkapi data registrasi untuk mengaktifkannya.',left+14,338,9);
 }else{
  draw('1. Masuk ke akun PMB untuk membaca tagihan resmi.',left+14,376,9);
  draw('2. Selesaikan pembayaran sesuai petunjuk Keuangan UTDI.',left+14,357,9);
  draw('3. Lengkapi data registrasi setelah NIM diterbitkan.',left+14,338,9);
 }
 draw('Simpan surat ini sebagai bukti keputusan penerimaan.',left+14,319,9,regular,muted);

 page.drawRectangle({x:left,y:244,width,height:46,borderColor:lineColor,borderWidth:1});
 draw(data.kip?'Status registrasi':'Tagihan kuliah pertama',left+12,270,9,regular,muted);
 draw(data.kip?'LUNAS - Voucher KIP Kuliah (100%)':rupiah(data.tagihan),left+174,270,11,bold);
 draw(data.kip?'Kewajiban pembayaran':'Batas pembayaran',left+12,252,9,regular,muted);
 draw(data.kip?'Rp0':data.tempo?formatTanggalId(data.tempo):'Lihat akun PMB',left+174,252,9);

 const qr=await QRCode.toDataURL(data.urlVerifikasi,{errorCorrectionLevel:'M',margin:0,width:256});
 const qrImage=await pdf.embedPng(Buffer.from(qr.split(',')[1],'base64'));
 page.drawImage(qrImage,{x:right-100,y:121,width:100,height:100});
 draw('Verifikasi surat',left,204,10,bold);
 draw('Pindai QR untuk melihat status keputusan',left,186,9,regular,muted,350);
 draw('langsung dari sistem PMB UTDI.',left,171,9,regular,muted,350);
 draw('Dokumen ini diterbitkan otomatis dan dapat diverifikasi secara daring.',left,137,8,regular,muted,370);
 page.drawLine({start:{x:left,y:105},end:{x:right,y:105},thickness:1,color:lineColor});
 draw('Universitas Teknologi Digital Indonesia  ·  admisi@utdi.ac.id',left,84,8,regular,muted);
 return new Uint8Array(await pdf.save());
}
