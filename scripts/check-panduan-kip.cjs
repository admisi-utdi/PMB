const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
// Jalankan pengiriman dan penataan di memori, tanpa kontak SMTP atau penyimpanan produksi.
const env={PMB_SMTP_HOST:'smtp.invalid',PMB_SMTP_PORT:'465',PMB_SMTP_USER:'uji',PMB_SMTP_APP_PASSWORD:'simulasi',NEXT_PUBLIC_SITE_URL:'https://pmb.example.invalid'};
function load(file,deps={}){
 const m={exports:{}};
 const js=ts.transpileModule(fs.readFileSync('src/lib/'+file+'.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 vm.runInNewContext(js,{module:m,exports:m.exports,require:n=>{
  if(n==='server-only')return {};
  if(n in deps)return deps[n];
  throw Error('Modul tak terduga '+n);
 },URL,process:{env},console:{warn(){}}});
 return m.exports;
}
(async()=>{
 const log=[],hasil=[],sampah=[];
 let gagal=false;
 const panduan=load('panduan-kip');
 const email=load('server/email-daftar-kip',{'../panduan-kip':panduan,'./email-layout':load('server/email-layout'),
  nodemailer:{createTransport:()=>({sendMail:async data=>{if(gagal)throw Error('Simulasi putus');log.push(data)}})}});
 let tugas={aksi:'email',id:'uji',kunci:'lease',email:'calon@example.invalid',nama:'Uji <Calon>',nomor:'UJI01',
  panduan:{tautan:'https://chat.whatsapp.com/ContohKip1234?mode=uji',dicalonkan:false,syarat:[
   {nama:'Bukti sosial',jenis:'kip_pasca_desil',prioritas_kip:1,keterangan:'Petunjuk Admin <b>contoh</b>'},
   {nama:'Ijazah',jenis:'kip_pasca_ijazah_skl',wajib:true},{nama:'Prestasi',jenis:'kip_pasca_prestasi',wajib:false}
  ]}};
 const db={rpc:async(n,p)=>{
  if(n==='ambil_tugas_kip_pmb')return {data:tugas};
  assert.equal(n,'selesaikan_tugas_kip_pmb');assert.equal(p.p_kunci,'lease');hasil.push(p.p_berhasil);return {data:true};
 },storage:{from:b=>{assert.equal(b,'berkas-pmb');return {remove:async files=>{sampah.push(...files);return {error:gagal}}}}}};
 const {jalankanAntreanKip}=load('server/antrean-kip',{'./pmb-auth':{adminDb:()=>db},'./email-daftar-kip':email,
  './drive':{pindahKeSampahDrive:async file=>{if(gagal)throw Error('Simulasi Drive');sampah.push(file)}}});
 await jalankanAntreanKip('id-calon');
 assert.equal(log.length,1);assert.equal(log[0].to.address,tugas.email);
 for(const s of [log[0].html,log[0].text]){
  for(const term of ['UJI01','KIP','Prioritas 1','Wajib','Opsional','Petunjuk Admin','Surat Keterangan Lulus','setelah dicalonkan',tugas.panduan.tautan,'https://pmb.example.invalid/calon'])assert(s.includes(term),term);
 }
 assert(!log[0].html.includes('<Calon>'));assert(!log[0].html.includes('<b>contoh'));
 for(const tautan of [null,'javascript:alert(1)','https://chat.whatsapp.com.evil.test/ujigrup1234']){
  const isi=email.buatPesanKip({...tugas,panduan:{...tugas.panduan,tautan}});
  assert(isi.html.includes(panduan.grupBelumAda));assert(!isi.text.includes('chat.whatsapp.com'));
 }
 gagal=true;await jalankanAntreanKip();assert.equal(log.length,1);
 tugas={aksi:'drive',id:'uji2',kunci:'lease',file:'file-lama'};
 await jalankanAntreanKip();gagal=false;await jalankanAntreanKip();
 tugas={...tugas,aksi:'storage',file:'lokasi-lama'};await jalankanAntreanKip();
 tugas={...tugas,aksi:'lewati'};await jalankanAntreanKip();
 tugas=null;await jalankanAntreanKip();
 assert.deepEqual(sampah,['file-lama','lokasi-lama']);
 assert.deepEqual(hasil,[true,false,false,true,true,true]);
 console.log('PASS email KIP HTML/teks, grup, syarat, SMTP gagal, percobaan ulang, pembersihan Drive/Storage.');
})().catch(error=>{console.error(error);process.exitCode=1});
