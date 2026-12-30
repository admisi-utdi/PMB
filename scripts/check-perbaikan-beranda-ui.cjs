// Uji hanya pada build lokal. Data, API, dan unggahan disimulasikan.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const origin=new URL(process.env.PMB_QA_URL||'http://127.0.0.1:3387').origin;
assert(['localhost','127.0.0.1'].includes(new URL(origin).hostname));
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS','content-type':'application/json'};

async function uji(browser,width){
 const ctx=await browser.newContext({viewport:{width,height:820},isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce',serviceWorkers:'block'});
 const user={id:id(1),nama:'Calon Simulasi',email:'calon@fixture.invalid',peran:'calon',role:'authenticated',aktif:true,aud:'authenticated',factors:[],app_metadata:{},user_metadata:{}};
 const token=[{alg:'HS256',typ:'JWT'},{sub:user.id,aud:'authenticated',role:'authenticated',aal:'aal1',exp:4102444800}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.fixture';
 const session={access_token:token,refresh_token:'fixture-only',expires_at:4102444800,expires_in:86400,token_type:'bearer',user};
 await ctx.addCookies([{name:'sb-rxmbmnpcqvulyivkqtgi-auth-token',value:'base64-'+Buffer.from(JSON.stringify(session)).toString('base64url'),url:origin}]);
 const prodi={kode:'SI',nama:'Sistem Informasi',jenjang:'S1'};
 const p={id:id(2),nomor:'QA001',nama:user.nama,pengguna_id:user.id,asal_sekolah:'SMA Simulasi',kode_prodi:prodi.kode,prodi,status:'diterima',mundur_pada:null,
  hasil_pembiayaan:'lolos',rincian_biaya:{kelompok:'kip',hasil:'lolos',biaya_daftar:0,tagihan_pertama:0,pembayar:'program',rincian:[]}};
 const nim={terbit:true,aktif:true,ada_pdf:true};
 const awal={pendaftaran_id:p.id,jalur_masuk:'non_rpl',jenis_sekolah:'SMA',jurusan_sekolah:'IPA',nisn:'0091234567',nisn_pengganti:false};
 const dokumen=(n,jenis,nama)=>({jenis,nama,wajib:true,format_berkas:['application/pdf'],keterangan:'',berkas_id:id(n),revisi:id(n),nama_asli:'syarat.pdf',status:'menunggu',catatan:''});
 const surat=dokumen(10,'surat_bebas_narkoba','Surat Keterangan Bebas Narkoba');
 const foto=dokumen(11,'pas_foto','Pas foto');
 const kk=dokumen(12,'kip_pasca_kk','Kartu Keluarga');
 const tables={
  pengguna:user,program_studi:[prodi],pendaftaran:[p],status_nim_pmb:[nim],konfigurasi_pmb:[{id:id(7),nama:'2027/2028',status:'terbit',tahun_akademik_mulai:2027,semester_masuk:'ganjil',mulai:'2026-01-01',selesai:'2027-12-31'}],
  tagihan:[{id:id(5),pendaftaran_id:p.id,jenis:'kuliah_pertama',urutan:1,nominal:0,status:'lunas',pembayar:'program',rincian:[]}],
  data_awal_pendaftaran:[awal],data_kip_pendaftaran:[{pendaftaran_id:p.id}],registrasi_lanjutan:[{pendaftaran_id:p.id,kelengkapan_s1_pada:'2027-01-01'}],
  berkas_tahap3_pmb:[foto,surat],berkas_pencalonan_kip_pmb:[kk],panduan_kip_calon_pmb:null,status_seleksi_kip_calon_pmb:null,
  penerbitan_nim_pmb:{email_aktivasi_status:'terkirim',nim:'275120001'},surat_penerimaan_pmb:[]
 };
 const errors=[],kirim=[];
 let gagalKirim=false;
 await ctx.route('**/*',r=>{
  const req=r.request(),url=new URL(req.url()),table=url.pathname.split('/').at(-1);
  if(url.origin===origin&&!url.pathname.startsWith('/api/'))return r.continue();
  if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
  let result=url.pathname==='/auth/v1/user'?user:Object.hasOwn(tables,table)?tables[table]:[];
  if(table==='program_studi'&&url.searchParams.has('kode'))result=prodi;
  if(['data_kip_pendaftaran','data_awal_pendaftaran','registrasi_lanjutan','surat_penerimaan_pmb'].includes(table)&&url.searchParams.has('pendaftaran_id'))result=result[0]??null;
  if(url.pathname==='/api/berkas'&&req.method()==='POST')result={lokasi:id(1)+'/drive/pengganti'};
  if(table==='kirim_berkas_pencalonan_kip_pmb'||table==='kirim_perbaikan_tahap3_pmb'){
   if(gagalKirim)return r.fulfill({status:400,headers,body:JSON.stringify({message:'Gagal simulasi unggah.'})});
   const data=req.postDataJSON(),b=table==='kirim_perbaikan_tahap3_pmb'?surat:kk;
   kirim.push(data);
   if(data.p_id===p.id&&data.p_dokumen[0].jenis===b.jenis)b.status='menunggu';
   result=null;
  }
  return r.fulfill({status:200,headers,body:JSON.stringify(result)});
 });
 const page=await ctx.newPage();
 page.on('pageerror',e=>errors.push(e.stack||e.message));
 page.setDefaultTimeout(18000);
 const notif=page.locator('.calon-notification-bar'),info=notif.locator('.calon-perbaikan');
 const baru=notif.getByText('Baru',{exact:true});
 const nav=page.locator(width<600?'.app-bottom-nav':'.app-sidebar');
 const badge=(jalur,n)=>nav.locator('a[href="'+jalur+'"] [aria-label^="'+n+' "]');
 const toast=page.locator('[data-jenis]').filter({has:page.getByRole('button',{name:'Tutup notifikasi'})});
 const tutup=()=>toast.getByRole('button',{name:'Tutup notifikasi'}).click();
 const refresh=()=>page.evaluate(()=>window.dispatchEvent(new Event('focus')));
 async function cek(b,label,url){
  const jalur=url.split('#')[0];
  const merah=badge(jalur,1);
  await merah.waitFor();
  assert.equal(await merah.getAttribute('title'),'1 berkas perlu diperbaiki');
  await info.getByText(b.nama,{exact:true}).waitFor();
  await info.getByText(b.catatan,{exact:false}).waitFor();
  assert(await page.evaluate(()=>[document.documentElement,document.querySelector('.app-page'),document.querySelector('main')].every(el=>el.scrollWidth<=el.clientWidth+1)),label+' melebar '+width);
  if(process.env.PMB_QA_DIR)await page.screenshot({path:process.env.PMB_QA_DIR+'/beranda-perbaikan-'+label+'-'+width+'.png'});
  const tombol=info.getByRole('link',{name:'Unggah ulang berkas '+b.nama});
  assert.equal(await tombol.getAttribute('href'),url);
  await tombol.click();
  await page.waitForURL(origin+url);
  const kartu=page.locator('#'+url.split('#').at(-1));
  const file=kartu.locator('input[type=file]');
  try{await file.waitFor()}catch(e){
   console.error('Tujuan tidak terbuka',errors,(await page.locator('body').innerText()).slice(0,1000));throw e;
  }
  await page.waitForFunction(hash=>{
   const input=document.getElementById(hash).querySelector('input[type=file]').getBoundingClientRect();
   return input.top>0&&input.bottom<innerHeight;
  },url.split('#').at(-1));
  await file.setInputFiles({name:'revisi.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n%%EOF')});
  if(label==='registrasi'){
   gagalKirim=true;
   await kartu.getByRole('button',{name:'Kirim perbaikan',exact:true}).click();
   await toast.getByText(/Unggahan gagal/).waitFor();
   assert.equal(await toast.getAttribute('data-jenis'),'galat');
   assert(await merah.isVisible());
   await tutup();
   gagalKirim=false;
  }
  await kartu.getByRole('button',{name:'Kirim perbaikan',exact:true}).click();
  await toast.getByText(/Berkas pengganti berhasil dikirim/).waitFor();
  assert.equal(await toast.getAttribute('data-jenis'),'sukses');
  await merah.waitFor({state:'hidden'});
  await kartu.getByText('Menunggu pemeriksaan',{exact:true}).waitFor();
  await page.goto(origin+'/calon');
  await notif.waitFor();
  assert.equal(await info.count(),0);
  assert.equal(await baru.count(),0);
 }
 try{
  await page.goto(origin+'/calon');
  await baru.waitFor();
  await badge('/calon',1).waitFor();
  assert.equal(await toast.count(),0);
  await notif.locator('summary').click();await baru.waitFor({state:'hidden'});
  await badge('/calon',1).waitFor({state:'hidden'});
  await notif.locator('summary').click();
  Object.assign(surat,{catatan:'Bagian tanda tangan terpotong. Unggah surat lengkap.',status:'perbaiki'});
  Object.assign(foto,{catatan:'Foto kurang terang.',status:'perbaiki'});
  await refresh();await baru.waitFor();
  await info.getByText(/2 berkas Tahap 3/).waitFor();
  await badge('/calon/registrasi',2).waitFor();
  await badge('/calon',2).waitFor();
  await toast.getByText(/Ada berkas yang perlu diperbaiki/).waitFor();
  await tutup();
  await refresh();
  await page.waitForTimeout(200);
  assert.equal(await toast.count(),0);
  await info.getByText(/NIM Anda tetap aktif/).waitFor();
  assert.equal(await info.getByRole('link').count(),2);
  await notif.locator('summary').click();await baru.waitFor({state:'hidden'});
  await notif.locator('summary').click();
  assert(!(await page.evaluate(()=>JSON.stringify(localStorage))).includes('tanda tangan'));
  surat.revisi=id(15);
  await refresh();await baru.waitFor();
  foto.status='sesuai';
  await refresh();await info.getByText(/1 berkas Tahap 3/).waitFor();
  await cek(surat,'registrasi','/calon/registrasi#tahap3-surat_bebas_narkoba');
  Object.assign(p,{status:'diperiksa',hasil_pembiayaan:'menunggu'});
  Object.assign(p.rincian_biaya,{hasil:'menunggu'});
  Object.assign(nim,{aktif:false,terbit:false,ada_pdf:false});
  tables.tagihan=[];tables.registrasi_lanjutan=[];
  tables.status_seleksi_kip_calon_pmb={id:p.id,dicalonkan:true,bisa_unggah:true,portal_cocok:true,nilai_tpa:75,hasil_wawancara:'lulus',prodi_dicalonkan:prodi.nama};
  tables.panduan_kip_calon_pmb={id:p.id,tautan:null,dicalonkan:true,syarat:[kk]};
  Object.assign(kk,{catatan:'Alamat belum terbaca. Tolong unggah ulang PDF yang jelas.',status:'perbaiki'});
  await refresh();await info.getByText(/1 berkas KIP/).waitFor();
  await cek(kk,'kip','/calon/pendaftaran#kip_pasca_kk');
  kk.status='perbaiki';p.mundur_pada='2027-02-02';
  await refresh();await page.locator('.calon-home-hero').getByText('Pendaftaran telah ditutup').waitFor();
  assert.equal(await info.count(),0);
  assert.equal(kirim.length,2);
  Object.assign(p,{status:'diterima',mundur_pada:null,hasil_pembiayaan:'mandiri',rincian_biaya:{kelompok:'reguler',biaya_daftar:0,tagihan_pertama:3500000}});
  const tagihan={jenis:'kuliah_pertama',urutan:1,pembayar:'calon',nominal:3500000,status:'belum_bayar'};
  tables.tagihan=[tagihan,{...tagihan,status:'menunggu'},{...tagihan,kredit_pengalihan:3500000}];
  await refresh();await badge('/calon/tagihan',1).waitFor();
  tables.tagihan=[{...tagihan,status:'lunas'}];
  await refresh();await badge('/calon/tagihan',1).waitFor({state:'hidden'});
  await toast.getByText('Pembayaran registrasi sudah lunas.').waitFor();
  Object.assign(nim,{terbit:true,ada_pdf:true,aktif:false});
  await refresh();await badge('/calon/registrasi',1).waitFor();
  await toast.getByText(/NIM telah terbit/).waitFor();
  await toast.waitFor({state:'hidden',timeout:6500});
  await page.reload();await badge('/calon/registrasi',1).waitFor();
  assert.equal(await toast.count(),0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.deepEqual(errors,[]);
  console.log('PASS',width,'koreksi di Beranda, revisi berulang, catatan, NIM aktif, tautan langsung dan unggah ulang Tahap 3 serta KIP.');
 }finally{await ctx.close()}
}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 try{for(const width of [390,1366,320])await uji(browser,width)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
