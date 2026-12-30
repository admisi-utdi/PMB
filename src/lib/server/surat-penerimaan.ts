import 'server-only';
import {formatTanggalId} from '@/lib/format-tanggal-id';
import {nominalVoucherKip} from '@/lib/pembayaran-pmb';
import {sisaTagihan} from '@/lib/sisa-tagihan';
import {dokumenAdmisi,rp,warna,type IdentitasSurat} from './pdf-admisi';

type Tagihan={
 jenis:string;nominal:number;status:string;pembayar:string;urutan:number;
 kredit_pengalihan?:number; jatuh_tempo?:string|null; rincian?:unknown;
};
type DataSurat=IdentitasSurat&{
 diterima:string|null;tagihan:Tagihan[];menungguTarif?:boolean;biayaDaftar?:number;
};

// Rincian reguler dapat mencakup satu semester penuh. Cetak hanya komponen
// awal yang jumlahnya persis sama dengan nominal pada tagihan aktif.
function komponen(t:Tagihan){
 if(!Array.isArray(t.rincian))return [];
 const awal=t.rincian.filter(x=>x&&x.pertama!==false&&Number.isSafeInteger(x.nominal)&&x.nominal>0);
 if(awal.reduce((n,x)=>n+x.nominal,0)!==t.nominal)return [];
 return awal.map(x=>({
  nama:typeof x.nama==='string'&&x.nama.trim()?x.nama:x.kode==='ipi'?'IPI':'Biaya registrasi',
  nominal:Number(x.nominal)
 }));
}

export async function buatSuratPenerimaan(data:DataSurat){
 const surat=await dokumenAdmisi(data,'Surat Penerimaan Mahasiswa Baru','surat');
 const {paragraf,bagian,baris,jarak}=surat;
 const revisi=data.revisi?' · Revisi '+data.revisi:'';
 paragraf('Tanggal keputusan '+formatTanggalId(data.diterima)+revisi,10,surat.biasa,warna.sekunder);
 jarak(14);
 paragraf('Berdasarkan hasil seleksi, Universitas Teknologi Digital Indonesia (UTDI) menyatakan pendaftar berikut DITERIMA sebagai mahasiswa baru.',11,surat.tebal);
 jarak(13);
 surat.identitas();
 const registrasi=data.tagihan.filter(t=>t.urutan===1&&['ipi','kuliah_pertama'].includes(t.jenis));
 const personal=registrasi.filter(t=>t.pembayar==='calon');
 const sisa=personal.reduce((n,t)=>n+sisaTagihan(t),0);
 const lunas=personal.length>0&&sisa===0;
 const tertunda=data.menungguTarif||(!data.kip&&!registrasi.length);
 if(data.kip){
  bagian('Pembiayaan registrasi',80);
  const bruto=registrasi.map(nominalVoucherKip).find(n=>n!=null);
  if(bruto!=null){
   baris('Tarif registrasi',rp(bruto));
   baris('Ditanggung KIP Kuliah (100%)',rp(bruto));
  }
  baris('Status registrasi','LUNAS - KIP Kuliah (100%)');
  baris('Kewajiban pembayaran','Rp0',true);
 }else if(tertunda){
  bagian('Status tagihan registrasi');
  paragraf('Rincian biaya registrasi belum tersedia. Pantau menu Pembayaran di akun PMB hingga tagihan resmi terbit.');
 }else if(!personal.length){
  bagian('Pembiayaan registrasi');
  paragraf('Pembayaran registrasi diproses melalui pihak pembiaya. Pantau menu Pembayaran di akun PMB untuk melihat statusnya.');
 }else{
  bagian('Rincian tagihan registrasi',64);
  for(const t of personal){
   const rincian=komponen(t);
   if(rincian.length){
    for(const x of rincian)baris(x.nama,rp(x.nominal));
   }else baris(t.jenis==='ipi'?'Tagihan IPI':'Tagihan kuliah pertama',rp(t.nominal));
   if(t.kredit_pengalihan)baris('Pengalihan pembayaran','- '+rp(t.kredit_pengalihan));
   if(t.status==='lunas'&&t.nominal>(t.kredit_pengalihan??0))baris('Pembayaran terkonfirmasi','- '+rp(t.nominal-(t.kredit_pengalihan??0)));
   if(sisaTagihan(t)>0)baris(personal.length===1?'Batas pembayaran':'Batas pembayaran '+(t.jenis==='ipi'?'IPI':'registrasi'),t.jatuh_tempo?formatTanggalId(t.jatuh_tempo):'Lihat akun PMB');
  }
  baris(lunas?'Sisa pembayaran · Lunas':'Jumlah yang perlu dibayar',rp(sisa),true);
 }
 if(data.biayaDaftar&&data.biayaDaftar>0){
  jarak(6);
  paragraf('Biaya pendaftaran '+rp(data.biayaDaftar)+' sudah lunas dan dicatat terpisah.',9.5,surat.biasa,warna.sekunder);
 }
 jarak(15);
 const tindak=data.kip?'Biaya registrasi ditanggung sepenuhnya oleh KIP Kuliah. Anda tidak perlu melakukan transfer.'
  :tertunda?'Tunggu informasi tarif dari Admisi sebelum melakukan pembayaran.'
  :lunas?'Pembayaran registrasi sudah selesai. Simpan bukti pembayaran bersama surat ini.'
  :sisa>0?'Buka menu Pembayaran di akun PMB untuk memeriksa nomor pembayaran, sisa tagihan terkini, dan petunjuk Keuangan UTDI.'
  :'Hubungi Admisi jika informasi pembiayaan Anda belum sesuai.';
 surat.ruang(92);
 bagian('Langkah berikutnya');
 paragraf(tindak);
 jarak(5);
 paragraf('Setelah NIM terbit, buka menu Registrasi & NIM di akun PMB. Lengkapi data dan berkas yang diminta untuk mengaktifkan NIM.');
 return surat.selesai();
}
