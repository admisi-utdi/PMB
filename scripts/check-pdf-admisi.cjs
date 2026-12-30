// Uji sepenuhnya lokal. Opsional, PMB_CONTOH_PDF menentukan direktori contoh.
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),ts=require('typescript');
const pdf=require('pdf-lib');
const folder=process.env.PMB_CONTOH_PDF;
function load(name){
 const mod={exports:{}};
 const kode=fs.readFileSync('src/lib/'+name+'.ts','utf8');
 const js=ts.transpileModule(kode,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 vm.compileFunction(js,['exports','require'])(mod.exports,n=>{
  if(n==='server-only')return {};
  if(n.startsWith('@/lib/'))return load(n.slice(6));
  if(n.startsWith('./'))return load('server/'+n.slice(2));
  return require(n);
 });
 return mod.exports;
}

const {buatSuratPenerimaan}=load('server/surat-penerimaan');
const {buatBuktiNim}=load('server/bukti-nim');
const {konteksSurat}=load('server/konteks-surat');
const identitas={nomor:'DEMO-001',nama:'Rani Prameswari (data simulasi)',prodi:'Teknik Komputer',jenjang:'S1',gelombang:'Gelombang 1',
 fakultas:'Fakultas Teknologi Informasi',
 tahun:2027,semester:'ganjil',kelas:'reguler',cara:'tatap_muka',jalur:'Non-RPL',diterima:'2027-02-18T02:00:00Z',tanggal:'2027-02-25T03:00:00Z',
 nim:'000000001',urlVerifikasi:'https://pmb.example.invalid/verifikasi/surat?token=00000000-0000-4000-8000-000000000001'};
const awal={jenis:'kuliah_pertama',urutan:1,status:'belum_bayar',pembayar:'calon',nominal:4250000,jatuh_tempo:'2027-03-15T08:00:00Z',
 rincian:[{nama:'IPI angsuran 1 (25%)',nominal:2250000,pertama:true},{nama:'SPP tetap',nominal:2000000,pertama:true},
 {nama:'SPP variabel',nominal:3600000,pertama:false}]};
const kip={...identitas,kip:true,tagihan:[{...awal,pembayar:'program',nominal:0,status:'lunas',
 rincian:[{kode:'kip',nama:'Voucher KIP Kuliah',nominal:0,persen_voucher:100,nominal_voucher:4250000}]}]};
// Contoh mengikuti paket subsidi S1 terbit TA 2027/2028. Surat asli membaca tagihan aktif.
const subsidi={...identitas,tarifKip:'subsidi',tagihan:[{...awal,nominal:2500000,rincian:[
 {nama:'IPI sekali bayar',nominal:1000000},
 ...['Agustus','September','Oktober'].map(bulan=>({nama:'SPP '+bulan,nominal:500000}))]}]};
const contoh=[];
const cetak=pdf.PDFPage.prototype.drawText;
let teks=[];
pdf.PDFPage.prototype.drawText=function(t,opt){
 assert(opt.x>=0&&opt.x+opt.font.widthOfTextAtSize(t,opt.size)<=this.getWidth()+0.5,'Teks melampaui tepi kertas '+t);
 assert(opt.y>12&&opt.y<this.getHeight(),'Teks melebihi tinggi kertas '+t);
 teks.push(t);
 return cetak.call(this,t,opt);
};
async function uji(data,nama='',nim=false,panjang=false){
 teks=[];
 const bytes=nim?await buatBuktiNim({...data,urlVerifikasi:data.urlVerifikasi.replace('/surat?','/nim?')}):await buatSuratPenerimaan(data);
 const doc=await pdf.PDFDocument.load(bytes);
 if(!panjang)assert.equal(doc.getPageCount(),1);
 else assert(doc.getPageCount()>1);
 const isi=teks.join(' ');
 const judul=nim?'Surat Penerbitan NIM':'Surat Penerimaan Mahasiswa Baru';
 assert(isi.includes(judul));
 assert.equal(doc.getTitle(),judul+' - '+data.nomor);
 if(nama){
  assert(!isi.includes('Rp150.000'));
  if(folder)contoh.push({nama,bytes,doc});
 }
 assert(!/voucher|\b(undefined|NaN|null)\b/i.test(isi));
 assert(isi.includes('2027/2028')&&isi.includes('DEMO-001')&&isi.includes(identitas.fakultas));
 assert(isi.includes('Pindai kode QR'));
 return isi;
}
(async()=>{
 const normal=await uji({...identitas,tagihan:[awal],biayaDaftar:100000},'contoh-penerimaan-reguler');
 for(const v of ['DITERIMA','Rp4.250.000','Rp2.250.000','Rp2.000.000','15 Maret 2027'])assert(normal.includes(v),v);
 assert(!normal.includes('Rp3.600.000'));
 const lolos=await uji(kip,'contoh-penerimaan-kip');
 assert(!lolos.includes('Batas pembayaran'));assert(lolos.includes('Rp0')&&lolos.includes('Rp4.250.000'));
 const alih=await uji(subsidi,'contoh-penerimaan-subsidi');
 for(const v of ['IPI sekali bayar','Rp1.000.000','SPP Agustus','SPP September','SPP Oktober','Rp2.500.000'])assert(alih.includes(v),v);
 assert.equal(alih.split('Rp500.000').length-1,3);
 assert(!/kemahasiswaan|LUNAS - KIP/i.test(alih));
 const nim=await uji(identitas,'contoh-nim-reguler',true);
 const nimKip=await uji(kip,'contoh-nim-kip',true);
 assert(!nim.includes('KIP')&&nim.includes(identitas.nim));
 assert(nimKip.includes('KIP Kuliah')&&nimKip.includes('Rp0'));
 assert(!(await uji({...identitas,tarifKip:'normal'},'',true)).includes('KIP Kuliah'));
 assert((await uji({...identitas,jalur:'RPL'},'',true)).includes('Rekognisi Pembelajaran Lampau'));
 assert((await uji(subsidi,'',true)).includes('subsidi UTDI'));
 assert((await uji({...identitas,tagihan:[]})).includes('belum tersedia'));
 assert((await uji({...identitas,tagihan:[{...awal,kredit_pengalihan:1000000}]})).includes('Rp3.250.000'));
 const paid=await uji({...identitas,tagihan:[{...awal,status:'lunas'}]});
 assert(paid.includes('Sisa pembayaran · Lunas')&&!paid.includes('Batas pembayaran'));
 const panjang=await uji({...identitas,nama:'W'.repeat(145)+' Nama Terakhir',prodi:'Prodi panjang '.repeat(10),tagihan:[{...awal,nominal:3000000,
  rincian:Array.from({length:30},(_,i)=>({nama:'Komponen '+i+' '+('W'.repeat(65)),nominal:100000}))}]},'',false,true);
 assert(panjang.includes('Nama Terakhir')&&panjang.includes('Komponen 29'));
 const db={from(t){return {select(){return this},eq(){return this},single(){return {data:{nama:t,jenjang:'S1'}}},maybeSingle(){return {data:{jalur_masuk:'non_rpl'}}}}}};
 const p={hasil_pembiayaan:'lolos',rincian_biaya:{kelompok:'kip'}};
 assert.equal((await konteksSurat(db,p)).kip,true);
 assert.equal((await konteksSurat(db,{...p,hasil_pembiayaan:'tidak_lolos'})).kip,false);
 assert.equal((await konteksSurat(db,{...p,rincian_biaya:{kelompok:'kerjasama'}})).kip,false);
 if(folder){
  fs.mkdirSync(folder,{recursive:true});
  const kumpulan=await pdf.PDFDocument.create();
  kumpulan.setTitle('Contoh Surat PMB UTDI - Data Simulasi');
  for(const {nama,bytes,doc} of contoh){
   fs.writeFileSync(path.join(folder,nama+'.pdf'),bytes);
   for(const halaman of await kumpulan.copyPages(doc,doc.getPageIndices()))kumpulan.addPage(halaman);
  }
  fs.writeFileSync(path.join(folder,'contoh-surat-pmb.pdf'),await kumpulan.save());
 }
 console.log('PASS PDF penerimaan dan NIM reguler/KIP, judul, subsidi, RPL, rincian aktif, alokasi, lunas, teks panjang dan lampiran.');
})().catch(err=>{console.error(err);process.exitCode=1}).finally(()=>{pdf.PDFPage.prototype.drawText=cetak});
