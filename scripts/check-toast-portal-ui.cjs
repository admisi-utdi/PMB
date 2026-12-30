// Sesi lokal dan data tiruan. Tidak membaca clipboard atau memproses pembayaran asli.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const origin=new URL(process.env.PMB_QA_URL||'http://127.0.0.1:3387').origin;
assert(['127.0.0.1','localhost'].includes(new URL(origin).hostname));
const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*','content-type':'application/json'};
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');

async function cek(browser,peran,width){
 const user={id:id(1),peran,nama:'Petugas uji',email:'qa@fixture.invalid',role:'authenticated',aktif:true,aud:'authenticated',factors:[],app_metadata:{},user_metadata:{}};
 const session={access_token:encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:user.id,aud:'authenticated',role:'authenticated',aal:'aal1',exp:4102444800})+'.fixture',
  refresh_token:'fixture-only',expires_at:4102444800,expires_in:86400,token_type:'bearer',user};
 const ctx=await browser.newContext({viewport:{width,height:800},isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce',serviceWorkers:'block'});
 try{
  await ctx.addCookies([{name:'sb-rxmbmnpcqvulyivkqtgi-auth-token',value:'base64-'+encode(session),url:origin}]);
  await ctx.addInitScript(()=>{
   // Selesaikan dua permintaan asinkron dalam urutan yang dapat diuji.
   window.pending=[];
   Object.defineProperty(navigator,'clipboard',{value:{writeText:()=>new Promise((resolve,reject)=>window.pending.push({resolve,reject}))}});
  });
  const errors=[];
  await ctx.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url()),p=url.pathname.split('/').at(-1);
   if(url.origin===origin&&!url.pathname.startsWith('/api/'))return route.continue();
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   let value=[];
   if(p==='user'||p==='pengguna')value=user;
   if(p==='tagihan')value=[{id:id(32),pendaftaran_id:id(30),jenis:'pendaftaran',urutan:1,nominal:100000,status:'belum_bayar',
    pembayar:'calon',pendaftaran:{nomor:'QA-001',nama:'Calon Uji',kode_prodi:'SI',status:'dikirim'},jatuh_tempo:'2027-01-05'}];
   if(p==='verifikasi_pembayaran_manual_pmb')errors.push('Tidak seharusnya menyimpan pembayaran.');
   return route.fulfill({status:200,headers,body:JSON.stringify(value)});
  });
  const page=await ctx.newPage();
  page.setDefaultTimeout(8500);
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/'+peran+'/tagihan');
  const aksi=page.getByRole('button',{name:/^Aksi Biaya daftar · QA-001/});
  const toast=page.locator('[aria-live="polite"] [data-jenis]');
  const dialog=page.locator('dialog[open]');
  const pilih=async name=>{
   await aksi.click();
   await page.getByRole('menuitem',{name,exact:true}).click();
  };
  await pilih('Verifikasi manual');
  await page.getByLabel('Referensi dari Keuangan *',{exact:true}).fill('QA-1234');
  await page.getByLabel('Nama petugas Keuangan yang mengonfirmasi *',{exact:true}).fill('Petugas simulasi');
  await page.getByLabel('Alasan pembayaran dinyatakan sah *').fill('Simulasi buka dan tutup modal');
  for(let i=0;i<3;i++)await pilih('Salin JSON');
  const konfirmasi=page.getByRole('button',{name:'Tandai biaya daftar lunas',exact:true});
  await konfirmasi.click();
  await dialog.waitFor();
  await page.evaluate(()=>{
   const [satu,dua,tiga]=window.pending;
   satu.resolve();dua.resolve();tiga.reject(new Error('uji'));
  });
  // Antrean harus bertahan lebih lama daripada waktu tampil normal.
  await page.waitForTimeout(5200);
  assert.equal(await toast.count(),0);
  await dialog.getByRole('button',{name:'Batal'}).click();
  await toast.getByText('Data tagihan disalin.').waitFor();
  assert.equal(await toast.count(),1);
  assert.equal(await toast.getAttribute('data-jenis'),'sukses');
  assert(await toast.evaluate(t=>t.getBoundingClientRect().left>=0&&t.getBoundingClientRect().right<=innerWidth));
  if(width>=1024){
   const csv=await page.getByRole('button',{name:'Unduh CSV'}).boundingBox();
   assert((await toast.boundingBox()).y>csv.y+csv.height,'Toast menutup aksi ekspor');
  }
  if(process.env.PMB_QA_DIR)await page.screenshot({path:process.env.PMB_QA_DIR+'/toast-'+peran+'-'+width+'.png'});
  // Buka kembali saat toast terlihat, lalu gantikan modal dengan Orbit Dot.
  await konfirmasi.click();
  await dialog.waitFor();
  await toast.waitFor({state:'detached'});
  await page.evaluate(()=>{
   const el=document.createElement('div');el.className='orbit-dot-backdrop';el.id='orbit-uji';document.body.append(el);
   document.querySelector('dialog[open] button:not(.v2-primary)').click();
  });
  await dialog.waitFor({state:'detached'});
  await page.waitForTimeout(200);
  assert.equal(await toast.count(),0);
  await page.locator('#orbit-uji').evaluate(el=>el.remove());
  await toast.getByText('Data tagihan disalin.').waitFor();
  const tutup=toast.getByRole('button',{name:'Tutup notifikasi'});
  await tutup.click();
  await toast.getByText('Browser tidak mengizinkan salin otomatis.').waitFor();
  assert.equal(await toast.getAttribute('data-jenis'),'galat');
  await aksi.click();
  await toast.waitFor({state:'detached'});
  await page.keyboard.press('Escape');
  await toast.waitFor();
  await page.evaluate(()=>{
   const el=document.createElement('div');el.id='panel-uji';
   el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');document.body.append(el);
  });
  await toast.waitFor({state:'detached'});
  await page.locator('#panel-uji').evaluate(el=>el.hidden=true);
  await toast.waitFor();
  await tutup.click();
  await toast.waitFor({state:'detached'});
  assert.deepEqual(errors,[]);
  console.log('PASS',peran,width,'antrean toast, deduplikasi, jeda dialog, Orbit Dot, menu dan tutup manual.');
 }finally{await ctx.close()}
}

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
 try{for(const [role,width] of [['operator',390],['admin',1366]])await cek(browser,role,width)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
