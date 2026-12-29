const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const origin=process.env.PMB_QA_URL||'http://127.0.0.1:3325',base='https://rxmbmnpcqvulyivkqtgi.supabase.co',id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const jwt=who=>Buffer.from('{"alg":"HS256","typ":"JWT"}').toString('base64url')+'.'+Buffer.from(JSON.stringify({sub:who,aud:'authenticated',role:'authenticated',aal:'aal1',exp:4102444800})).toString('base64url')+'.fixture';
async function setup(browser,width,role='admin',invalid=false){
 const ctx=await browser.newContext({viewport:{width,height:900},isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce'});
 const user={id:id(91),email:'admin@fixture.invalid',user_metadata:{},app_metadata:{},aud:'authenticated',created_at:'2026-01-01'};
 const calonUser={...user,id:id(92),email:'calon@fixture.invalid'},session=u=>({access_token:jwt(u.id),refresh_token:'fixture',expires_at:4102444800,expires_in:86400,token_type:'bearer',user:u});
 if(role)await ctx.addCookies([{name:'sb-rxmbmnpcqvulyivkqtgi-auth-token',value:'base64-'+Buffer.from(JSON.stringify(session(user))).toString('base64url'),url:origin}]);
 await ctx.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.__copied=value}}}));
 let logs=[],verified=0,changed=0;const requests=[];
 const names=['Calon Bayar','Calon Periksa','Calon Proses NIM','Calon Selesai','Calon Ditolak','Calon Aktivasi'];
 const daftar=names.map((nama,i)=>({id:id(i+1),nomor:'270000'+(i+1),nama,telepon:'+628123456789',asal_sekolah:'SMA Uji',kode_prodi:'IF',status:i===4?'ditolak':[2,3,5].includes(i)?'diterima':'dikirim',dikirim_pada:'2026-12-29T01:00:00Z',mundur_pada:null,hasil_pembiayaan:'langsung',rincian_biaya:{biaya_daftar:100000,tagihan_pertama:3500000}}));
 const tagihan=daftar.flatMap((p,i)=>[{pendaftaran_id:p.id,jenis:'pendaftaran',urutan:1,status:i===0?'belum_bayar':'lunas',pembayar:'calon',nominal:100000,aktif:true},...([2,3,5].includes(i)?[{pendaftaran_id:p.id,jenis:'kuliah_pertama',urutan:1,status:'lunas',pembayar:'calon',nominal:3500000,aktif:true}]:[])]).concat([{pendaftaran_id:id(3),jenis:'kuliah_pertama',status:'belum_bayar',pembayar:'calon',nominal:4250000,aktif:false}]);
 const send=(r,value,status=200)=>r.fulfill({status,contentType:'application/json',body:JSON.stringify(value)});
 await ctx.route(base+'/**',async r=>{
  const req=r.request(),url=new URL(req.url()),name=url.pathname.split('/').at(-1);requests.push({url:req.url(),method:req.method(),body:req.postData()});
  if(req.method()==='OPTIONS')return r.fulfill({status:204,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT,OPTIONS'}});
  if(url.pathname.includes('/auth/')){
   if(name==='verify'){verified++;if(invalid)return send(r,{error_code:'otp_expired',msg:'Expired'},403);assert.equal(req.postDataJSON().type,'recovery');return send(r,session(calonUser))}
   if(name==='user'&&req.method()==='PUT'){changed++;assert(req.postDataJSON().password);return send(r,calonUser)}
   return send(r,role?user:calonUser);
  }
  if(url.pathname.includes('/rpc/')){
   if(name==='sesi_petugas_aman_pmb')return send(r,true);
   if(name==='daftar_pengguna_pmb')return send(r,{pengguna:[{id:id(92),nama:'Calon Uji Reset',email:'calon@fixture.invalid',peran:'calon',aktif:true,terkonfirmasi:true}],total:1});
   if(name==='badge_menu_petugas_pmb')return send(r,{pendaftar:0,pembayaran:0});
   return send(r,[]);
  }
  const tables={pengguna:[{id:user.id,nama:'Admin Uji',peran:role||'calon',aktif:true}],pendaftaran:daftar,program_studi:[{kode:'IF',nama:'Informatika',jenjang:'S1'}],tagihan:url.searchParams.get('aktif')==='eq.true'?tagihan.filter(t=>t.aktif):tagihan,penerbitan_nim_pmb:[{pendaftaran_id:id(4),status_nim:'berlaku',diaktivasi_pada:'2026-12-29T03:00:00Z',id_drive:'fixture'},{pendaftaran_id:id(6),status_nim:'berlaku',diaktivasi_pada:null,id_drive:'fixture'}],data_awal_pendaftaran:daftar.map(p=>({pendaftaran_id:p.id,email:'calon@fixture.invalid'})),riwayat_akses_pengguna:[],riwayat_reset_sandi_pmb:logs};
  let value=tables[name]??[];if(req.headers().accept?.includes('vnd.pgrst.object'))value=value[0]??null;return send(r,value);
 });
 await ctx.route(origin+'/api/admin/reset-sandi',async r=>{
  const d=r.request().postDataJSON();assert.equal(d.id,id(92));assert.equal(d.konfirmasi,true);assert(d.alasan.length>=5);
  logs.unshift({id:id(200+logs.length),admin_id:id(91),metode:d.metode,status:d.metode==='email'?'terkirim':'dibuat',alasan:d.alasan,waktu:'2026-12-29T04:00:00Z'});
  return send(r,{pesan:d.metode==='email'?'Email reset terkirim.':'Tautan siap disalin.',...(d.metode==='tautan'?{tautan:origin+'/atur-ulang-sandi#token_hash=FIXTURE_TOKEN&type=recovery'}:{})});
 });
 const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);return {ctx,page,errors,requests,counts:()=>({verified,changed})};
}
(async()=>{const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});try{
 for(const width of [390,1440]){
  for(const role of ['admin','operator']){
   const {ctx,page,errors,requests}=await setup(browser,width,role);await page.goto(origin+(role==='admin'?'/admin/proses':'/operator'));const groups=page.getByRole('group',{name:'Status penyelesaian'});await groups.waitFor();
   const rows=page.locator('table.proses-pmb-table tbody>tr');assert.equal(await rows.count(),4);assert.equal(await rows.filter({hasText:'Calon Selesai'}).count(),0);assert.equal(await rows.filter({hasText:'Calon Ditolak'}).count(),0);
   assert(requests.some(r=>r.url.includes('/tagihan?')&&new URL(r.url).searchParams.get('aktif')==='eq.true'));
   assert.equal(await rows.filter({hasText:'Calon Proses NIM'}).getByRole('link',{name:'Proses NIM',exact:true}).getAttribute('href'),`/${role}/nim?pendaftaran_id=${id(3)}`);
   await groups.getByRole('button',{name:/^Selesai/}).click();assert.equal(await rows.count(),1);await rows.getByText('Aktif · Selesai',{exact:true}).waitFor();await groups.getByRole('button',{name:/^Ditolak/}).click();assert.equal(await rows.count(),1);await rows.getByText('Calon Ditolak',{exact:true}).waitFor();await groups.getByRole('button',{name:/^Semua/}).click();assert.equal(await rows.count(),6);
   await page.getByRole('combobox',{name:'Tahap',exact:true}).selectOption('nim');assert.equal(await rows.count(),2);assert.equal(await groups.getByRole('button',{name:/^Belum selesai/}).getAttribute('aria-pressed'),'true');await groups.getByRole('button',{name:/^Belum selesai/}).click();await page.getByRole('textbox',{name:'Cari pendaftar'}).fill('Periksa');assert.equal(await rows.count(),1);await page.getByRole('textbox',{name:'Cari pendaftar'}).fill('');assert.equal(await rows.count(),4);
   assert.equal(await page.getByRole('link',{name:'Tambah pendaftar',exact:true}).count(),role==='admin'?1:0);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(errors,[]);
   if(role==='admin')await page.screenshot({path:`tmp-proses-${width}.png`,fullPage:true});await ctx.close();
  }
  const {ctx,page,errors}=await setup(browser,width);await page.goto(origin+'/admin/pengguna');await page.getByRole('button',{name:'Atur akses',exact:true}).click();const reset=page.getByRole('region',{name:'Pemulihan sandi calon'});await reset.waitFor();assert(await reset.getByRole('button',{name:'Buat tautan reset'}).isDisabled());await reset.getByRole('textbox',{name:'Alasan reset sandi'}).fill('Calon lupa sandi, identitas diperiksa');await reset.getByRole('checkbox').check();await reset.getByRole('button',{name:'Buat tautan reset'}).click();const link=reset.getByRole('textbox',{name:'Tautan reset sandi'});await link.waitFor();assert((await link.inputValue()).includes('#token_hash='));assert.equal(await reset.locator('a[href*="token_hash"]').count(),0);await reset.getByRole('button',{name:'Salin tautan reset'}).click();await page.waitForFunction(()=>window.__copied?.includes('FIXTURE_TOKEN'));await reset.getByRole('button',{name:'Sembunyikan tautan'}).click();assert.equal(await link.count(),0);await reset.getByRole('checkbox').check();await reset.getByRole('button',{name:'Kirim email reset'}).click();await reset.getByText('Email reset terkirim.',{exact:true}).waitFor();await reset.getByText('Riwayat permintaan reset (2)',{exact:true}).click();await reset.getByText('Email · Terkirim',{exact:true}).waitFor();await reset.scrollIntoViewIfNeeded();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(errors,[]);await page.screenshot({path:`tmp-reset-${width}.png`});await ctx.close();
  for(const invalid of [false,true]){
   const {ctx,page,counts,errors,requests}=await setup(browser,width,invalid?'admin':null,invalid);await page.goto(origin+'/atur-ulang-sandi#token_hash=FIXTURE_TOKEN&type=recovery');
   if(invalid){await page.getByText('Tautan pemulihan tidak valid atau sudah kedaluwarsa.',{exact:true}).waitFor();assert.equal(await page.locator('input[autocomplete=new-password]').count(),0)}
   else{const fields=page.locator('input[autocomplete=new-password]');await fields.first().waitFor();await fields.nth(0).fill('AmanBaru!123');await fields.nth(1).fill('AmanBaru!123');await page.getByRole('button',{name:'Simpan kata sandi baru →',exact:true}).click();await page.getByRole('heading',{name:'Berhasil diubah',exact:true}).waitFor();assert.equal(counts().changed,1)}
   assert.equal(counts().verified,1);assert.equal(new URL(page.url()).hash,'');assert(!requests.some(r=>r.url.includes('FIXTURE_TOKEN')));assert.deepEqual(errors,[]);await ctx.close();
  }
  console.log(width,'PASS Admin/Operator pending-completed groups, stage/search/routes, active bills, Admin reset copy/email/audit, cross-browser recovery and expired link with existing session, no page errors/overflow.');
 }
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
