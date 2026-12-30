// Jalankan dengan PMB_QA_URL yang mengarah ke build lokal. Semua data calon disimulasikan.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const origin=new URL(process.env.PMB_QA_URL||'http://127.0.0.1:3387').origin;
assert(['127.0.0.1','localhost'].includes(new URL(origin).hostname));
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS','content-type':'application/json'};

async function periksa(browser,width){
 const ctx=await browser.newContext({viewport:{width,height:800},isMobile:width<500,hasTouch:width<500});
 const user={id:id(1),nama:'Calon Simulasi',email:'calon@fixture.invalid',peran:'calon',role:'authenticated',aktif:true,aud:'authenticated',factors:[],app_metadata:{},user_metadata:{}};
 const token=[{alg:'HS256',typ:'JWT'},{sub:user.id,aud:'authenticated',role:'authenticated',aal:'aal1',exp:4102444800}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.fixture';
 const session={access_token:token,refresh_token:'fixture-only',expires_at:4102444800,expires_in:86400,token_type:'bearer',user};
 await ctx.addCookies([{name:'sb-rxmbmnpcqvulyivkqtgi-auth-token',value:'base64-'+Buffer.from(JSON.stringify(session)).toString('base64url'),url:origin}]);
 const prodi={kode:'SI',nama:'Sistem Informasi',jenjang:'S1'};
 const p={id:id(2),nomor:'QA001',nama:user.nama,asal_sekolah:'SMA Simulasi',kode_prodi:prodi.kode,prodi,status:'diterima',mundur_pada:null,
  hasil_pembiayaan:'lolos',rincian_biaya:{kelompok:'kip',hasil:'lolos',biaya_daftar:0,tagihan_pertama:0,pembayar:'program'}};
 const nim={terbit:false,aktif:false,ada_pdf:false};
 const awal={pendaftaran_id:p.id,jalur_masuk:'non_rpl',jenis_sekolah:'SMA',jurusan_sekolah:'IPA',nisn:'0091234567',nisn_pengganti:false};
 const kip={pendaftaran_id:p.id,nama_ibu_kandung:'Ibu Simulasi',nama_ayah:'Ayah Simulasi',whatsapp_ayah:'+628123456781',whatsapp_ibu:'+628123456782',
  telepon_seluler_ibu:'+628123456783',telepon_seluler_ayah:'+628123456784'};
 const tagihan={id:id(3),pendaftaran_id:p.id,jenis:'kuliah_pertama',urutan:1,nominal:0,status:'lunas',pembayar:'program',rincian:[{kode:'kip',nominal:0}]};
 const tables={
  pengguna:user,program_studi:[prodi],pendaftaran:[p],tagihan:[tagihan],status_nim_pmb:[nim],
  data_awal_pendaftaran:awal,data_kip_pendaftaran:kip,registrasi_lanjutan:null,berkas_tahap3_pmb:[],
  penerbitan_nim_pmb:{email_aktivasi_status:'terkirim',nim:'275120001'},surat_penerimaan_pmb:{id_drive:'simulasi'},status_seleksi_kip_calon_pmb:null
 };
 let permintaanKontak=0;
 await ctx.route('**/*',r=>{
  const req=r.request(),url=new URL(req.url());
  if(url.origin===origin&&!url.pathname.startsWith('/api/'))return r.continue();
  if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
  const table=url.pathname.split('/').at(-1);
  if(table==='data_kip_pendaftaran')permintaanKontak++;
  let result=url.pathname==='/auth/v1/user'?user:Object.hasOwn(tables,table)?tables[table]:[];
  if(table==='program_studi'&&url.searchParams.has('kode'))result=prodi;
  return r.fulfill({status:200,headers,body:JSON.stringify(result)});
 });
 const page=await ctx.newPage(),errors=[];
 page.setDefaultTimeout(10000);
 page.on('pageerror',e=>errors.push(e.message));
 const main=page.locator('main');
 async function cek(label){
  await main.getByRole('heading',{level:1,name:'Registrasi & NIM',exact:true}).waitFor();
  assert.doesNotMatch(await main.innerText(),/Tahap 3/i);
  assert(await page.evaluate(()=>[document.documentElement,document.querySelector('.app-page'),document.querySelector('main')].every(el=>el.scrollWidth<=el.clientWidth+1)),'overflow '+label+' '+width);
  if(process.env.PMB_QA_DIR)await page.screenshot({path:process.env.PMB_QA_DIR+'/registrasi-'+label+'-'+width+'.png'});
 }
 async function fokus(){
  await Promise.all([
   page.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname.endsWith('/rpc/status_nim_pmb')),
   page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  ]);
 }
 async function tanpaForm(){
  assert.equal(await main.locator('form').count(),0);
  assert.doesNotMatch(await main.innerText(),/Kontak KIP|Ibu Simulasi|Ayah Simulasi|62812345678|telah disalin|lengkapi data keluarga/i);
 }
 try{
  await page.goto(origin+'/calon/registrasi');
  await main.getByText(/Menunggu penerbitan NIM/i).first().waitFor();
  await tanpaForm();
  assert.equal(await main.locator('a[href="/calon/tagihan"]').count(),0);
  assert.doesNotMatch(await main.innerText(),/bayar sekarang|lakukan pembayaran|setelah pembayaran|lunasi|periksa tagihan/i);
  await cek('kip-menunggu');

  nim.terbit=true;
  await fokus();
  await main.getByRole('heading',{name:'Bukti NIM sedang disiapkan'}).waitFor();
  await page.locator('.calon-progress-shell').getByText('Bukti NIM sedang disiapkan.',{exact:true}).waitFor();
  await tanpaForm();
  assert.equal(permintaanKontak,0,'Kontak KIP diminta sebelum formulir tersedia');
  await cek('kip-bukti-diproses');
  nim.ada_pdf=true;
  tables.berkas_tahap3_pmb=[{jenis:'kartu_keluarga',nama:'Kartu Keluarga',keterangan:'Unggah semua halaman.',format_berkas:['application/pdf'],wajib:true,berkas_id:null,status:'belum_unggah'}];
  await fokus();
  const nisn=main.locator('form input[aria-describedby="petunjuk-nisn-tahap3"]');
  await nisn.waitFor();
  assert.equal(await nisn.inputValue(),awal.nisn);
  const ayah=main.getByRole('group',{name:'Data ayah',exact:true});
  const ibu=main.getByRole('group',{name:'Data ibu',exact:true});
  const namaAyah=ayah.getByLabel(/^Nama lengkap/);
  assert.equal(await namaAyah.inputValue(),kip.nama_ayah);
  assert.equal(await ibu.getByLabel(/^Nama lengkap/).inputValue(),kip.nama_ibu_kandung);
  assert.equal(await ayah.locator('input[type="tel"]').inputValue(),kip.whatsapp_ayah);
  assert.equal(await ibu.locator('input[type="tel"]').inputValue(),kip.whatsapp_ibu);
  await cek('kip-terbit');
  const lampiran=main.locator('form input[type=file]');
  await lampiran.setInputFiles({name:'uji.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n%%EOF')});
  await namaAyah.fill('Ayah Diperbarui');
  await fokus();
  await page.waitForLoadState('networkidle');
  assert.equal(await namaAyah.inputValue(),'Ayah Diperbarui','Pembaruan status menghapus isian calon');
  assert.equal(await lampiran.evaluate(el=>el.files[0]?.name),'uji.pdf');

  nim.aktif=true;
  tables.registrasi_lanjutan={pendaftaran_id:p.id,kelengkapan_s1_pada:'2027-01-01',nama_ayah:kip.nama_ayah,nama_ibu:kip.nama_ibu_kandung,
   telepon_ayah:kip.whatsapp_ayah,telepon_ibu:kip.whatsapp_ibu,jumlah_saudara_kandung:1};
  await page.reload();
  const lihat=main.getByRole('link',{name:'Lihat NIM',exact:true});
  await lihat.waitFor();
  assert.equal(await lihat.getAttribute('href'),'/calon/nim');
  assert.doesNotMatch(await main.innerText(),/Menunggu penerbitan NIM|Kontak KIP dari Tahap 2|telah disalin|setelah pembayaran|62812345678[1-4]/i);
  await cek('kip-aktif');

  Object.assign(tables.berkas_tahap3_pmb[0],{berkas_id:id(6),status:'perbaiki',catatan:'Unggah halaman kedua.'});
  await page.reload();
  await main.locator('#berkas-tahap3').getByText(/Unggah halaman kedua/).waitFor();
  await main.getByRole('button',{name:'Kirim perbaikan'}).waitFor();
  assert(await lihat.isVisible());
  await cek('kip-perbaikan');

  Object.assign(p,{hasil_pembiayaan:null,rincian_biaya:{biaya_daftar:0,tagihan_pertama:4250000}});
  Object.assign(nim,{terbit:false,aktif:false,ada_pdf:false});
  Object.assign(tagihan,{status:'belum_bayar',nominal:4250000,pembayar:'calon',rincian:[]});
  tables.registrasi_lanjutan=null;
  tables.berkas_tahap3_pmb=[];
  tables.data_kip_pendaftaran=null;
  await page.reload();
  await main.locator('a[href="/calon/tagihan"]').first().waitFor();
  await tanpaForm();
  await cek('reguler-belum-lunas');

  tagihan.status='lunas';
  await fokus();
  await main.getByRole('heading',{name:'Menunggu penerbitan NIM'}).waitFor();
  await tanpaForm();
  assert.equal(await main.locator('a[href="/calon/tagihan"]').count(),0);
  await cek('reguler-menunggu');

  p.status='dikirim';
  tables.tagihan=[];
  tables.surat_penerimaan_pmb=null;
  await page.reload();
  await main.locator('a[href="/calon/pendaftaran"]').first().waitFor();
  await tanpaForm();
  await cek('reguler-belum-diterima');
  Object.assign(p,{status:'diterima',mundur_pada:'2027-01-01'});
  await page.reload();
  await main.getByRole('heading',{name:'Pendaftaran ditutup'}).waitFor();
  await tanpaForm();
  tables.pendaftaran=[];
  await page.reload();
  await main.getByRole('link',{name:'Mulai pendaftaran'}).waitFor();
  await tanpaForm();
  assert.deepEqual(errors,[]);
  console.log('PASS',width,'Registrasi & NIM, KIP menunggu → bukti diproses → terbit → aktif → perbaikan, isian dan berkas terjaga, Reguler, mundur dan belum daftar');
 }finally{await ctx.close()}
}

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
 try{
  for(const width of [1366,390,320])await periksa(browser,width);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
