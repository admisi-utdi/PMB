const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const origin=process.env.PMB_QA_URL||'http://127.0.0.1:3387';
assert(['localhost','127.0.0.1'].includes(new URL(origin).hostname));
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const base={id:id(20),nomor:'QA001',nama:'Calon KIP Simulasi',kode_prodi:'IF',kode_prodi_2:'SI',nilai_tpa:null,
 jadwal_wawancara:null,hasil_wawancara:'belum',bisa_dicalonkan:true,status_portal:'belum',revisi:null,status_prodi:'belum'};
const settings={id:id(50),nama:'PMB Uji',status:'rancangan',tahun_akademik_mulai:2027,semester_masuk:'ganjil',dibuat_pada:'2026-01-01T12:00:00Z'};
const published={...settings,id:id(51),status:'terbit'};
const program=[{kode:'IF',nama:'Informatika',jenjang:'S1'},{kode:'SI',nama:'Sistem Informasi',jenjang:'S1'}];
const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PUT,PATCH,OPTIONS','content-type':'application/json'};
async function contextFor(browser,width,peran){
 const context=await browser.newContext({viewport:{width,height:800},isMobile:width<500,hasTouch:width<500});
 const user={id:id(1),nama:peran==='admin'?'Admin Simulasi':base.nama,email:'kip@fixture.invalid',peran,role:'authenticated',aktif:true,aud:'authenticated',factors:[],app_metadata:{},user_metadata:{}};
 const token=[{alg:'HS256',typ:'JWT'},{sub:user.id,aud:'authenticated',role:'authenticated',aal:'aal1',exp:4102444800}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.fixture';
 const session={access_token:token,refresh_token:'fixture-only',expires_at:4102444800,expires_in:86400,token_type:'bearer',user};
 await context.addCookies([{name:'sb-rxmbmnpcqvulyivkqtgi-auth-token',value:'base64-'+Buffer.from(JSON.stringify(session)).toString('base64url'),url:origin}]);
 return {context,user,token};
}
async function run(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
 try{
 for(const width of [1366,390,320,820]){
  const admin=await contextFor(browser,width,'admin'),calon=await contextFor(browser,width,'calon'),operator=await contextFor(browser,width,'operator');
  const row={...base,status_portal:'cocok',status_prodi:'cocok',nomor_kip:'001122',desil:'Desil 1',kartu_kip:'123ABC',jenis_kip:'reguler',nilai_tpa:97,hasil_wawancara:'lulus',status_pmb:'dikirim',hasil_pembiayaan:'menunggu',revisi:id(29),prodi_dicalonkan:'SI',dicalonkan_pada:'2027-01-01',berkas_siap:true,web1:'IF',web2:'SI'};
  let calls=0,issued=0,set=0,queue=0,stage=5;
  const pages=[];
  for(const {context,user} of [admin,calon,operator]){
   await context.route('https://*.supabase.co/**',async route=>{
    const req=route.request(),url=new URL(req.url()),p=url.pathname;
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
    let result=[];
    if(p==='/auth/v1/user'||p==='/rest/v1/pengguna')result=user;
    if(p==='/rest/v1/konfigurasi_pmb')result=[published];
    if(p==='/rest/v1/program_studi')result=url.searchParams.has('kode')?program[1]:program;
    if(p==='/rest/v1/pendaftaran')result=[{id:row.id,nomor:row.nomor,nama:row.nama,kode_prodi:'SI',status:row.status_pmb,hasil_pembiayaan:row.hasil_pembiayaan,rincian_biaya:{kelompok:'kip',biaya_daftar:0,tagihan_pertama:0,individual:width===820&&stage===8?{cara:'semester'}:undefined},kip:[{pendaftaran_id:row.id}],awal:{jalur_masuk:'non_rpl'}}];
    if(p==='/rest/v1/data_kip_pendaftaran')result=[{pendaftaran_id:row.id,kode_prodi_2:'SI'}];
    if(p==='/rest/v1/tagihan')result=user.peran==='calon'&&row.status_pmb!=='diterima'?[]:[{id:id(7),nominal:0,pembayar:'program',status:'lunas',metode_pelunasan:'voucher_kip',rincian:[{kode:'kip',nama:'Voucher KIP Kuliah (100%)',nominal:0,persen_voucher:100,nominal_voucher:3500000}],jenis:'kuliah_pertama',urutan:1,pendaftaran_id:row.id,pendaftaran:{nomor:row.nomor,nama:row.nama,kode_prodi:'SI',status:row.status_pmb}}];
    if(p==='/rest/v1/tagihan'&&user.peran==='admin'&&width===820&&url.searchParams.get('limit')==='300'){
     if(url.searchParams.get('pembayar')==='eq.program')result.push({...result[0],id:id(500),pendaftaran_id:id(501),pendaftaran:{...result[0].pendaftaran,nomor:'KIP-LAMA',nama:'Calon sebelumnya'}});
     else result.push(...Array.from({length:299},(_,n)=>({id:id(n+100),jenis:'pendaftaran',nominal:0,status:'lunas',pendaftaran_id:id(n+100)})));
    }
    if(p.endsWith('/daftar_pencocokan_kip_pmb'))result={pmb:[row],impor:[]};
    if(p.endsWith('/kuota_kip_pmb'))result=[{kode_prodi:'SI',jenis_kip:'reguler',kuota:1,ditetapkan:set}];
    if(p.endsWith('/status_nim_pmb'))result=[{terbit:stage>=7,ada_pdf:stage>=7,aktif:stage===8}];
    if(p.endsWith('/penerbitan_nim_pmb')&&stage===8)result={nim:'275120001'};
    if(p.endsWith('/surat_penerimaan_pmb'))result=stage>=6?{id_drive:'simulasi'}:null;
    if(p.endsWith('/rekap_pencalonan_kip_pmb')) result=[{...row,status:'ditetapkan'}];
    if(p.endsWith('/tetapkan_seleksi_kip')){set++;Object.assign(row,{ditetapkan_pada:'2027-01-02',revisi:id(34),bisa_dicalonkan:false,hasil_pembiayaan:'lolos'});result=row.revisi}
    if(p.endsWith('/terima_kip_pmb')){
      calls++;assert.deepEqual(req.postDataJSON(),{p_id:row.id,p_revisi:id(34),p_prodi:'SI'});
      if(calls===1)return route.fulfill({status:400,headers:cors,body:JSON.stringify({message:'Data simulasi berubah'})});
      row.status_pmb='diterima';result=null;
    }
    await route.fulfill({status:200,headers:cors,body:JSON.stringify(result)});
   });
   await context.route(origin+'/api/**',async r=>{
     if(r.request().method()==='POST'&&r.request().url().includes('/api/nim'))issued++;
     if(r.request().method()==='POST'&&r.request().url().includes('/api/berkas/rapikan'))queue++;
     await r.fulfill({status:200,headers:cors,body:JSON.stringify({nim:'275120001'})});
   });
   const page=await context.newPage();page.setDefaultTimeout(16000);pages.push(page);
  }
  const [page,user,op]=pages;
  const check=async p=>assert(await p.evaluate(()=>[document.documentElement,document.querySelector('.app-page'),document.querySelector('dialog[open]'),document.querySelector('.kip-antrean-scroll')].every(e=>!e||e.scrollWidth<=e.clientWidth+1)),'overflow '+width);
  try{
   await page.goto(origin+'/admin/kip');
   const btn=page.getByRole('button',{name:/Terima di PMB ·/}),modal=page.getByRole('dialog');
   await page.getByRole('button',{name:'Aksi '+row.nama,exact:true}).click();
   await page.getByRole('menuitem',{name:/Edit seleksi Calon/}).click();
   assert.equal(await btn.count(),0);
   await page.getByLabel('Penetapan '+row.nama).selectOption('ya');
   await page.getByRole('button',{name:/Simpan seleksi/}).click();
   await modal.getByText(/KIP Kuliah menanggung 100% biaya registrasi/).waitFor();
   assert.doesNotMatch(await modal.innerText(),/voucher/i);
   await modal.getByRole('button',{name:'Tetapkan penerima KIP'}).click();
   await btn.waitFor();assert.equal(set,1);assert.equal(calls,0);await check(page);
   await page.getByText(/Biaya registrasi lunas melalui KIP Kuliah/).waitFor();
   assert.doesNotMatch(await page.locator('main').innerText(),/voucher/i);
   assert.equal(queue,0);
   await btn.click();
   await modal.getByText('Sistem Informasi',{exact:true}).waitFor();await check(page);
   await modal.getByText('Lunas · KIP Kuliah (100%)',{exact:true}).waitFor();
   assert.doesNotMatch(await modal.innerText(),/voucher/i);
   await page.keyboard.press('Escape');assert.equal(calls,0);
   await user.goto(origin+'/calon');
   const hero=user.locator('.calon-home-hero');
   const snap=async n=>{
     await check(user);
     await user.locator('.calon-progress-track [aria-current=step]').getByText(String(n),{exact:true}).waitFor();
     const body=await hero.innerText();
     assert.match(body,/Selamat, Calon KIP Simulasi!/);
     assert.match(body,/Program Studi S1 Sistem Informasi, Universitas Teknologi Digital Indonesia/);
     const pembiayaan=hero.locator('dl > div').filter({has: user.getByText('Pembiayaan',{exact:true})});
     assert.equal(await pembiayaan.locator('dd').innerText(),'KIP Kuliah (100%)');
     assert.doesNotMatch(body,/voucher/i);
     const pemberitahuan=await user.locator('.calon-notification-bar').textContent();
     assert.match(pemberitahuan,/ditanggung sepenuhnya oleh KIP Kuliah/);
     assert.doesNotMatch(pemberitahuan,/voucher/i);
     assert.match(body,/LUNAS/);assert.match(body,/Rp0/);
     if(process.env.PMB_QA_DIR)await hero.screenshot({path:process.env.PMB_QA_DIR+'/voucher-hero-'+width+'-'+n+'.png'});
   };
   await hero.getByText('ditetapkan sebagai penerima KIP Kuliah').waitFor();await snap(5);
   assert.match(await hero.innerText(),/menunggu keputusan penerimaan resmi/);
   await user.goto(origin+'/calon/tagihan');
   await user.getByText('Lunas · KIP (Rp0)',{exact:true}).first().waitFor({state:'attached'});
   const tagihanCalon=user.locator('#tagihan');
   assert.match(await tagihanCalon.innerText(),/KIP Kuliah \(100%\).*Rp0/);
   assert.doesNotMatch(await tagihanCalon.innerText(),/voucher/i);
   assert.equal(await user.getByText(/Biaya pendaftaran dapat dibayar sekarang/).count(),0);
   await user.goto(origin+'/calon');
   await hero.getByText('ditetapkan sebagai penerima KIP Kuliah').waitFor();
   await page.getByRole('tab',{name:/Pencalonan/}).click();await btn.click();
   await modal.getByRole('button',{name:'Batal'}).click();assert.equal(calls,0);
   if(width<500)await page.getByRole('tab',{name:'Seleksi',exact:true}).click();
   await btn.click();await modal.getByRole('button',{name:'Terima di PMB'}).click();
   await modal.getByText('Data simulasi berubah').waitFor();assert.equal(calls,1);
   await modal.getByRole('button',{name:'Terima di PMB'}).click();
   await page.waitForURL('**/admin/nim?pendaftaran_id='+row.id);
   await page.locator('dialog[open]').getByText('275120001',{exact:true}).waitFor();
   await page.locator('dialog[open]').getByText('Lunas · KIP (Rp0)').waitFor();await check(page);
   assert.equal(calls,2);assert.equal(issued,0);
   assert.equal(queue,1);
   stage=6;
   if(width!==1366)await user.evaluate(()=>window.dispatchEvent(new Event('focus')));
   await hero.getByText('DITERIMA',{exact:true}).waitFor({timeout:36000});
   await hero.getByText('Unduh surat penerimaan (PDF)').waitFor();await snap(6);
   assert.match(await hero.innerText(),/menunggu penerbitan Nomor Induk Mahasiswa/);
   assert.doesNotMatch(await hero.innerText(),/menunggu keputusan/);
   stage=7;
   await user.evaluate(()=>window.dispatchEvent(new Event('pmb:perkembangan-calon-berubah')));
   await hero.getByText('SEGERA AKTIVASI NIM').waitFor();
   await user.locator('.calon-progress-track [aria-current=step]').getByText('7',{exact:true}).waitFor();
   stage=8;
   await user.evaluate(()=>window.dispatchEvent(new Event('focus')));
   await hero.getByText('NIM aktif').waitFor();
   await user.getByText('275120001').waitFor();
   await user.goto(origin+'/calon/tagihan');
   await user.getByText('Lunas · KIP',{exact:true}).waitFor();await check(user);
   assert.equal(await tagihanCalon.getByRole('link',{name:'Rincian pembiayaan',exact:true}).count(),1);
   assert.equal(await tagihanCalon.getByRole('button').count(),0);
   assert.match(await tagihanCalon.innerText(),/Ditanggung KIP Kuliah Rp 3\.500\.000/);
   assert.doesNotMatch(await tagihanCalon.innerText(),/voucher/i);
   assert.equal(await tagihanCalon.locator('.petunjuk-pembayaran').count(),0);
   await page.goto(origin+'/admin/kip');await page.getByRole('link',{name:'Proses NIM'}).waitFor();assert.equal(await btn.count(),0);
   for(const [petugas,peran] of [[page,'admin'],[op,'operator']]){
     await petugas.goto(origin+'/'+peran+'/tagihan');
     const filter=petugas.getByLabel('Tampilkan');
     const info=petugas.locator('.tagihan-info').first();
     for(const status of ['semua','lunas','kip']){
       await filter.selectOption(status);
       await info.getByText('Lunas · KIP Kuliah (100%)',{exact:true}).waitFor();
       assert.doesNotMatch(await petugas.locator('main').textContent(),/voucher/i);
     }
     assert.deepEqual(await info.locator('dt').allTextContents(),['Biaya registrasi','Ditanggung KIP Kuliah','Kewajiban calon']);
     assert.deepEqual(await info.locator('dd').allTextContents(),['Rp3.500.000','Rp3.500.000','Rp0']);
     assert.equal(await petugas.getByText('Verifikasi manual',{exact:true}).count(),0);
     assert(await info.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
     await check(petugas);
     if(process.env.PMB_QA_DIR)await petugas.screenshot({path:process.env.PMB_QA_DIR+'/tagihan-kip-'+peran+'-'+width+'.png'});
   }
   if(width===820){
     await page.getByText('No. KIP-LAMA').waitFor();
     const [csv]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'Unduh CSV'}).click()]);
     const file=require('node:fs').readFileSync(await csv.path(),'utf8');
     assert.match(file,/nominal_voucher_kip/);
     assert.match(file,/KIP-LAMA.*"voucher_kip","3500000"/);
     assert.equal(file.split('\n').length,3);
   }
   console.log('PASS',width,'penetapan, calon, batal, rekap, galat dan ulang, pratinjau NIM, tagihan');
  }catch(e){console.log('Fail',width,page.url(),(await page.locator('body').innerText()).slice(-750),(await user.locator('body').innerText()).slice(-400));throw e}
  await admin.context.close();await calon.context.close();await operator.context.close();
 }
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
