// Uji build lokal. Semua data, termasuk tema aktif landing page, berasal dari respons tiruan.
const assert=require('node:assert/strict');
const {mkdirSync}=require('node:fs');
const {join}=require('node:path');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const origin=new URL(process.env.PMB_QA_URL||'http://127.0.0.1:3387').origin;
assert(['localhost','127.0.0.1'].includes(new URL(origin).hostname));
const output=process.env.PMB_QA_DIR;
const tema=['nordic-blue','utdi','fresh-digital','hut-ri','ramadan','dies-natalis','akhir-tahun','festive-lilac','heritage-clay',
 'crimson-candy','aqua-splash-coral','burgundy-lime'];
const cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*','content-type':'application/json'};
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
const contoh={
 tahun:2027,daftar_tahun:[2027,2026],daftar_gelombang:['Gelombang 1','Gelombang 2'],jumlah:3,
 tahap:{pemeriksaan:0,pembayaran:0,nim:0,selesai:3,ditolak:0},
 rekap:{non_rpl:3,rpl:0,pagi:3,karyawan:0,tanpa_kelas:0,kip:1,non_kip:2},
 sebaran:[{provinsi:'DI Yogyakarta',kabupaten:'Kab. Sleman',sekolah:'SMA Uji A',jumlah:2,aktif:2},{provinsi:'Aceh',kabupaten:'Kota Banda Aceh',sekolah:'SMK Uji B',jumlah:1,aktif:1}],
 prodi:[['BD','Bisnis Digital'],['IF','Informatika'],['MR','Manajemen Ritel'],['SI','Sistem Informasi'],['TK','Teknik Komputer'],['TI','Teknologi Informasi']]
  .map(([kode_prodi,nama],i)=>({kode_prodi,nama,jenjang:i===5?'S2':'S1',pendaftar:[0,1,1,0,1,0][i],aktif:[0,1,1,0,1,0][i],target:null,revisi:null})),
};

async function cek(browser,theme,width,height,mfa=false){
 const ctx=await browser.newContext({viewport:{width,height},isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce',serviceWorkers:'block'});
 try{
  const user={id:id(1),peran:'admin',nama:'admisi',email:'qa@fixture.invalid',role:'authenticated',aktif:true,aud:'authenticated',
   factors:mfa?[{id:id(2),factor_type:'totp',status:'verified'}]:[],app_metadata:{},user_metadata:{}};
  const session={access_token:encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:user.id,aud:'authenticated',role:'authenticated',aal:mfa?'aal2':'aal1',exp:4102444800})+'.fixture',
   refresh_token:'fixture-only',expires_at:4102444800,expires_in:86400,token_type:'bearer',user};
  await ctx.addCookies([{name:'sb-rxmbmnpcqvulyivkqtgi-auth-token',value:'base64-'+encode(session),url:origin}]);
  let temaDiminta=false;
  await ctx.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url()),p=url.pathname.split('/').at(-1);
   if(url.origin===origin&&!url.pathname.startsWith('/api/'))return route.continue();
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
   let value=[];
   if(p==='user'||p==='pengguna')value=user;
   if(p==='dashboard_admin_sekolah')value=contoh;
   if(p==='tema_tampilan_pmb'){temaDiminta=true;value={tema:theme}}
   return route.fulfill({status:200,headers:cors,body:JSON.stringify(value)});
  });
  const page=await ctx.newPage(),errors=[];
  page.setDefaultTimeout(10000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/admin/dashboard');
  const main=page.locator('.app-page main');
  await main.getByText('3 pendaftar',{exact:true}).first().waitFor();
  await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
  assert(temaDiminta,'Tema aktif landing page harus dimuat otomatis');
  const peringatan=page.getByText(/Verifikasi dua langkah belum aktif/i);
  assert.equal(await peringatan.count(),mfa?0:1,'Peringatan keamanan sesuai status MFA');
  if(!mfa)assert(await peringatan.isVisible());
  assert(await main.getByRole('button',{name:'Filter tampilan'}).isVisible());
  assert(await main.getByRole('button',{name:/Muat ulang/i}).isVisible());
  assert.equal(await main.getByText('Belum diatur',{exact:true}).count(),6);
  const kartu=main.getByRole('navigation',{name:'Ringkasan proses'});
  const warnaKartu=key=>kartu.locator('a[href*="tahap='+key+'"]').evaluate(el=>getComputedStyle(el).backgroundColor);
  const aktif=await warnaKartu('selesai');
  assert.notEqual(aktif,await warnaKartu('pemeriksaan'),'Kartu NIM aktif dibedakan');
  const peta=main.getByRole('img',{name:/Sebaran pendaftar/});
  const daftar=main.getByRole('list',{name:'Jumlah pendaftar menurut provinsi'});
  const warna=[];
  for(const nama of ['Aceh','Daerah Istimewa Yogyakarta']){
   const area=await peta.locator('path[data-provinsi="'+nama+'"]').evaluate(el=>getComputedStyle(el).fill);
   const swatch=await daftar.getByRole('button',{name:new RegExp(nama)}).locator('[data-swatch]').evaluate(el=>getComputedStyle(el).backgroundColor);
   assert.equal(swatch,area,'Legenda tidak sesuai peta '+nama);
   warna.push(area);
  }
  assert.notEqual(warna[0],warna[1],'Intensitas peta harus mengikuti jumlah pendaftar');
  const hasil=await main.evaluate(async el=>{
   await document.fonts.ready;
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   const wadah=[el,document.documentElement,el.closest('.app-page'),...el.querySelectorAll('.v2-scroll,section,nav')];
   return {
    lebar:window.innerWidth,
    melebar:wadah.filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className),
    utama:getComputedStyle(el).getPropertyValue('--color-primary').trim(),
   };
  });
  assert.equal(hasil.lebar,width,'Skala viewport');
  assert.deepEqual(hasil.melebar,[],'Lebar melebihi viewport '+theme+' '+width+' '+hasil.melebar.join(', '));
  assert(hasil.utama);
  if(width>=1280){
   const awal=await main.locator('tbody tr').first().boundingBox();
   assert(awal.height>=34,'Baris target harus diberi ruang baca di laptop');
  }
  if(output&&!mfa)await page.screenshot({animations:'disabled',path:join(output,'tema-'+theme+'-'+width+'.png'),fullPage:true});
  if(theme==='nordic-blue'){
   const filter=main.getByRole('button',{name:'Filter tampilan',exact:true});
   const pilih=main.getByRole('group',{name:'Bagian dashboard'});
   const target=main.getByText('Capaian target per program studi',{exact:true});
   await filter.click();
   await pilih.getByRole('button',{name:'Capaian target',exact:true}).click();
   assert(await target.isVisible()&&!await peta.isVisible());
   await pilih.getByRole('button',{name:'Sebaran dan rekap',exact:true}).click();
   assert(await peta.isVisible()&&!await target.isVisible());
   await pilih.getByRole('button',{name:'Semua bagian',exact:true}).click();
   await filter.click();
   assert(await peta.isVisible()&&await target.isVisible());
   const baca=page.waitForRequest(req=>req.url().endsWith('/rpc/dashboard_admin_sekolah')&&req.method()==='POST');
   await main.getByRole('button',{name:'Muat ulang'}).click();
   await baca;
   await target.waitFor();
  }
  if(!mfa&&theme==='utdi'&&width===1366){
   await page.goto(origin+'/admin/akun');
   await main.getByRole('heading',{name:'Akun saya'}).waitFor();
   assert.equal(await peringatan.count(),0,'Banner baru terbatas di Dashboard');
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',theme,width,'MFA',mfa?'aktif':'belum aktif','· kartu, legenda, target, filter dan lebar layar');
  return {utama:hasil.utama,aktif,peta:warna[1]};
 }finally{await ctx.close()}
}

(async()=>{
 if(output)mkdirSync(output,{recursive:true});
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{
  const hasil=[];
  for(const [i,theme] of tema.entries()){
   const [width,height]=i%2?[1366,768]:[1280,720];
   hasil.push(await cek(browser,theme,width,height));
  }
  for(const key of ['utama','aktif','peta'])assert(new Set(hasil.map(v=>v[key])).size>1,'Warna '+key+' harus mengikuti tema');
  await cek(browser,'nordic-blue',390,844);
  await cek(browser,'utdi',320,720);
  await cek(browser,'ramadan',1366,768,true);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
