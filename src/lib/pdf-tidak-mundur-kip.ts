import {PDFDocument,StandardFonts,rgb,type PDFPage,type PDFFont} from 'pdf-lib';
import {logoUtdi1bPngBase64} from './logo-utdi-1b';

export type CalonTidakMundurKip={
  id:string;nomor:string;nama:string;jenis_kip:'reguler'|'aspirasi';prodi:string;
  nomor_kip:string|null;tempat_lahir:string|null;tanggal_lahir:string|null;
  nim:string|null;nama_ibu:string|null;dicalonkan_pada?:string;ditetapkan_pada?:string|null;
  nama_penandatangan?:string|null;hubungan_penandatangan?:string|null;alamat_penandatangan?:string|null;
};

const W=595.28,H=841.89,M=48,R=W-M;
const hitam=rgb(.10,.14,.20),biru=rgb(.10,.23,.39),emas=rgb(.85,.59,.22);
const bersih=(s:string)=>s.normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
  .replace(/[\u2010-\u2015]/g,'-').replace(/[^\x20-\x7e\xa0-\xff]/g,'?');
const tanggal=(iso:string|null)=>iso&&/^\d{4}-\d{2}-\d{2}/.test(iso)
  ?`${iso.slice(8,10)}-${iso.slice(5,7)}-${iso.slice(0,4)}`:'';

function pecah(teks:string,font:PDFFont,ukuran:number,lebar:number){
  const hasil:string[]=[];let baris='';
  for(const kata of bersih(teks).split(/\s+/)){
    const coba=baris?baris+' '+kata:kata;
    if(font.widthOfTextAtSize(coba,ukuran)<=lebar){baris=coba;continue;}
    if(baris)hasil.push(baris);
    baris=kata;
  }
  if(baris)hasil.push(baris);
  return hasil;
}

export async function pdfTidakMundurKip(calon:CalonTidakMundurKip[],tahun:number){
  const pdf=await PDFDocument.create();
  pdf.setTitle(`Surat Pernyataan Tidak Mundur KIP Kuliah ${tahun}/${tahun+1}`);
  pdf.setAuthor('Universitas Teknologi Digital Indonesia');
  const biasa=await pdf.embedFont(StandardFonts.TimesRoman);
  const tebal=await pdf.embedFont(StandardFonts.TimesRomanBold);
  const logo=await pdf.embedPng(Uint8Array.from(atob(logoUtdi1bPngBase64),c=>c.charCodeAt(0)));
  let halaman!:PDFPage;
  function teks(s:string,x:number,atas:number,size=11,font=biasa){
    halaman.drawText(bersih(s),{x,y:H-atas-size,size,font,color:hitam});
  }
  function tengah(s:string,atas:number,size=11,font=biasa){
    const t=bersih(s);teks(t,(W-font.widthOfTextAtSize(t,size))/2,atas,size,font);
  }
  function kop(){
    halaman=pdf.addPage([W,H]);
    halaman.drawImage(logo,{x:M,y:H-83,width:54,height:54});
    tengah('YAYASAN PENDIDIKAN WIDYA BAKTI YOGYAKARTA',24,8,tebal);
    tengah('UNIVERSITAS TEKNOLOGI DIGITAL INDONESIA',39,13,tebal);
    tengah('Jl. Raya Janti No.143, Yogyakarta, 55198, Telp (0274) 486664',60,8);
    tengah('Website: www.utdi.ac.id, E-mail: info@utdi.ac.id',72,8);
    halaman.drawLine({start:{x:M,y:H-99},end:{x:R,y:H-99},thickness:2,color:emas});
    halaman.drawLine({start:{x:M,y:35},end:{x:R,y:35},thickness:1,color:emas});
  }
  function barisData(label:string,nilai:string,atas:number){
    teks(label,M+14,atas,11);teks(':',M+226,atas,11);teks(nilai||'................................................',M+236,atas,11);
  }
  function paragraf(s:string,atas:number,indent=0,lebar=R-M-indent,ukuran=11.4){
    for(const baris of pecah(s,biasa,ukuran,lebar)){
      teks(baris,M+indent,atas,ukuran);atas+=16;
    }
    return atas;
  }
  function poin(no:number,s:string,atas:number){
    teks(`${no}.`,M+8,atas,11.4);
    return paragraf(s,atas,35,R-M-35,11.4)+9;
  }
  const pasal=[
    'Bahwa mahasiswa yang bersangkutan telah ditetapkan/dicalonkan sebagai calon penerima Kartu Indonesia Pintar Kuliah (KIP Kuliah) di Universitas Teknologi Digital Indonesia (UTDI) sesuai dengan proses seleksi dan verifikasi yang berlaku.',
    'Bersedia untuk TIDAK MENGUNDURKAN DIRI dari status pencalonan sebagai penerima KIP Kuliah setelah penetapan/pencalonan tersebut, kecuali dalam kondisi force majeure atau alasan lain yang dapat dipertanggungjawabkan dan disetujui oleh pihak UTDI.',
    'Apabila di kemudian hari mahasiswa mengundurkan diri dari status pencalonan/penetapan sebagai penerima KIP Kuliah setelah dicalonkan, sehingga mengakibatkan kekosongan kuota/kursi KIP Kuliah yang telah dialokasikan untuk mahasiswa yang bersangkutan, maka mahasiswa dan/atau orang tua/wali bersedia dan sanggup mengganti kerugian yang diakibatkan, sebesar biaya pendidikan yang semestinya diperoleh UTDI dari KIP Kuliah, yaitu Rp 4.000.000,- (empat juta rupiah) per semester, untuk setiap semester kekosongan kursi yang diakibatkan oleh pengunduran diri tersebut, terhitung sejak semester pengunduran diri dinyatakan berlaku.',
    'Bersedia menyelesaikan kewajiban penggantian kerugian sebagaimana dimaksud pada poin 3 sesuai dengan mekanisme dan jangka waktu yang ditetapkan oleh UTDI.',
    'Bersedia menerima sanksi akademik dan/atau administratif sesuai dengan ketentuan yang berlaku di UTDI apabila tidak memenuhi kewajiban sebagaimana dinyatakan dalam surat pernyataan ini.',
  ];
  for(const item of calon){
    kop();
    tengah('SURAT PERNYATAAN',118,12,tebal);
    tengah('KESEDIAAN TIDAK MENGUNDURKAN DIRI',136,11,tebal);
    tengah('SETELAH DICALONKAN SEBAGAI PENERIMA KIP KULIAH',152,11,tebal);
    tengah('UNIVERSITAS TEKNOLOGI DIGITAL INDONESIA',168,11,tebal);
    teks('Yang bertanda tangan di bawah ini:',M+8,204,11);
    teks('A. Data Mahasiswa (Calon Penerima KIP Kuliah)',M+8,225,11,tebal);
    barisData('1    Nama Lengkap',item.nama,246);
    barisData('2    NIM',item.nim??'',263);
    barisData('3    Tempat, Tanggal Lahir',
      [item.tempat_lahir,tanggal(item.tanggal_lahir)].filter(Boolean).join(', '),280);
    barisData('4    No. Pendaftaran KIP',item.nomor_kip??'',297);
    barisData('5    Program Studi (Dicalonkan)',item.prodi,314);
    teks('B. Data Orang Tua/Wali',M+8,346,11,tebal);
    barisData('1    Nama Lengkap',item.nama_penandatangan??'',366);
    barisData('2    Hubungan dengan Mahasiswa',item.hubungan_penandatangan??'',383);
    barisData('3    Alamat',item.alamat_penandatangan??'',400);
    let y=430;
    y=paragraf('Dengan ini menyatakan dengan sesungguhnya dan penuh kesadaran, tanpa paksaan dari pihak manapun, hal-hal sebagai berikut:',y,8,R-M-8)+12;
    y=poin(1,pasal[0],y);
    y=poin(2,pasal[1],y);
    poin(3,pasal[2],y);

    kop();
    let y2=132;
    y2=poin(4,pasal[3],y2);
    y2=poin(5,pasal[4],y2)+20;
    paragraf('Demikian surat pernyataan ini kami buat dengan sebenar-benarnya, dalam keadaan sehat jasmani dan rohani serta tanpa tekanan dari pihak manapun, untuk dapat dipergunakan sebagaimana mestinya.',y2,8,R-M-8);
    teks('Yogyakarta, ...................................',344+Math.max(0,y2-230),11);
    tengah('Yang Menyatakan,                                      Mengetahui,',475,11);
    tengah('Mahasiswa                                           Orang Tua/Wali',492,11);
    teks('Materai Rp10.000',M+73,554,9);
    halaman.drawLine({start:{x:M+18,y:H-619},end:{x:M+230,y:H-619},thickness:.5,color:hitam});
    halaman.drawLine({start:{x:M+280,y:H-619},end:{x:R-18,y:H-619},thickness:.5,color:hitam});
    tengah('Nama & Tanda Tangan Mahasiswa                  Nama & Tanda Tangan Orang Tua/Wali',626,9);
  }
  return pdf.save();
}
