import 'server-only';
import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';

const rupiah=(n:number)=>'Rp '+new Intl.NumberFormat('id-ID').format(n);
const pendek=(value:unknown,max=90)=>String(value??'').replace(/[\r\n\t]+/g,' ').normalize('NFKD').replace(/[^\x20-\x7E\xA0-\xFF]/g,'?').slice(0,max);

export async function buatSuratPenerimaan(data:{nomor:string;nama:string;prodi:string;jalur:string;diterima:string;tagihan:number;tempo:string|null}){
 const pdf=await PDFDocument.create();const page=pdf.addPage([595.28,841.89]);const regular=await pdf.embedFont(StandardFonts.Helvetica);const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const navy=rgb(.07,.14,.25),muted=rgb(.35,.42,.5),blue=rgb(.13,.3,.7);const x=54;
 const line=(text:string,y:number,size=11,strong=false,color=navy)=>{const font=strong?bold:regular;let shown=pendek(text,130);while(shown&&font.widthOfTextAtSize(shown,size)>487)shown=shown.slice(0,-1);page.drawText(shown,{x,y,size,font,color})};
 page.drawRectangle({x:0,y:785,width:595.28,height:56,color:navy});
 page.drawText('UTDI',{x,y:802,size:20,font:bold,color:rgb(1,1,1)});
 page.drawText('UNIVERSITAS TEKNOLOGI DIGITAL INDONESIA',{x:116,y:804,size:11,font:bold,color:rgb(1,1,1)});
 line('SURAT PEMBERITAHUAN DITERIMA',743,16,true,blue);
 line(`Nomor pendaftaran: ${pendek(data.nomor)}`,716,10,false,muted);
 line(`Tanggal keputusan: ${new Date(data.diterima).toLocaleDateString('id-ID',{timeZone:'Asia/Jakarta',day:'numeric',month:'long',year:'numeric'})}`,699,10,false,muted);
 page.drawLine({start:{x,y:680},end:{x:541,y:680},thickness:1,color:rgb(.83,.87,.91)});
 line('Dengan ini PMB UTDI menyatakan bahwa:',649,11);
 line(`Nama: ${pendek(data.nama)}`,620,12,true);
 line(`Program studi: ${pendek(data.prodi)}`,596,11);
 line(`Jalur masuk: ${pendek(data.jalur)}`,575,11);
 line('telah DITERIMA sebagai calon mahasiswa UTDI.',541,12,true,blue);
 line('Langkah berikutnya',494,12,true);
 line('1. Masuk ke akun PMB untuk melihat rincian tagihan registrasi.',467,10);
 line('2. Selesaikan pembayaran dan lengkapi data registrasi.',447,10);
 line('3. Ikuti pemeriksaan akhir sebelum NIM diterbitkan.',427,10);
 line(`Tagihan kuliah pertama: ${rupiah(data.tagihan)}`,386,11,true);
 if(data.tempo)line(`Batas pembayaran: ${new Date(data.tempo).toLocaleDateString('id-ID',{timeZone:'Asia/Jakarta',day:'numeric',month:'long',year:'numeric'})}`,365,10);
 line('Rincian komponen dan status pembayaran tersedia pada akun PMB.',344,10,false,muted);
 page.drawLine({start:{x,y:110},end:{x:541,y:110},thickness:1,color:rgb(.83,.87,.91)});
 line('Surat ini dibuat otomatis berdasarkan keputusan petugas pada sistem PMB UTDI.',93,9,false,muted);
 line('Jl. Raya Janti No. 143, Banguntapan, Bantul, Daerah Istimewa Yogyakarta 55198',76,9,false,muted);
 line('admisi@utdi.ac.id',59,9,false,muted);
 return new Uint8Array(await pdf.save());
}
