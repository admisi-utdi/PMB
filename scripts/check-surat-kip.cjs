// Semua uji berjalan lokal. Supabase produksi, Google Drive dan SMTP tidak dihubungi.
const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),ts=require('typescript');
const {PGlite}=require('@electric-sql/pglite');
const pdf=require('pdf-lib');
const file=path=>fs.readFileSync(path,'utf8');
const env={PMB_SMTP_HOST:'smtp.invalid',PMB_SMTP_PORT:'465',PMB_SMTP_USER:'uji',PMB_SMTP_APP_PASSWORD:'simulasi',NEXT_PUBLIC_SITE_URL:'https://pmb.example.invalid'};
function load(name,deps={}){
 const m={exports:{}};
 const src=ts.transpileModule(file('src/lib/'+name+'.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}});
 vm.compileFunction(src.outputText,['module','exports','require','process'])(m,m.exports,n=>{
  if(n==='server-only')return {};
  if(n in deps)return deps[n];
  throw Error('Unexpected module '+n);
 },{env});
 return m.exports;
}
const migration=name=>file('supabase/migrations/'+name+'.sql');
async function database(){
 const db=new PGlite();
 try{
  await db.exec(`
   create schema auth; create schema pmb_private;
   create role anon; create role authenticated; create role service_role;
   create function auth.uid() returns uuid language sql as 'select null::uuid';
   create function public.calon_pmb_aktif() returns boolean language sql as 'select true';
   create function public.petugas_pmb() returns boolean language sql as 'select true';
   create table pendaftaran(id uuid primary key,pengguna_id uuid,kode_prodi text default 'TK',status text default 'dikirim',
    hasil_pembiayaan text default 'lolos',rincian_biaya jsonb default '{"kelompok":"kip"}',mundur_pada timestamptz);
   create table pmb_private.kip_seleksi_pmb(pendaftaran_id uuid,prodi_dicalonkan text default 'TK',mundur_pada timestamptz,ditetapkan_pada timestamptz);
   create table berkas_pendaftaran(pendaftaran_id uuid,lokasi_berkas text);
  `);
  await db.exec(migration('20261225190100_surat_penerimaan'));
  await db.exec(migration('20261228222704_antrean_drive_dan_tanggal_pembayaran_wib').split('-- Hari pembayaran')[0]);
  const id=n=>'01000000-0000-4000-8000-00000000000'+n;
  for(let n=1;n<=5;n++)await db.query('insert into pendaftaran(id) values($1)',[id(n)]);
  const terima=n=>db.query("update pendaftaran set status='diterima' where id=$1",[id(n)]);
  const read=async n=>(await db.query('select a.versi::int,a.status,s.otomatis_kip from antrean_penataan_drive_pmb a left join surat_penerimaan_pmb s using(pendaftaran_id) where a.pendaftaran_id=$1',[id(n)])).rows[0];
  await db.exec("insert into pmb_private.kip_seleksi_pmb(pendaftaran_id,ditetapkan_pada) select id,now() from pendaftaran; update antrean_penataan_drive_pmb set status='selesai';");
  await terima(1);
  await db.exec(migration('20261230082000_surat_otomatis_kip'));
  assert.deepEqual(await read(1),{versi:1,status:'selesai',otomatis_kip:false},'Tidak memproses keputusan lama');
  assert.deepEqual(await read(2),{versi:1,status:'selesai',otomatis_kip:null},'Penetapan tidak menerbitkan surat');
  await db.exec('begin');await terima(2);await db.exec('rollback');
  assert.equal((await read(2)).otomatis_kip,null);
  await terima(2);await terima(2);
  assert.deepEqual(await read(2),{versi:2,status:'menunggu',otomatis_kip:true});
  await db.query("update pendaftaran set hasil_pembiayaan='tidak_lolos' where id=$1",[id(3)]);
  await db.query("update pendaftaran set rincian_biaya=null where id=$1",[id(4)]);
  await terima(3);await terima(4);
  for(const n of [3,4])assert.deepEqual(await read(n),{versi:1,status:'selesai',otomatis_kip:false});
  const ambil=async n=>(await db.query('select * from ambil_antrean_drive_pmb($1)',[id(n)])).rows[0];
  const satu=await ambil(2);assert(satu);
  assert.equal(await ambil(2),undefined,'Satu pekerja per surat');
  await db.query('select selesaikan_antrean_drive_pmb($1,$2,$3,false)',[id(2),satu.kunci,satu.versi]);
  assert.equal((await read(2)).status,'menunggu');
  await db.query("update antrean_penataan_drive_pmb set status='menunggu' where pendaftaran_id=$1",[id(5)]);
  const awal=await ambil(5);await terima(5);
  await db.query('select selesaikan_antrean_drive_pmb($1,$2,$3,true)',[id(5),awal.kunci,awal.versi]);
  assert.deepEqual(await read(5),{versi:2,status:'menunggu',otomatis_kip:true},'Pekerja lama tidak menutup pekerjaan baru');
 }finally{await db.close()}
}
async function server(){
 const output=[],emails=[],files=[],lines=[];
 let putusDrive=true,putusSmtp=true,galatCatat=false,jumlahId=0;
 const akun={aktif:true,peran:'calon'};
 const p={id:'uji',pengguna_id:'calon',nama:'Uji <Calon>',nomor:'QA-001',kode_prodi:'TK',status:'diterima',hasil_pembiayaan:'lolos',rincian_biaya:{kelompok:'kip'}};
 const surat={pendaftaran_id:'uji',otomatis_kip:true,verifikasi_token:'token_uji',revisi_diminta:0,revisi_terbit:0};
 const records={pendaftaran:p,surat_penerimaan_pmb:surat,program_studi:{nama:'Teknik Komputer',jenjang:'S1'},konfigurasi_pmb:{tahun_akademik_mulai:2027},pengguna:akun,data_awal_pendaftaran:{email:'uji@example.invalid'}};
 const db={from(table){
  const conditions={};let data,lock=false;
  async function read(){
   const record=records[table];
   if(!record)return {data:null};
   if(data){
    if(galatCatat&&data.email_terkirim_pada)return {error:Error('Simulasi gangguan DB')};
    if((lock&&record.dicoba_pada)||Object.entries(conditions).some(([k,v])=>(record[k]??null)!==v))return {data:null};
    Object.assign(record,data);
   }
   return {data:{...record}};
  }
  const q={eq(k,v){conditions[k]=v;return q},is(k,v){return q.eq(k,v)},or(){lock=true;return q},select(){return q},order(){return q},limit(){return q},
   update(values){data=values;return q},single:read,maybeSingle:read,then:(ok,no)=>read().then(ok,no)};
  return q;
 }};
 const original=pdf.PDFPage.prototype.drawText;
 pdf.PDFPage.prototype.drawText=function(text,options){lines.push(text);return original.call(this,text,options)};
 try{
  const suratPdf=load('server/surat-penerimaan',{'./pdf-admisi':load('server/pdf-admisi',{'pdf-lib':pdf,qrcode:require('qrcode'),'@/lib/logo-utdi-1b':load('logo-utdi-1b')}),'@/lib/format-tanggal-id':load('format-tanggal-id'),'@/lib/pembayaran-pmb':load('pembayaran-pmb'),'@/lib/sisa-tagihan':load('sisa-tagihan')});
  const smtp=load('server/email-penerimaan',{'./email-layout':load('server/email-layout'),nodemailer:{createTransport:()=>({sendMail:async input=>{
   output.push(input.messageId);
   if(putusSmtp)throw Error('Simulasi gangguan SMTP');
   emails.push(input);
  }})}});
  const deps={'./konteks-surat':load('server/konteks-surat'),'./pmb-auth':{adminDb:()=>db},'./folder-calon':{pastikanFolderCalon:async()=>({id:'folder'}),rapikanBerkasCalon:async()=>({id:'folder'})},'./drive':{
   buatIdDrive:async()=>String(++jumlahId),pindahDanNamaiDrive:async()=>{},
   simpanPdfDriveDenganId:async(id,bytes,nama,parent)=>{
    assert.equal(parent,'folder');assert.match(nama,/QA-001.*pdf/);
    assert.equal((await pdf.PDFDocument.load(bytes)).getPageCount(),1);
    files.push(id);if(putusDrive)throw Error('Simulasi respons Drive hilang');
   }
  }};
  const proses=load('server/proses-surat',{...deps,'./syarat-surat-penerimaan':{biayaDaftarLunasUntukSurat:async()=>true},
   './surat-penerimaan':suratPdf,'./email-penerimaan':smtp});
  const {perbaruiDokumenKoreksi:kerja}=load('server/dokumen-koreksi',{...deps,'./bukti-nim':{},'./proses-surat':proses});
  surat.otomatis_kip=false;await kerja(p.id);assert.equal(files.length,0);
  surat.otomatis_pmb=true;await kerja(p.id);assert.equal(files.length,0,'Penerima KIP tidak boleh memakai antrean reguler');surat.otomatis_pmb=false;
  surat.otomatis_kip=true;p.mundur_pada='2026-12-31';await kerja(p.id);assert.equal(files.length,0);p.mundur_pada=null;
  await assert.rejects(()=>kerja(p.id),/Drive/);
  assert.equal(surat.id_drive_rencana,'1');assert(!surat.id_drive);assert.equal(output.length,0);
  surat.dicoba_pada=null;putusDrive=false;
  await assert.rejects(()=>kerja(p.id),/SMTP/);
  assert.equal(surat.id_drive,'1');assert.equal(jumlahId,1);
  assert.deepEqual(files,['1','1']);
  assert(lines.includes('LUNAS - KIP Kuliah (100%)'));assert(lines.includes('Rp0'));assert(lines.includes('S1 Teknik Komputer'));
  assert.doesNotMatch(lines.join(' '),/voucher/i);
  assert(!lines.some(l=>l.includes('Batas pembayaran')||l.includes('Selesaikan pembayaran')));
  putusSmtp=false;
  await Promise.allSettled([kerja(p.id),proses.prosesSuratPenerimaan(p.id)]);
  assert(surat.email_terkirim_pada);
  await kerja(p.id);await proses.prosesSuratPenerimaan(p.id);
  assert.equal(emails.length,1);assert.equal(new Set(output).size,1);assert.equal(files.length,2);
  for(const v of [emails[0].html,emails[0].text]){
   assert(v.includes('KIP Kuliah (100%)')&&v.includes('LUNAS')&&v.includes('Rp0')&&v.includes('S1 Teknik Komputer'));
   assert.doesNotMatch(v,/voucher/i);
   assert(v.includes('/calon/pendaftaran')&&!v.includes('memeriksa tagihan'));
  }
  assert(!emails[0].html.includes('<Calon>'));
  surat.email_terkirim_pada=null;surat.dicoba_pada=null;galatCatat=true;
  await assert.rejects(()=>kerja(p.id),/status email/);
  await kerja(p.id);assert.equal(emails.length,2,'Hasil pengiriman SMTP tidak pasti harus diperiksa dulu');
  assert.equal(surat.galat_pengiriman,'cek_smtp_kip');
  await assert.rejects(()=>proses.prosesSuratPenerimaan(p.id),/Pastikan email/);
  assert.equal(emails.length,2,'Klik manual juga wajib konfirmasi bila status email diragukan');
  lines.length=0;
  await suratPdf.buatSuratPenerimaan({...p,prodi:'Reguler',jalur:'Reguler',tagihan:[{jenis:'kuliah_pertama',urutan:1,pembayar:'calon',nominal:1000}],urlVerifikasi:'https://pmb.example.invalid'});
  assert(lines.includes('Batas pembayaran'),'Instruksi reguler tetap ada');
  // Penerimaan Non-KIP memakai pengaman antrean dan SMTP yang sama.
  p.hasil_pembiayaan='langsung';p.rincian_biaya={};galatCatat=false;
  Object.assign(surat,{id_drive:null,id_drive_rencana:null,otomatis_kip:false,otomatis_pmb:true,galat_pengiriman:null,dicoba_pada:null,email_terkirim_pada:null});
  await proses.prosesSuratPenerimaan(p.id,false,'otomatis_kip');
  assert.equal(emails.length,2);
  const kontak=records.data_awal_pendaftaran;
  kontak.email='  ';await kerja(p.id);assert.equal(emails.length,2);assert.equal(surat.id_drive,null);
  kontak.email='uji@example.invalid';p.pengguna_id=null;await kerja(p.id);assert.equal(emails.length,2);assert.equal(surat.id_drive,null);
  p.pengguna_id='calon';akun.aktif=false;await kerja(p.id);assert.equal(emails.length,2);assert.equal(surat.id_drive,null);
  akun.aktif=true;
  await kerja(p.id);await kerja(p.id);
  assert.equal(emails.length,3);assert.equal(surat.versi_pdf,3);
  assert(emails.at(-1).text.includes('Pembayaran'));assert(!emails.at(-1).text.includes('KIP Kuliah'));
  surat.email_terkirim_pada=null;surat.dicoba_pada=null;akun.aktif=false;
  await kerja(p.id);assert.equal(emails.length,3);
  akun.aktif=true;surat.dicoba_pada=null;galatCatat=true;
  await assert.rejects(()=>kerja(p.id),/status email/);
  assert.equal(surat.galat_pengiriman,'cek_smtp_pmb');
  await kerja(p.id);await assert.rejects(()=>proses.prosesSuratPenerimaan(p.id),/Pastikan email/);
  assert.equal(emails.length,4,'Cegah duplikasi Non-KIP ketika status email tidak pasti');
 }finally{pdf.PDFPage.prototype.drawText=original}
}
(async()=>{
 await database();await server();
 console.log('PASS surat KIP, antrean transaksi, PDF Drive, SMTP, gagal/coba ulang, cegah duplikat, surat reguler.');
})().catch(e=>{console.error(e);process.exitCode=1});
