// Seluruh autentikasi, profil dan foto disimulasikan pada server lokal.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const origin=new URL(process.env.PMB_QA_URL||'http://127.0.0.1:3387').origin;
assert(['localhost','127.0.0.1'].includes(new URL(origin).hostname));
const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS'};
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=','base64');

async function uji(browser,width){
 const ctx=await browser.newContext({viewport:{width,height:760},isMobile:width<=500,hasTouch:width<=500,reducedMotion:'reduce',serviceWorkers:'block'});
 const user={id:id(1),nama:'Calon Simulasi Pendaftar Universitas Teknologi Digital Indonesia',email:'uji-pendaftar-mahasiswa-baru-yang-panjang@fixture.invalid',peran:'calon',role:'authenticated',aktif:true,aud:'authenticated',factors:[],app_metadata:{},user_metadata:{}};
 const token=[{alg:'HS256',typ:'JWT'},{sub:user.id,aud:'authenticated',role:'authenticated',aal:'aal1',exp:4102444800}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.fixture';
 const session={access_token:token,refresh_token:'fixture-only',expires_at:4102444800,expires_in:86400,token_type:'bearer',user};
 await ctx.addCookies([{name:'sb-rxmbmnpcqvulyivkqtgi-auth-token',value:'base64-'+Buffer.from(JSON.stringify(session)).toString('base64url'),url:origin}]);
 let foto=null,unduhan=0,keluar=0;
 const errors=[];
 await ctx.route('**/*',r=>{
  const req=r.request(),url=new URL(req.url()),path=url.pathname;
  if(url.origin===origin&&!path.startsWith('/api/'))return r.continue();
  if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
  if(path==='/auth/v1/logout'){keluar++;return r.fulfill({status:204,headers})}
  if(path==='/api/berkas'||path.startsWith('/storage/v1/')){
   unduhan++;
   if(path==='/api/berkas'&&req.headers().authorization!=='Bearer '+token)errors.push('Otorisasi foto');
   return r.fulfill({status:200,headers,contentType:'image/png',body:foto==='rusak'?Buffer.from('bukan gambar'):png});
  }
  let data=[];
  if(path==='/auth/v1/user'||path==='/rest/v1/pengguna')data=user;
  if(path==='/rest/v1/berkas_pendaftaran'){
   if(url.searchParams.get('jenis')!=='eq.pas_foto'||url.searchParams.get('pendaftaran.pengguna_id')!=='eq.'+user.id)errors.push('Filter foto');
   if(foto)data=[{id:id(8),pendaftaran_id:id(4),lokasi_berkas:id(1)+(foto==='storage'?'/pas_foto/':'/drive/')+foto}];
  }
  return r.fulfill({status:200,headers,json:data});
 });
 try{
  const page=await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror',e=>errors.push(e.message));
  const btn=page.getByRole('button',{name:'Akun saya',exact:true}),menu=page.getByRole('menu',{name:'Menu akun'});
  const refresh=()=>page.evaluate(()=>window.dispatchEvent(new Event('pmb:perkembangan-calon-berubah')));
  const muat=()=>page.waitForFunction(()=>document.querySelector('button[aria-label="Akun saya"] img')?.naturalWidth>0);
  await page.goto(origin+'/calon/akun');
  await btn.getByText('CI',{exact:true}).waitFor();
  await btn.click();
  await menu.waitFor();
  assert.equal(await menu.getByRole('menuitem').count(),3);
  const box=await menu.boundingBox();
  assert(box.x>=0&&box.x+box.width<=width&&box.y>0&&box.y+box.height<700);
  assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Profil saya');
  if(process.env.PMB_QA_DIR)await page.screenshot({path:process.env.PMB_QA_DIR+'/avatar-'+width+'.png'});
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Pengaturan akun');
  await page.keyboard.press('Escape');
  await menu.waitFor({state:'hidden'});
  assert.equal(await btn.evaluate(el=>document.activeElement===el),true);
  await page.keyboard.press('ArrowUp');
  await menu.waitFor();
  assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Keluar');
  await page.locator('.app-top-brand').focus();
  await menu.waitFor({state:'hidden'});
  await btn.click();
  await menu.getByText('Pengaturan akun').press('Space');
  await page.waitForURL('**/calon/akun#pengaturan');
  assert.equal(await page.getByRole('link',{name:'Atur ulang kata sandi'}).getAttribute('href'),'/lupa-kata-sandi');
  await btn.click();
  await menu.getByText('Profil saya').click();
  await page.waitForURL('**/calon/akun#profil');
  foto='drive';await refresh();await muat();
  const url=await btn.locator('img').getAttribute('src');
  assert(url.startsWith('blob:'));
  assert.equal(await page.locator('#profil img').getAttribute('src'),url);
  await refresh();
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await btn.click();await menu.waitFor();
  await page.keyboard.press('Escape');
  assert.equal(unduhan,1);
  foto='rusak';
  const tunggu=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/berkas');
  await refresh();await tunggu;
  await btn.getByText('CI',{exact:true}).waitFor();
  await page.waitForFunction(()=>document.querySelector('#profil img')===null);
  foto='storage';await refresh();await muat();
  assert.notEqual(await btn.locator('img').getAttribute('src'),url);
  assert.equal(unduhan,3);
  assert(await page.evaluate(()=>[document.documentElement,document.querySelector('.app-page'),document.querySelector('main')].every(el=>el.scrollWidth<=el.clientWidth+1)));
  await btn.click();await menu.getByRole('menuitem',{name:'Keluar'}).click();await page.waitForURL('**/masuk');
  assert.equal(keluar,1);
  assert.deepEqual(errors,[]);
  console.log('PASS',width,'avatar, Drive, Storage, inisial, menu, keyboard, profil, pemulihan sandi, keluar');
 }finally{await ctx.close()}
}
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe'});
 try{for(const width of [1366,390,320])await uji(browser,width)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
