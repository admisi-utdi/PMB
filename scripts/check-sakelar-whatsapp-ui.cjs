// Hanya build lokal dengan sesi uji. Seluruh permintaan API dicegat.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const origin=new URL(process.env.PMB_QA_URL||'http://127.0.0.1:3388').origin;
assert(['127.0.0.1','localhost'].includes(new URL(origin).hostname));
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const encode=data=>Buffer.from(JSON.stringify(data)).toString('base64url');
const user={id:id(9),email:'admin@fixture.invalid',user_metadata:{},app_metadata:{},aud:'authenticated',created_at:'2026-01-01'};
const session={access_token:encode({alg:'HS256',typ:'JWT'})+'.'+encode({sub:user.id,aud:'authenticated',role:'authenticated',aal:'aal1',exp:4102444800})+'.fixture',
 refresh_token:'fixture',expires_at:4102444800,expires_in:86400,token_type:'bearer',user};
async function tes(browser,width){
 const ctx=await browser.newContext({viewport:{width,height:900},isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce'});
 let data={aktif:false,revisi:id(1),diubah_pada:'2026-12-30T02:30:00Z'},simpan=0;
 await ctx.addCookies([{name:'sb-rxmbmnpcqvulyivkqtgi-auth-token',value:'base64-'+encode(session),url:origin}]);
 await ctx.route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url()),nama=url.pathname.split('/').at(-1);
  const send=body=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(body)});
  if(req.method()==='OPTIONS')return r.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT,PATCH,OPTIONS'}});
  if(url.origin===origin&&!url.pathname.startsWith('/api/'))return r.continue();
  if(url.pathname.includes('/auth/'))return send(user);
  if(nama==='sesi_petugas_aman_pmb')return send(true);
  if(nama==='badge_menu_petugas_pmb')return send({pendaftar:0,pembayaran:0});
  if(nama==='daftar')return send({viaServer:true,tersedia:data.aktif});
  if(nama==='kode_negara_whatsapp')return send([{kode:'ID',nama:'Indonesia',awalan:'+62'}]);
  if(nama==='buat_tantangan_akun_pmb')return send({id:id(90),angka_1:1,angka_2:2});
  const row=d=>send(req.headers().accept?.includes('vnd.pgrst.object')?d:[d]);
  if(nama==='pengguna')return row({id:user.id,nama:'Admin Uji',peran:'admin',aktif:true});
  if(nama==='pengaturan_whatsapp_pmb'){
   if(req.method()==='PATCH'){
    assert.equal(url.searchParams.get('id'),'eq.1');
    if(url.searchParams.get('revisi')!=='eq.'+data.revisi)return send([]);
    assert.deepEqual(req.postDataJSON(),{aktif:!data.aktif});
    data={...data,aktif:!data.aktif,revisi:id(2+simpan++)};
   }
   return row(data);
  }
  return send([]);
 });
 try{
  const page=await ctx.newPage();
  page.setDefaultTimeout(12000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/admin/whatsapp');
  const sw=page.getByRole('switch',{name:'Pengiriman WhatsApp otomatis'});
  const status=async aktif=>{await page.getByRole('switch',{checked:aktif}).waitFor();assert.equal((await sw.innerText()).trim(),aktif?'ON':'OFF')};
  await status(false);
  assert(await page.locator('main.v2-main').evaluate(m=>m.scrollWidth<=m.clientWidth+1));
  if(process.env.PMB_QA_DIR)await page.screenshot({path:process.env.PMB_QA_DIR+'/sakelar-wa-'+width+'.png'});
  await sw.click();await page.getByRole('dialog').getByRole('button',{name:'Batal'}).click();
  await status(false);assert.equal(simpan,0);
  const aktifkan=async()=>{
   await sw.click();
   const dialog=page.getByRole('dialog');
   await dialog.getByText(/Meta dapat mengenakan biaya/).waitFor();
   await dialog.getByRole('button',{name:'Aktifkan WhatsApp'}).click();
  };
  await aktifkan();await status(true);
  await page.reload();await status(true);
  await sw.click();await status(false);assert.equal(simpan,2);
  data.revisi=id(99);
  await aktifkan();
  await page.getByText(/Pengaturan telah berubah/).waitFor();
  await page.getByRole('button',{name:'Muat ulang',exact:true}).click();await status(false);
  await ctx.clearCookies();
  for(const aktif of [false,true]){
   data.aktif=aktif;
   const dimuat=page.waitForResponse(r=>r.url()===origin+'/api/akun/daftar');
   await page.goto(origin+'/buat-akun');
   await dimuat;
   await page.getByRole('button',{name:aktif?/Buat akun dan kirim kode email & WA/:/Buat akun dan kirim kode email →/}).waitFor();
  }
  assert.equal(simpan,2);assert.deepEqual(errors,[]);
  console.log('PASS',width,'Sakelar OFF, batal, konfirmasi ON, muat ulang, OFF, konflik tab lama, label verifikasi email dan WA.');
 }finally{await ctx.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 try{for(const width of [1366,390,320])await tes(browser,width)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
