import {PDFDocument,StandardFonts,rgb,type PDFFont,type PDFPage} from 'pdf-lib';
import {pdfTidakMundurKip,type CalonTidakMundurKip} from './pdf-tidak-mundur-kip';

export type JenisSuratKip='tidak_mundur'|'mahasiswa'|'orang_tua';
export const labelSuratKip:Record<JenisSuratKip,string>={
 tidak_mundur:'Kesediaan Tidak Mundur',mahasiswa:'Pernyataan Mahasiswa',orang_tua:'Pernyataan Orang Tua/Wali',
};
export type DokumenKipCalon=CalonTidakMundurKip&{
 tahun:number;jenjang:string;nik:string|null;asal_sekolah:string|null;jenis_kelamin:string|null;
 nama_ayah:string|null;nama_wali:string|null;alamat_ibu:string|null;alamat_ayah:string|null;
 alamat_tinggal:string|null;desa_ibu:string|null;kabupaten_ibu:string|null;provinsi_ibu:string|null;
 id_tidak_mundur:string|null;status_tidak_mundur:string|null;catatan_tidak_mundur:string|null;revisi_tidak_mundur:string|null;
 id_mahasiswa:string|null;status_mahasiswa:string|null;catatan_mahasiswa:string|null;revisi_mahasiswa:string|null;
 id_orang_tua:string|null;status_orang_tua:string|null;catatan_orang_tua:string|null;revisi_orang_tua:string|null;
};
const W=595.28,H=841.89,M=52,RIGHT=W-M;
const ink=rgb(.12,.15,.20);
const clean=(s:string)=>s.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[\u2010-\u2015]/g,'-').replace(/[^\x20-\x7e\xa0-\xff]/g,'?');
const tanggal=(iso:string|null)=>iso&&/^\d{4}-\d{2}-\d{2}/.test(iso)?`${iso.slice(8,10)}-${iso.slice(5,7)}-${iso.slice(0,4)}`:'';
function namaPenandatangan(c:DokumenKipCalon){return c.nama_penandatangan||c.nama_ibu||c.nama_ayah||c.nama_wali||''}
function hubungan(c:DokumenKipCalon){return c.hubungan_penandatangan|| (c.nama_ibu?'Ibu':c.nama_ayah?'Ayah':c.nama_wali?'Wali':'')}
function alamat(c:DokumenKipCalon){return c.alamat_penandatangan||[c.alamat_ibu,c.desa_ibu,c.kabupaten_ibu,c.provinsi_ibu].filter(Boolean).join(', ')||c.alamat_ayah||''}
function baris(teks:string,font:PDFFont,size:number,lebar:number){
 const words=clean(teks).split(/\s+/);const lines:string[]=[];let current='';
 for(const word of words){const next=current?current+' '+word:word;
  if(font.widthOfTextAtSize(next,size)<=lebar){current=next;continue}
  if(current)lines.push(current);current=word;
 }
 if(current)lines.push(current);return lines;
}
function penulis(page:PDFPage,biasa:PDFFont,tebal:PDFFont){
 let y=60;
 const text=(s:string,x:number,atas:number,size=10,font=biasa)=>page.drawText(clean(s),{x,y:H-atas-size,size,font,color:ink});
 const center=(s:string,atas:number,size=11,font=tebal)=>{const t=clean(s);text(t,(W-font.widthOfTextAtSize(t,size))/2,atas,size,font)};
 const para=(s:string,indent=0,size=9.5,leading=14)=>{for(const line of baris(s,biasa,size,RIGHT-M-indent)){text(line,M+indent,y,size);y+=leading}return y};
 const gap=(n:number)=>{y+=n};
 const field=(key:string,val:string)=>{text(key,M+5,y,10);text(':',M+150,y,10);for(const line of baris(val||'........................................................',biasa,10,RIGHT-M-166)){text(line,M+165,y,10);y+=13}if(!val)y+=0};
 const point=(no:string,s:string)=>{text(no+'.',M+9,y,9.5);const top=y;y=top;para(s,32,9.5,14);gap(5)};
 return {text,center,para,gap,field,point,get y(){return y},set y(v:number){y=v}};
}

async function satuSurat(c:DokumenKipCalon,jenis:Exclude<JenisSuratKip,'tidak_mundur'>){
 const pdf=await PDFDocument.create();const page=pdf.addPage([W,H]);
 const biasa=await pdf.embedFont(StandardFonts.Helvetica),tebal=await pdf.embedFont(StandardFonts.HelveticaBold);
 const w=penulis(page,biasa,tebal);
 if(jenis==='mahasiswa'){
  w.center('SURAT PERNYATAAN',58,12);w.center('MAHASISWA PENERIMA PIP PENDIDIKAN TINGGI',76,11);
  w.y=118;w.para('Yang bertanda tangan di bawah ini, saya:');w.gap(10);
  w.field('Nama Lengkap',c.nama);w.field('NIM',c.nim||'');w.field('Perguruan Tinggi','UNIVERSITAS TEKNOLOGI DIGITAL INDONESIA');
  w.field('Program Studi',`${c.jenjang} ${c.prodi}`);w.field('Tahun Masuk',`${c.tahun}/${c.tahun+1}`);
  w.field('Program',c.jenjang==='S1'?'Sarjana':c.jenjang==='S2'?'Magister':c.jenjang);
  w.gap(22);w.para('Bahwa saya adalah Mahasiswa Penerima PIP Pendidikan Tinggi (Program KIP Kuliah) UNIVERSITAS TEKNOLOGI DIGITAL INDONESIA dengan ini menyatakan:');w.gap(10);
  w.point('1','Menjunjung tinggi Negara Kesatuan Republik Indonesia yang berdasarkan Pancasila dan Undang-Undang Dasar Negara Republik Indonesia Tahun 1945;');
  w.point('2','Berkomitmen untuk lulus tepat waktu dengan prestasi akademik baik;');
  w.point('3','Melaporkan prestasi akademik per semester kepada pengelola PIP Dikti; dan');
  w.point('4','Berperan aktif dan berkontribusi dalam pelaksanaan tridharma di Universitas Teknologi Digital Indonesia.');
  w.gap(5);w.para('Demikian surat pernyataan ini saya buat secara sadar tanpa ada paksaan dari pihak manapun.');
  const base=Math.max(w.y+35,590);
  w.text('Mengetahui,',M+7,base,10);w.text('Pengelola PIP UTDI',M+7,base+17,10);
  w.text('Yogyakarta, ...........................',320,base,10);w.text('Yang Menyatakan,',320,base+17,10);
  w.text('Mahasiswa',320,base+34,10);w.text('Materai Rp10.000',320,base+72,9);
  w.text('Kuindra Iriyanta, S.Kom., M.Kom.',M+7,base+130,10);w.text(c.nama,320,base+130,10);
 }else{
  w.center('SURAT PERNYATAAN ORANG TUA',43,12);w.center('CALON PENERIMA KIP KULIAH',61,11);
  w.center('DI UNIVERSITAS TEKNOLOGI DIGITAL INDONESIA',79,10);
  w.y=112;w.para('Yang bertanda tangan di bawah ini:');w.gap(5);
  w.field('1. Nama Lengkap',namaPenandatangan(c));
  w.field('2. Tempat, Tanggal Lahir','');
  w.field('3. Jenis Kelamin',hubungan(c)==='Ibu'?'Perempuan':hubungan(c)==='Ayah'?'Laki-laki':'');
  w.field('4. Alamat',alamat(c));w.gap(9);
  w.para('5. Orang Tua/Wali dari:');w.field('a. Nama Lengkap',c.nama);w.field('b. NIM',c.nim||'');
  w.field('c. Asal Sekolah',c.asal_sekolah||'');w.gap(10);w.para('Dengan ini menyatakan:');w.gap(5);
  w.point('1','Seluruh dokumen yang saya sampaikan untuk mendaftarkan anak/wali saya pada bantuan KIP Kuliah di Universitas Teknologi Digital Indonesia (UTDI) adalah benar dan sesuai dengan kenyataan.');
  w.point('2','Apabila di kemudian hari ditemukan bahwa dokumen yang saya sampaikan tidak benar dan palsu, maka saya bersedia diproses sesuai hukum dan aturan yang berlaku; status anak/wali sebagai penerima KIP Kuliah di UTDI dibatalkan; dan dana bantuan yang telah diterima dikembalikan kepada Kas Negara.');
  w.point('3','Bersedia memastikan bahwa anak/wali saya tidak sedang mendaftar KIP Kuliah di perguruan tinggi lain.');
  w.point('4','Apabila anak/wali saya dinyatakan sebagai penerima KIP Kuliah di UTDI, saya bersedia mendukung kegiatan belajar, memantau hasil belajar setiap semester, memastikan masa studi selesai tepat waktu, serta menerima ketentuan apabila salah satu kewajiban tersebut dilanggar.');
  w.point('5','Bersedia menerima seluruh hasil proses seleksi KIP Kuliah di lingkungan UTDI maupun Kementerian Pendidikan dan Kebudayaan.');
  w.gap(6);w.para('Demikian surat pernyataan ini saya buat dengan sesungguhnya. Apabila di kemudian hari saya tidak menjalankan pernyataan ini, saya bersedia menerima sanksi sesuai hukum yang berlaku.');
  const base=Math.max(w.y+22,690);
  w.text('Yogyakarta, ...........................',310,base,10);w.text('Yang membuat pernyataan,',310,base+17,10);
  w.text('Materai Rp10.000',310,base+48,9);w.text(namaPenandatangan(c)||'...................................',310,base+93,10);
 }
 return pdf.save();
}

export async function pdfPernyataanKip(calon:DokumenKipCalon[],jenis:JenisSuratKip){
 if(!calon.length)throw Error('Pilih calon dahulu.');
 if(jenis==='tidak_mundur')return pdfTidakMundurKip(calon.map(c=>({...c,nama_penandatangan:namaPenandatangan(c),hubungan_penandatangan:hubungan(c),alamat_penandatangan:alamat(c)})),calon[0].tahun);
 const gabungan=await PDFDocument.create();
 for(const c of calon){const dok=await PDFDocument.load(await satuSurat(c,jenis));const pages=await gabungan.copyPages(dok,dok.getPageIndices());pages.forEach(p=>gabungan.addPage(p))}
 gabungan.setTitle(`${labelSuratKip[jenis]} KIP Kuliah`);
 return gabungan.save();
}
