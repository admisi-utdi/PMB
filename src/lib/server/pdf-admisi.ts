import 'server-only';
import {PDFDocument,StandardFonts,rgb,type PDFFont,type PDFPage} from 'pdf-lib';
import QRCode from 'qrcode';
import {logoUtdi1bPngBase64} from '@/lib/logo-utdi-1b';

export type IdentitasSurat={
 nomor:string;nama:string;prodi:string;jalur?:string;urlVerifikasi:string;
 jenjang?:string;fakultas?:string;kelas?:string;cara?:string;gelombang?:string;
 tahun?:number;semester?:string;kip?:boolean;tarifKip?:string;individual?:boolean;
 mitra?:boolean;revisi?:number;
};
export const rp=(n:number)=>'Rp'+new Intl.NumberFormat('id-ID').format(n);
export const warna={
 tinta:rgb(.07,.15,.25),biru:rgb(.08,.29,.51),sekunder:rgb(.27,.36,.45),
 garis:rgb(.80,.85,.89),lembut:rgb(.94,.966,.986),putih:rgb(1,1,1),
 emas:rgb(.99,.72,.18),
};
const {tinta,biru,sekunder,garis,lembut,putih,emas}=warna;
const lebar=595.28,tinggi=841.89,kiri=44,kanan=lebar-kiri,isi=kanan-kiri;
const kode=(v:string)=>v.replace(/\s+/g,' ').trim().normalize('NFC')
 .replace(/[^\x20-\x7e\xa0-\xff’‘“”–—…]/gu,g=>g.normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^\x20-\x7e\xa0-\xff]/gu,'?'));

function bungkus(teks:string,font:PDFFont,ukuran:number,batas:number){
 const hasil:string[]=[];
 let baris='';
 for(const potongan of kode(teks).split(' ')){
  const coba=baris?baris+' '+potongan:potongan;
  if(font.widthOfTextAtSize(coba,ukuran)<=batas){baris=coba;continue}
  if(baris)hasil.push(baris);
  baris='';
  for(const huruf of potongan){
   if(font.widthOfTextAtSize(baris+huruf,ukuran)>batas){hasil.push(baris);baris=''}
   baris+=huruf;
  }
 }
 if(baris)hasil.push(baris);
 return hasil;
}

export function sumberBiaya(d:IdentitasSurat){
 if(d.kip)return 'KIP Kuliah (100%)';
 if(d.tarifKip==='subsidi')return 'Mandiri dengan subsidi UTDI';
 if(d.individual)return 'Tarif khusus';
 if(d.mitra)return 'Pembiayaan mitra';
 return 'Mandiri';
}

// Semua posisi dihitung dari atas kertas A4. Setiap halaman memiliki kop,
// penanda nomor pendaftaran dan QR yang sama, termasuk halaman lampiran biaya.
export async function dokumenAdmisi(d:IdentitasSurat,judul:string,verifikasi:'surat'|'nim'){
 const pdf=await PDFDocument.create();
 pdf.setTitle(judul+' - '+d.nomor);
 pdf.setAuthor('Admisi Universitas Teknologi Digital Indonesia');
 const biasa=await pdf.embedFont(StandardFonts.Helvetica);
 const tebal=await pdf.embedFont(StandardFonts.HelveticaBold);
 const logo=await pdf.embedPng(Buffer.from(logoUtdi1bPngBase64,'base64'));
 const qr=await pdf.embedPng(await QRCode.toBuffer(d.urlVerifikasi,{errorCorrectionLevel:'M',margin:4,scale:6}));
 const tahun=Number(d.tahun);
 const ta=Number.isInteger(tahun)&&tahun>=2000?tahun+'/'+(tahun+1):'';
 const semester=d.semester==='ganjil'?'Ganjil':d.semester==='genap'?'Genap':'';
 let halaman:PDFPage,y=0;
 function kotak(x:number,atas:number,w:number,h:number,color=tinta){
  halaman.drawRectangle({x,y:tinggi-atas-h,width:w,height:h,color});
 }
 function tulisan(s:string,x:number,atas:number,size:number,font=biasa,color=tinta,rataKanan=false){
  const t=kode(s);
  halaman.drawText(t,{x:rataKanan?x-font.widthOfTextAtSize(t,size):x,y:tinggi-atas-size,size,font,color});
 }
 function baru(){
  halaman=pdf.addPage([lebar,tinggi]);
  kotak(0,0,lebar,84);
  kotak(0,84,lebar,3,emas);
  halaman.drawImage(logo,{x:kiri,y:tinggi-68,width:52,height:52});
  tulisan('UNIVERSITAS TEKNOLOGI DIGITAL INDONESIA',110,23,12,tebal,putih);
  tulisan('Penerimaan Mahasiswa Baru',110,44,10,biasa,putih);
  if(ta){
   kotak(kanan-104,22,.6,39,sekunder);
   tulisan('TAHUN AKADEMIK',kanan,22,8,tebal,emas,true);
   tulisan(ta,kanan,37,15,tebal,putih,true);
  }
  y=108;
  if(pdf.getPageCount()>1){
   tulisan(judul+' (lanjutan)',kiri,y,13,tebal,biru);
   tulisan(d.nomor,kanan,y,11,tebal,tinta,true);
   y+=32;
  }
 }
 function ruang(h:number){if(y+h>703)baru()}
 function jarak(h:number){y+=h}
 function paragraf(s:string,size=10.5,font=biasa,color=tinta){
  const baris=bungkus(s,font,size,isi);
  const langkah=size*1.43;
  ruang(Math.min(baris.length*langkah,570));
  for(const b of baris){ruang(langkah);tulisan(b,kiri,y,size,font,color);y+=langkah}
 }
 function bagian(s:string,minimum=25){
  ruang(27+minimum);
  tulisan(s,kiri,y,11.5,tebal,biru);
  y+=20;
 }
 function baris(label:string,nilai:string,menonjol=false){
  const font=menonjol?tebal:biasa,size=menonjol?11:10;
  const ruangNilai=Math.min(isi/2,Math.max(120,tebal.widthOfTextAtSize(kode(nilai),size)+5));
  const awal=bungkus(label,font,size,isi-ruangNilai-32);
  const akhir=bungkus(nilai,tebal,size,ruangNilai);
  const h=Math.max(awal.length,akhir.length)*14+(menonjol?15:9);
  ruang(h);
  if(menonjol)kotak(kiri,y,isi,h,lembut);
  const offset=menonjol?7:4;
  awal.forEach((s,i)=>tulisan(s,kiri+9,y+offset+i*14,size,font,menonjol?biru:tinta));
  akhir.forEach((s,i)=>tulisan(s,kanan-9,y+offset+i*14,size,tebal,menonjol?biru:tinta,true));
  y+=h;
  kotak(kiri,y,isi,.5,garis);
 }
 function identitas(){
  const kelas=d.jenjang==='S2'?'':d.kelas==='karyawan'?'Kelas karyawan (malam)':d.kelas==='reguler'?'Kelas reguler (pagi)':'';
  const cara=d.cara==='tatap_muka'?'Tatap muka':d.cara==='smart_learning'?'Smart Learning':d.cara==='hybrid'?'Hibrida':'';
  const akademik=d.jenjang&&!d.prodi.startsWith(d.jenjang+' ')?d.jenjang+' '+d.prodi:d.prodi;
  const data=[
   ['Nama lengkap',d.nama],['Nomor pendaftaran',d.nomor],
   ['Program studi',akademik],['Fakultas',d.fakultas],
   ['Periode masuk',[semester,ta,d.gelombang].filter(Boolean).join(' · ')],
   ['Jalur dan perkuliahan',[d.jalur,kelas,cara].filter(Boolean).join(' · ')],
   ['Pembiayaan',sumberBiaya(d)],
  ];
  for(const [label,nilai] of data){
   if(!nilai||!label)continue;
   const font=label==='Nama lengkap'?tebal:biasa;
   const baris=bungkus(nilai,font,10.5,isi-147);
   ruang(14*baris.length+7);
   tulisan(label,kiri,y,9.5,biasa,sekunder);
   for(const t of baris){ruang(14);tulisan(t,kiri+147,y,10.5,font);y+=14}
   y+=5;
  }
  jarak(10);
 }
 function nomorNim(nim:string,tanggal:string){
  ruang(77);
  kotak(kiri,y,isi,68,lembut);
  kotak(kiri,y,3,68,biru);
  tulisan('NOMOR INDUK MAHASISWA',kiri+14,y+10,8.5,tebal,biru);
  tulisan(nim,kiri+13,y+22,27,tebal,tinta);
  tulisan('TANGGAL TERBIT',kanan-14,y+14,8.5,tebal,biru,true);
  tulisan(tanggal,kanan-14,y+32,12,tebal,tinta,true);
  y+=85;
 }
 async function selesai(){
  const pages=pdf.getPages();
  pages.forEach((p,i)=>{
   halaman=p;
   kotak(kiri,714,isi,.7,garis);
   halaman.drawImage(qr,{x:kiri-3,y:tinggi-797,width:78,height:78});
   tulisan(verifikasi==='nim'?'Verifikasi NIM':'Verifikasi surat penerimaan',kiri+86,730,10.5,tebal,biru);
   tulisan('Pindai kode QR untuk mencocokkan data dan memeriksa keabsahan dokumen.',kiri+86,749,9,biasa,sekunder);
   tulisan('Diterbitkan secara elektronik oleh Admisi UTDI · admisi@utdi.ac.id',kiri+86,765,9,biasa,sekunder);
   kotak(kiri,800,isi,.7,garis);
   tulisan('Jl. Raya Janti No. 143, Banguntapan, Bantul, DI Yogyakarta 55198',kiri,809,8.5,biasa,sekunder);
   tulisan(d.nomor+'   /   '+(i+1)+' dari '+pages.length,kanan,809,8.5,tebal,sekunder,true);
  });
  return new Uint8Array(await pdf.save());
 }
 baru();
 paragraf(judul,20,tebal,biru);
 return {paragraf,bagian,baris,identitas,nomorNim,jarak,ruang,selesai,biasa,tebal};
}
