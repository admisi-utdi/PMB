import 'server-only';
import {PDFDocument,StandardFonts,rgb} from 'pdf-lib';
import QRCode from 'qrcode';

const aman=(value:string,max=100)=>value.replace(/[\r\n\t]+/g,' ').normalize('NFKD').replace(/[^\x20-\x7E\xA0-\xFF]/g,'?').slice(0,max);

export async function buatBuktiNim(data:{nomor:string;nim:string;nama:string;prodi:string;tanggal:string;urlVerifikasi:string}){
 const pdf=await PDFDocument.create();const page=pdf.addPage([595.28,841.89]);
 const regular=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const navy=rgb(.07,.14,.25),blue=rgb(.13,.3,.7),muted=rgb(.35,.42,.5),x=54;
 const line=(value:string,y:number,size=11,strong=false,color=navy)=>{const font=strong?bold:regular;let shown=aman(value);while(shown&&font.widthOfTextAtSize(shown,size)>487)shown=shown.slice(0,-1);page.drawText(shown,{x,y,size,font,color})};
 page.drawRectangle({x:0,y:785,width:595.28,height:56,color:navy});
 page.drawText('UTDI',{x,y:802,size:20,font:bold,color:rgb(1,1,1)});
 page.drawText('UNIVERSITAS TEKNOLOGI DIGITAL INDONESIA',{x:116,y:804,size:11,font:bold,color:rgb(1,1,1)});
 line('BUKTI REGISTRASI DAN PENERBITAN NIM',741,16,true,blue);
 line(`Tanggal terbit: ${new Date(data.tanggal).toLocaleDateString('id-ID',{timeZone:'Asia/Jakarta',day:'numeric',month:'long',year:'numeric'})}`,710,10,false,muted);
 page.drawLine({start:{x,y:685},end:{x:541,y:685},thickness:1,color:rgb(.83,.87,.91)});
 line(`Nama mahasiswa: ${data.nama}`,645,12,true);
 line(`Nomor pendaftaran: ${data.nomor}`,618,11);
 line(`Program studi: ${data.prodi}`,591,11);
 line(`Nomor Induk Mahasiswa (NIM): ${data.nim}`,548,14,true,blue);
 line('NIM ditetapkan setelah pemeriksaan petugas Admisi UTDI.',504,11);
 line('Simpan dokumen ini sebagai bukti registrasi.',480,10,false,muted);
 const qr=await QRCode.toDataURL(data.urlVerifikasi,{errorCorrectionLevel:'M',margin:0,width:256});
 const qrImage=await pdf.embedPng(Buffer.from(qr.split(',')[1],'base64'));
 page.drawImage(qrImage,{x:435,y:138,width:100,height:100});
 line('Pindai QR untuk memeriksa status NIM terbaru.',224,10,true);
 line('Jika nomor dilepas, bukti ini otomatis tidak berlaku.',205,9,false,muted);
 page.drawLine({start:{x,y:110},end:{x:541,y:110},thickness:1,color:rgb(.83,.87,.91)});
 line('Dokumen diterbitkan melalui sistem PMB UTDI.',93,9,false,muted);
 line('Jl. Raya Janti No. 143, Banguntapan, Bantul, Daerah Istimewa Yogyakarta 55198',76,9,false,muted);
 line('admisi@utdi.ac.id',59,9,false,muted);
 return new Uint8Array(await pdf.save());
}
