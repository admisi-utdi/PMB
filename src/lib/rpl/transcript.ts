import {PDFDocument, StandardFonts, rgb, type PDFFont} from 'pdf-lib';
import QRCode from 'qrcode';

export type RplTranscriptCourse = {
  kode: string;
  nama: string;
  sks: number;
  jenis: 'transfer' | 'perolehan' | null;
  bukti: string | null;
  sksLama?: number | null;
  nilai: string | null;
  bobot: number | null;
  catatan?: string | null;
};

export type RplTranscriptData = {
  nomorPendaftaran: string;
  namaCalon: string;
  prodi: string;
  periode: string;
  versi: number;
  sksDasar: number;
  mataKuliah: RplTranscriptCourse[];
  diterbitkanPada: Date;
  statusHasil?: 'selesai'|'disampaikan'|'disetujui'|'ditinjau_ulang';
};

export function ringkasTranskripRpl(data: RplTranscriptData) {
  if (!Number.isInteger(data.versi) || data.versi < 1 || !Number.isInteger(data.sksDasar) || data.sksDasar < 1) {
    throw new Error('Versi atau SKS dasar tidak valid.');
  }
  const kode = new Set<string>();
  let sksDiakui = 0;
  let bobotTertimbang = 0;
  for (const mk of data.mataKuliah) {
    if (!mk.kode.trim() || kode.has(mk.kode) || !Number.isInteger(mk.sks) || mk.sks < 0) {
      throw new Error('Katalog mata kuliah tidak valid atau berulang.');
    }
    kode.add(mk.kode);
    if (mk.jenis) {
      if (!mk.bukti?.trim() || !mk.nilai?.trim() || mk.bobot === null || mk.bobot < 0 || mk.bobot > 4) {
        throw new Error(`Penilaian ${mk.kode} belum lengkap.`);
      }
      sksDiakui += mk.sks;
      bobotTertimbang += mk.sks * mk.bobot;
    } else if (mk.nilai !== null || mk.bobot !== null) {
      throw new Error(`Mata kuliah ${mk.kode} tidak tersetarakan tetapi memiliki nilai.`);
    }
  }
  if (data.mataKuliah.length === 0 || sksDiakui > data.sksDasar) throw new Error('Jumlah SKS transkrip tidak valid.');
  return {sksDiakui, sisaSks: data.sksDasar - sksDiakui,
    ipk: sksDiakui ? Math.round(bobotTertimbang / sksDiakui * 100) / 100 : 0};
}

export async function buatTranskripRplPdf(data: RplTranscriptData, urlHasil: string, logoUtdiPng:Uint8Array): Promise<Uint8Array> {
  const ringkasan = ringkasTranskripRpl(data);
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Hasil konversi RPL versi ${data.versi}`);
  pdf.setSubject('Hasil asesmen Rekognisi Pembelajaran Lampau UTDI');
  const biasa = await pdf.embedFont(StandardFonts.Helvetica);
  const tebal = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo=await pdf.embedPng(logoUtdiPng);
  const qr=await pdf.embedPng(await QRCode.toBuffer(urlHasil,{errorCorrectionLevel:'M',margin:4,scale:6}));
  const tinta=rgb(.07,.15,.25),biru=rgb(.08,.29,.51),emas=rgb(.99,.72,.18);
  const lembut=rgb(.94,.966,.986),garis=rgb(.80,.85,.89),putih=rgb(1,1,1);
  const lebar=595.28,tinggi=841.89,kiri=44,isi=lebar-2*kiri;
  const teks=(nilai:string)=>nilai.normalize('NFC').replace(/\s+/g,' ').replace(/[^\x20-\x7e\xa0-\xff]/gu,'?').trim();
  function bungkus(nilai:string,max:number,ukuran:number,font:PDFFont=biasa){
    const baris:string[]=[];
    let barisAktif='';
    for(const kata of teks(nilai).split(' ')){
      const berikut=barisAktif?barisAktif+' '+kata:kata;
      if(font.widthOfTextAtSize(berikut,ukuran)<=max){barisAktif=berikut;continue;}
      if(barisAktif)baris.push(barisAktif);
      barisAktif='';
      for(const huruf of kata){
        if(font.widthOfTextAtSize(barisAktif+huruf,ukuran)>max){baris.push(barisAktif);barisAktif='';}
        barisAktif+=huruf;
      }
    }
    if(barisAktif)baris.push(barisAktif);
    return baris;
  }
  const status=data.statusHasil==='disetujui'?'Sudah disetujui calon':
    data.statusHasil==='ditinjau_ulang'?'Versi ini sedang atau telah ditinjau ulang':
    data.statusHasil==='selesai'?'Sementara - belum disampaikan kepada calon':'Sementara - menunggu persetujuan calon';
  const catatanStatus=data.statusHasil==='disetujui'?'Persetujuan berlaku untuk versi hasil ini.':
    data.statusHasil==='ditinjau_ulang'?'Periksa versi terbaru di portal PMB.':
    data.statusHasil==='selesai'?'Hasil masih menunggu penyampaian dan persetujuan calon.':'Hasil masih menunggu persetujuan calon.';
  let page=pdf.addPage([lebar,tinggi]);
  let y=0;
  const kotak=(x:number,atas:number,w:number,h:number,color:ReturnType<typeof rgb>)=>
    page.drawRectangle({x,y:tinggi-atas-h,width:w,height:h,color});
  const tulis=(nilai:string,x:number,atas:number,size=9,font=biasa,color=tinta)=>
    page.drawText(teks(nilai),{x,y:tinggi-atas-size,size,font,color});
  const kolom=[kiri+7,kiri+73,kiri+332,kiri+369,kiri+468];
  function kepalaTabel(){
    kotak(kiri,y,isi,20,biru);
    ['Kode','Mata kuliah','SKS','Pengakuan','Nilai'].forEach((judul,i)=>tulis(judul,kolom[i],y+5,8,tebal,putih));
    y+=20;
  }
  function kop(lanjutan=false){
    kotak(0,0,lebar,84,tinta);kotak(0,84,lebar,3,emas);
    page.drawImage(logo,{x:kiri,y:tinggi-68,width:52,height:52});
    tulis('UNIVERSITAS TEKNOLOGI DIGITAL INDONESIA',110,23,12,tebal,putih);
    tulis('Penerimaan Mahasiswa Baru',110,44,10,biasa,putih);
    tulis(lanjutan?'HASIL KONVERSI RPL (LANJUTAN)':'HASIL KONVERSI RPL',kiri,106,lanjutan?14:19,tebal,biru);
    tulis(`No. PMB ${data.nomorPendaftaran} | Versi ${data.versi}`,kiri,134,9,tebal);
    y=153;
    kotak(kiri,y,isi,23,lembut);
    tulis(status,kiri+8,y+6,9,tebal,biru);
    y+=34;
  }
  function ruang(tinggiBaris:number){
    if(y+tinggiBaris<=705)return;
    page=pdf.addPage([lebar,tinggi]);
    kop(true);
    kepalaTabel();
  }
  kop();
  for (const [label, value] of [
    ['Nama', data.namaCalon], ['Program studi', data.prodi], ['Periode', data.periode],
    ['Tanggal terbit', new Intl.DateTimeFormat('id-ID', {dateStyle: 'long', timeZone: 'Asia/Jakarta'}).format(data.diterbitkanPada)],
  ]) {
    tulis(label,kiri,y);
    for(const baris of bungkus(value,isi-113,9,tebal)){tulis(baris,kiri+112,y,9,tebal);y+=13;}
    y+=2;
  }
  y+=8;
  kotak(kiri,y,isi,31,lembut);
  tulis(`SKS dasar ${data.sksDasar}    Diakui ${ringkasan.sksDiakui}    Sisa ${ringkasan.sisaSks}    IPK konversi ${ringkasan.ipk.toFixed(2)}`,kiri+8,y+9,10,tebal,biru);
  y+=42;
  kepalaTabel();
  data.mataKuliah.forEach((mk,i)=>{
    const nama=bungkus(mk.nama,250,8,tebal);
    const tinggiBaris=Math.max(1,nama.length)*11+7;
    ruang(tinggiBaris);
    if(i%2===0)kotak(kiri,y,isi,tinggiBaris,lembut);
    tulis(mk.kode,kolom[0],y+3,8);
    nama.forEach((baris,n)=>tulis(baris,kolom[1],y+3+n*11,8,tebal));
    tulis(String(mk.sks),kolom[2],y+3,8);
    tulis(mk.jenis==='transfer'?'Transfer SKS':mk.jenis==='perolehan'?'Perolehan SKS':'Tidak tersetarakan',kolom[3],y+3,8);
    tulis(mk.nilai??'-',kolom[4],y+3,8);
    y+=tinggiBaris;
    const rincian=[
      mk.jenis?`Asal/bukti: ${mk.bukti??'-'}${mk.sksLama==null?'':` | SKS asal: ${mk.sksLama}`}`:null,
      mk.catatan?`Catatan: ${mk.catatan}`:null,
    ];
    for(const detail of rincian)if(detail){
      for(const baris of bungkus(detail,isi-85,7.5)){
        ruang(11);tulis(baris,kolom[1],y+1,7.5);y+=11;
      }
    }
    kotak(kiri,y,isi,.45,garis);
  });
  const pages=pdf.getPages();
  pages.forEach((p,i)=>{
    page=p;
    kotak(kiri,714,isi,.7,garis);
    page.drawImage(qr,{x:kiri-3,y:tinggi-794,width:78,height:78});
    tulis('Buka hasil resmi di portal PMB',kiri+86,727,10.5,tebal,biru);
    tulis('Pindai QR dan masuk dengan akun yang berhak melihat hasil ini.',kiri+86,744,9);
    tulis(catatanStatus,kiri+86,760,9,tebal);
    kotak(kiri,800,isi,.7,garis);
    tulis('Admisi UTDI | admisi@utdi.ac.id',kiri,809,8.5);
    tulis(`Halaman ${i+1} dari ${pages.length}`,lebar-kiri-77,809,8.5,tebal);
  });
  return pdf.save();
}
