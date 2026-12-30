const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const origin=process.env.PMB_QA_URL||'http://127.0.0.1:3282';
const fixture='https://rxmbmnpcqvulyivkqtgi.supabase.co';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const period={id:id(1),nama:'PMB Pengujian',status:'rancangan',semester_masuk:'ganjil',mulai:'2025-01-01',selesai:'2030-12-30',tahun_akademik_mulai:2027};
const gelombang={id:id(2),konfigurasi_id:period.id,nama:'Gelombang awal',aktif:true,mulai:'2025-01-01',selesai:'2030-12-30',potongan_ipi_persen:0};
const prodi=[{kode:'IF',nama:'Informatika',jenjang:'S1'},{kode:'BD',nama:'Bisnis Digital',jenjang:'S1'},{kode:'MR',nama:'Manajemen Ritel',jenjang:'S1'},{kode:'MTI',nama:'Teknologi Informasi',jenjang:'S2'}];
const tarif=prodi.map(p=>({konfigurasi_id:period.id,kode_prodi:p.kode,dibuka:true,seleksi:['rapor','tka','tes'],cara_kuliah:['tatap_muka'],biaya_daftar:100000,ipi:2000000,spp_tetap:1000000,tarif_sks:150000,sks_semester_1:18,spp_bulanan:650000,bulan_semester_1:6,lama_bulan:24,angsuran_ipi:[{persen:100,semester:1}],tagihan_pertama:['ipi_1']}));
const paket=(n,kode,kelompok,kelas,hasil='langsung',kategori=null)=>({id:id(n),konfigurasi_id:period.id,kode_prodi:kode,
 nama:kelompok==='rpl'?'RPL '+kategori:kelompok==='karyawan'?'Kelas Karyawan':'KIP '+hasil,kelompok,program:kelompok==='kip'?'KIP':'',
 jalur:kelompok==='rpl'?'rpl':'non_rpl',kategori_rpl:kategori,kelas,hasil,aktif:true,gelombang_id:null,cara_kuliah:'tatap_muka',
 pembayar:hasil==='lolos'?'program':'calon',sumber_pembiayaan:kelompok==='kip'&&hasil!=='tidak_lolos'?'KIP Kuliah':'mandiri',
 ipi_saat_daftar:false,tunggu_hasil:hasil==='menunggu',biaya_daftar:kelompok==='rpl'?350000:kelompok==='kip'?0:100000,
 ipi:0,kemahasiswaan:0,anvullen_per_sks:0,biaya_berkala:650000,satuan_berkala:'bulan',bulan_awal:3,syarat:''});
const paketAktif=[paket(10,'IF','karyawan','karyawan'),paket(11,'IF','rpl','reguler','langsung','internal'),
 paket(12,'IF','rpl','karyawan','langsung','internal'),paket(13,'IF','kip','reguler','menunggu'),
 paket(14,'IF','kip','reguler','lolos'),paket(15,'IF','kip','reguler','tidak_lolos'),
 paket(16,'BD','kip','reguler','menunggu'),paket(17,'MTI','rpl','reguler','langsung','eksternal')];
const wave2={...gelombang,id:id(3),nama:'Gelombang 2'};
const closed=new Map(),methods=new Map();
function matrix(w){
 const rows=[];
 for(const p of prodi)for(const b of p.jenjang==='S2'?['bulanan','semesteran','lunas']:['semesteran']){
  const r={kode:p.kode,jalur:'non_rpl',kelas:p.jenjang==='S1'?'reguler':'-',dana:'mandiri',asal:'-',bayar:b,paket_id:null};
  r.kunci=[r.kode,r.jalur,r.kelas,r.dana,r.asal,b].join('|'); r.buka=!closed.get(w+r.kunci);rows.push(r);
 }
 return rows.concat(paketAktif.filter(x=>x.aktif&&(!x.gelombang_id||x.gelombang_id===w)&&['langsung','menunggu'].includes(x.hasil)).map(x=>{
 const r={kode:x.kode_prodi,paket_id:x.id,buka:true,bayar:x.kelompok==='kip'?'hasil':({bulan:'bulanan',semester:'semesteran',sekali:'lunas'})[x.satuan_berkala],jalur:x.jalur,kelas:x.kode_prodi==='MTI'?'-':x.kelas,dana:x.kelompok==='kip'?'kip':x.kelompok==='kerjasama'?'kerjasama':'mandiri',asal:x.kategori_rpl??'-'};
 r.kunci=[r.kode,r.jalur,r.kelas,r.dana,r.asal,r.bayar].join('|');return r;
 }));

}
const quote={biaya_daftar:100000,tagihan_pertama:3500000,semester_1:3500000,proyeksi_studi:null,rincian:[{kode:'spp_tetap',nama:'SPP tetap',nominal:3500000,pertama:true}],jadwal_ipi:[]};
const fixtureToken=(id)=>{
 const head=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url');
 const claims=Buffer.from(JSON.stringify({sub:id,aud:'authenticated',role:'authenticated',aal:'aal1',exp:4102444800})).toString('base64url');
 return head+'.'+claims+'.fixture';
};
let qaMode='plain';
async function buatHalaman(browser,width,role,{tersimpan=false}={}){
 const mobile=width<500;
 const ctx=await browser.newContext({viewport:{width,height:mobile?844:1000},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
 const pengguna={id:role==='admin'?id(91):id(92),email:'uji@fixture.invalid',nama:'Akun Uji',peran:role,aktif:qaMode!=='inactive',factors:qaMode==='challenge'?[{id:id(800),factor_type:'totp',status:'verified',friendly_name:'PMB UTDI'}]:[],app_metadata:{},user_metadata:{full_name:'Akun Uji'},aud:'authenticated',created_at:'2025-01-01T00:00:00Z'};
 if(role){
  const gotrue={access_token:fixtureToken(pengguna.id),refresh_token:'fixture-only',expires_at:4102444800,expires_in:86400,token_type:'bearer',user:pengguna};
  await ctx.addCookies([{name:'sb-rxmbmnpcqvulyivkqtgi-auth-token',value:'base64-'+Buffer.from(JSON.stringify(gotrue)).toString('base64url'),url:origin}]);
 }
 const daftar=[{id:id(30),pengguna_id:id(92),konfigurasi_id:period.id,nomor:'QA-001',nama:'Pendaftar QA S2',telepon:'+62812345678',asal_sekolah:'Kampus Uji',kode_prodi:'MTI',status:tersimpan?'diterima':'dikirim',dasar_seleksi:'seleksi_s2',cara_kuliah:'tatap_muka',paket_biaya_id:null,cara_bayar_s2:'lunas',klaim_biaya_s2:'umum',rincian_biaya:simulasiS2('lunas'),hasil_pembiayaan:'langsung',gelombang_id:gelombang.id}];
 const riwayat=[],panggilan=[];
 const cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*','content-type':'application/json'};
 await ctx.route('**/*',r=>{
  const url=new URL(r.request().url());
  return url.origin===origin&&!url.pathname.startsWith('/api/')?r.continue():r.abort();
 });
 await ctx.route(fixture+'/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(req.method()==='OPTIONS'){await route.fulfill({status:204,headers:cors});return}
  const ident=url.pathname.split('/').at(-1);
  const body=req.method()==='POST'?(req.postDataJSON()??{}):{};
  let value=[];
  if(url.pathname.startsWith('/auth/'))value=pengguna;
  else if(url.pathname.includes('/rpc/')){
   panggilan.push([ident,body]);
   switch(ident){
    case 'simpan_paket_biaya_pmb':{
 const {kunci_matriks,sebelum,...p}=body.p_data;const idx=paketAktif.findIndex(x=>x.id===p.id);
 p.id=p.id||id(800+paketAktif.length);if(idx<0)paketAktif.push(p);else paketAktif[idx]=p;value=p.id;break;
}
case 'matriks_pilihan_pmb':value=matrix(body.p_gelombang);break;
    case 'atur_matriks_semua_pmb': for(const g of [gelombang,wave2]) (body.p_metode?methods:closed).set(g.id+body.p_kunci,!body.p_buka);value=null;break;
    case 'atur_matriks_pmb':
     if(body.p_metode)methods.set(body.p_gelombang+body.p_kunci,!body.p_buka);
     else closed.set(body.p_gelombang+body.p_kunci,!body.p_buka);
     value=null;break;
    case 'gelombang_aktif_pmb':value=gelombang.id;break;
    case 'hitung_biaya_pmb':value=quote;break;
    case 'hitung_biaya_s2':value=simulasiS2(body.p_cara_bayar);break;
    case 'tetapkan_kategori_biaya_s2':daftar[0].cara_bayar_s2=body.p_cara_bayar;daftar[0].rincian_biaya=simulasiS2(body.p_cara_bayar);daftar[0].verifikasi_biaya_s2=true;value=null;break;
    case 'waktu_validasi_tagihan_calon_pmb':value=[{tagihan_id:id(32),divalidasi_pada:'2026-12-28T08:00:00Z'}];break;
    case 'simulasi_potongan_spa':value={harga:quote,opsi:[]};break;
    case 'hitung_paket_biaya_pmb':{
     const p=paketAktif.find(x=>x.id===body.p_paket);
     value={...quote,...p,paket_id:p.id,nama_paket:p.nama,ipi_awal:0,ipi_bersih:0,menunggu_hasil:p.hasil==='menunggu',menunggu_asesmen:p.jalur==='rpl'};
     break;
    }
    case 'persyaratan_untuk_pilihan_klaim':
     value=body.p_paket===id(10)?[{id:id(41),jenis:'surat_kerja',nama:'Surat keterangan kerja',wajib:true,format_berkas:['application/pdf'],keterangan:'Unggah surat kerja'}]:
      [{id:id(40),jenis:'rapor',nama:'Rapor',wajib:true,format_berkas:['application/pdf'],keterangan:'Unggah rapor'}];break;
    case 'koreksi_jalur_pmb':{
     const sebelumnya=daftar[0].paket_biaya_id?'karyawan':'reguler';
     const sesudah=body.p_paket?'karyawan':'reguler';
     daftar[0].paket_biaya_id=body.p_paket;
     daftar[0].rincian_biaya={...quote,kelas:sesudah,jalur:'non_rpl'};
     riwayat.push({id:id(60+riwayat.length),sebelum:{jalur_masuk:'non_rpl',kelas:sebelumnya,prodi:'IF'},sesudah:{jalur_masuk:'non_rpl',kelas:sesudah,prodi:'IF'},alasan:body.p_alasan,dicatat_pada:'2026-12-28T08:00:00Z'});
     value=null;
     break;
    }
    default:value=[];
   }
  }else{
   const tables={program_studi:prodi,konfigurasi_pmb:[period],pengaturan_prodi:tarif,gelombang_pmb:[gelombang,wave2].map(w=>({...w,kombinasi_diminta:w.id===gelombang.id?['BD|non_rpl|reguler|mandiri|-|lunas','BD|non_rpl|reguler|mandiri|-|semesteran']:[],kombinasi_tutup:[],seleksi_tutup:methods.get(w.id+"rapor")?["rapor"]:[]})),paket_biaya_pmb:paketAktif,
    pendaftaran:role==='admin'||role==='operator'||tersimpan?daftar:[],pengguna:[pengguna],aturan_biaya_s2:[{konfigurasi_id:period.id,kode_prodi:'MTI',bulan_awal:3,potongan_alumni:1000000,potongan_terbaik_persen:40,potongan_lunas:1500000,potongan_lunas_gabung_alumni:true,potongan_terbaik_gabung_alumni:false,potongan_lunas_gabung_terbaik:true}],
    tagihan:role==='admin'||role==='operator'||tersimpan?[{id:id(32),pendaftaran_id:daftar[0].id,jenis:'pendaftaran',status:'lunas',nominal:100000,jatuh_tempo:'2027-01-15',pembayar:'calon',urutan:1},{id:id(33),pendaftaran_id:daftar[0].id,jenis:'kuliah_pertama',status:'belum_bayar',nominal:15600000,jatuh_tempo:'2027-02-01',pembayar:'calon',urutan:1}]:[],
    data_awal_pendaftaran:[],berkas_pendaftaran:role==='admin'?[{id:id(42),pendaftaran_id:daftar[0].id,jenis:'rapor',lokasi_berkas:'fixture/rapor.pdf',nama_asli:'rapor.pdf'}]:[],
    koreksi_pilihan_pmb:riwayat};
   value=tables[ident]??[];
   if(ident==='gelombang_pmb'&&url.searchParams.has('id'))value=value.filter(x=>x.id===url.searchParams.get('id').slice(3));
   if(ident==='pengaturan_prodi'&&url.searchParams.get('kode_prodi')?.startsWith('eq.'))value=value.filter(x=>x.kode_prodi===url.searchParams.get('kode_prodi').slice(3));
   if(ident==='paket_biaya_pmb'&&url.searchParams.get('kode_prodi')?.startsWith('eq.'))value=value.filter(x=>x.kode_prodi===url.searchParams.get('kode_prodi').slice(3));
   if(ident==='paket_biaya_pmb'&&url.searchParams.get('id')?.startsWith('eq.'))value=value.filter(x=>x.id===url.searchParams.get('id').slice(3));
   if(req.headers().accept?.includes('vnd.pgrst.object'))value=value[0]??null;
  }
  await route.fulfill({status:200,headers:cors,body:JSON.stringify(value)});
 });
 const page=await ctx.newPage();
 page.setDefaultTimeout(13000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 return {ctx,page,panggilan,errors,daftar};
}
const field=(where,name)=>where.getByRole('combobox',{name,exact:true});

function simulasiS2(cara){return {...quote,skema_s2:true,cara_bayar_s2:cara,rincian:[],jadwal_s2:[]}}
async function cWait(page){await page.waitForFunction(()=>document.querySelector('[aria-label="Total SPP sampai lulus"]').value.replace(/\D/g,'')==='12000000')}


(async()=>{const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});try{for(const width of [390,1440]){const {ctx,page,errors,daftar}=await buatHalaman(browser,width,'calon',{tersimpan:true});Object.assign(daftar[0],{kode_prodi:'IF'});let record=null,saves=0,active=false,awal={pendaftaran_id:id(30),jalur_masuk:'non_rpl',jenis_sekolah:'SMK',jurusan_sekolah:'Teknik',nisn:null,nisn_pengganti:false};const fulfill=(r,data)=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
await ctx.route(fixture+'/rest/v1/registrasi_lanjutan?*',r=>fulfill(r,record));
await ctx.route(fixture+'/rest/v1/data_kip_pendaftaran?*',r=>fulfill(r,null));
await ctx.route(fixture+'/rest/v1/data_awal_pendaftaran?*',r=>fulfill(r,r.request().headers().accept?.includes('vnd.pgrst.object')?awal:[awal]));
await ctx.route(fixture+'/rest/v1/tagihan?*',r=>fulfill(r,[{jenis:'pendaftaran',nominal:100000,status:'lunas',pembayar:'calon'},{jenis:'kuliah_pertama',nominal:3500000,status:'lunas',pembayar:'calon'}]));
await ctx.route(fixture+'/rest/v1/berkas_pendaftaran?*',r=>{
 if(new URL(r.request().url()).searchParams.get('jenis')==='eq.pas_foto')return fulfill(r,[]);
 return fulfill(r,['pas_foto','kartu_keluarga','surat_bebas_narkoba'].map(jenis=>({jenis,nama_asli:jenis+'.pdf'})));
});
await ctx.route(fixture+'/rest/v1/program_studi?*',r=>{
 const kode=new URL(r.request().url()).searchParams.get('kode');
 return kode?fulfill(r,prodi.find(p=>'eq.'+p.kode===kode)):r.fallback();
});
await ctx.route(fixture+'/rest/v1/rpc/status_nim_pmb',r=>fulfill(r,[{ada_pdf:true,aktif:active,terbit:true}]));
await ctx.route(fixture+'/rest/v1/rpc/alokasikan_nisn_pengganti_pmb',r=>fulfill(r,'9999990001'));
await ctx.route(fixture+'/rest/v1/rpc/simpan_registrasi_lanjutan',r=>{const data=r.request().postDataJSON().p_data;
assert.equal(data.penghasilan_ayah,'1000000');
assert.equal(data.penghasilan_ibu,'2500000');
assert.equal(data.nisn,'9999990001');
assert.equal(data.nisn_pengganti,'true');record={...data,kelengkapan_s1_pada:'2026-12-29T00:00:00Z'};awal={...awal,nisn:data.nisn,nisn_pengganti:true};saves++;return fulfill(r,null)});
await ctx.route('**/api/nim/aktivasi',r=>{
 assert.equal(saves,1);
 assert.equal(r.request().postDataJSON().pendaftaran_id,id(30));
 active=true;return fulfill(r,{aktif:true,email:'terkirim'});
});

await ctx.route(fixture+'/rest/v1/penerbitan_nim_pmb?*',r=>fulfill(r,active?{nim:'279900001',email_aktivasi_status:'terkirim'}:null));
await page.goto(origin+'/calon/registrasi');
const group=page.getByRole('group',{name:'NISN calon',exact:true});await group.waitFor();
assert.equal(await group.getByRole('link').getAttribute('href'),'https://nisn.data.kemendikdasmen.go.id/');
await page.getByRole('button',{name:'Simpan dan aktifkan NIM',exact:true}).click();
await page.getByRole('alert').filter({hasText:'Isi NISN 10 angka'}).waitFor();
assert.equal(saves,0);await group.getByRole('textbox').fill('0012345678');await group.getByRole('checkbox').check();
await page.waitForFunction(()=>document.querySelector('input[readonly]')?.value==='9999990001');
assert(await group.getByRole('textbox').getAttribute('readonly')!==null);await group.getByRole('checkbox').uncheck();
assert.equal(await group.getByRole('textbox').inputValue(),'0012345678');await group.getByRole('checkbox').check();
await page.waitForFunction(()=>document.querySelector('input[readonly]')?.value==='9999990001');
const incomeAyah=page.getByRole('group',{name:'Data ayah',exact:true}).getByLabel('Penghasilan per bulan (Rp)',{exact:true}),incomeIbu=page.getByRole('group',{name:'Data ibu',exact:true}).getByLabel('Penghasilan per bulan (Rp)',{exact:true});
assert.equal(await incomeAyah.getAttribute('type'),'text');
assert.equal(await incomeAyah.getAttribute('inputmode'),'numeric');await incomeAyah.fill('0');
assert.equal(await incomeAyah.inputValue(),'0');await incomeAyah.fill('');
assert.equal(await incomeAyah.inputValue(),'');await incomeAyah.fill('100.0000');
assert.equal(await incomeAyah.inputValue(),'1.000.000');await incomeIbu.fill('2,500,000');
assert.equal(await incomeIbu.inputValue(),'2.500.000');for(const who of ['ayah','ibu']){const g=page.getByRole('group',{name:'Data '+who,exact:true});await g.getByLabel('Nama lengkap',{exact:false}).fill('Nama '+who)}await page.getByRole('group',{name:'Data ayah',exact:true}).getByLabel('Nomor telepon/WhatsApp',{exact:false}).fill('+628123456789');
await page.getByLabel('Jumlah saudara kandung',{exact:false}).fill('0');
await page.getByRole('button',{name:'Simpan dan aktifkan NIM',exact:true}).click();
await page.waitForURL(origin+'/calon');
await page.getByRole('heading',{name:'NIM aktif',exact:true}).waitFor();
await page.getByText('279900001',{exact:true}).waitFor();
assert.equal(active,true);
await page.goto(origin+'/calon/registrasi');
await page.getByText('NIM sudah aktif.',{exact:true}).waitFor();
assert.equal(saves,1);
assert(await group.getByRole('textbox').isDisabled());
await page.reload();
await page.getByRole('button',{name:'Ubah',exact:true}).click();await group.getByRole('checkbox').waitFor();
assert(await group.getByRole('checkbox').isChecked());
assert.equal(await group.getByRole('textbox').inputValue(),'9999990001');
assert.equal(await incomeAyah.inputValue(),'1.000.000');
assert.equal(await incomeIbu.inputValue(),'2.500.000');
await page.goto(origin+'/calon/pendaftaran');
const kodeNisn=page.getByText('Kode pengganti NISN (internal PMB)',{exact:true});await kodeNisn.waitFor({state:'attached'});await kodeNisn.locator('xpath=ancestor::details[not(@open)]').first().locator(':scope > summary').click();await kodeNisn.waitFor();
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
assert.deepEqual(errors,[]);console.log(width,'PASS missing NISN blocked, official link, automatic read-only code, toggle restores real NISN, save/activation/Beranda NIM aktif/locked form, reload and Pendaftaran saya');
await ctx.close()}}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
