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
  for(const [width,tarif] of [[1366,'subsidi'],[390,'normal'],[320,'subsidi'],[1280,'normal']]){
   const row={...base,status_pmb:'dikirim',hasil_pembiayaan:'menunggu',status_portal:'cocok',status_prodi:'cocok',
     jenis_kip:'reguler',nilai_tpa:99,hasil_wawancara:'lulus',dicalonkan_pada:'2027-01-01',prodi_dicalonkan:'IF',
     web1:'IF',web2:'SI',berkas_siap:true,revisi:id(21)};
   const calls=[],previews=[];
   const subsidi=width===1366
    ?{paket_id:id(82),biaya_berkala:625000,bulan_awal:1,ipi:0,kemahasiswaan:300000,tagihan_pertama:925000}
    :width===320?{paket_id:id(83),biaya_berkala:500000,bulan_awal:3,ipi:1000000,kemahasiswaan:0,tagihan_pertama:2500000}:null;
   const {context,user}=await contextFor(browser,width,'admin');
   const page=await context.newPage();
   page.setDefaultTimeout(20000);
   const check=async()=>{
    const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.app-page,dialog[open],.kip-antrean-scroll,td[data-label="Penetapan"],button[aria-haspopup="dialog"]')]
       .filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.tagName+': '+e.scrollWidth+' > '+e.clientWidth));
    assert.deepEqual(overflow,[],'Overflow '+width+' '+overflow.join(' '));
   };
   await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),p=url.pathname;
    if(url.origin===origin&&!p.startsWith('/api/'))return route.continue();
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
    let result=[];
    if(p==='/auth/v1/user'||p==='/rest/v1/pengguna')result=user;
    if(p==='/rest/v1/konfigurasi_pmb')result=[published];
    if(p==='/rest/v1/program_studi')result=url.searchParams.has('kode')?program[0]:program;
    if(p==='/rest/v1/data_kip_pendaftaran')result=[{pendaftaran_id:row.id,kode_prodi_2:'SI'}];
    if(p==='/rest/v1/pendaftaran')result=[{id:row.id,nomor:row.nomor,nama:row.nama,kode_prodi:row.kode_prodi,status:row.status_pmb,
     hasil_pembiayaan:row.hasil_pembiayaan,rincian_biaya:{kelompok:row.verifikasi_tarif_kip==='normal'?undefined:'kip',
     biaya_daftar:0,verifikasi_tarif_kip:row.verifikasi_tarif_kip,...(row.biaya_berkala?
      {...subsidi,ipi_awal:subsidi.ipi,pembayar:'calon',satuan_berkala:'bulan',hasil:'tidak_lolos'}:{tagihan_pertama:0})},kip:[{pendaftaran_id:row.id}]}];
    if(p.endsWith('/daftar_pencocokan_kip_pmb'))result={pmb:[row],impor:[]};
    if(p.endsWith('/status_seleksi_kip_calon_pmb'))result=row.verifikasi_tarif_kip?null:{id:row.id,dicalonkan:true,mundur:!!row.mundur_pada};
    if(p.endsWith('/panduan_kip_calon_pmb'))result=null;
    if(p.endsWith('/status_nim_pmb'))result=[{aktif:false,terbit:false}];
    if(p.endsWith('/tetapkan_hasil_paket')){
     calls.push(req.postDataJSON());
     Object.assign(row,{verifikasi_tarif_kip:'menunggu',bisa_dicalonkan:false});
     result=null;
    }
    if(p.endsWith('/pratinjau_subsidi_kip_pmb')){
     previews.push(req.postDataJSON());
     if(width===1280)return route.fulfill({status:400,headers:cors,body:JSON.stringify({message:'Uji pratinjau gagal'})});
     result=subsidi;
    }
    if(p.endsWith('/verifikasi_tarif_kip')){
     calls.push(req.postDataJSON());
     Object.assign(row,{verifikasi_tarif_kip:req.postDataJSON().p_tarif,biaya_berkala:subsidi?.biaya_berkala,hasil_pembiayaan:'tidak_lolos'});
     result=null;
    }
    await route.fulfill({status:200,headers:cors,body:JSON.stringify(result)});
   });
   try{
    await page.goto(origin+'/admin/kip');
    const menu=page.getByRole('button',{name:'Aksi '+row.nama,exact:true});
    await menu.click();
    await page.getByRole('menuitem',{name:/Edit seleksi Calon/}).click();
    await menu.click();
    const tolak=page.getByRole('menuitem',{name:/Tidak lolos ·/}),modal=page.getByRole('dialog');
    await tolak.waitFor();await check();
    await tolak.click();await modal.waitFor();await check();
    await modal.getByRole('button',{name:'Nyatakan tidak lolos'}).click();
    await modal.getByRole('alert').waitFor();
    await page.keyboard.press('Escape');assert.equal(calls.length,0);
    await menu.click();
    await tolak.click();
    await modal.getByRole('textbox').fill('Hasil seleksi tidak memenuhi syarat');
    await modal.getByRole('button',{name:'Nyatakan tidak lolos'}).click();
    const verifikasi=page.getByRole('button',{name:/Verifikasi tarif ·/});
    await verifikasi.waitFor();await check();
    assert.deepEqual(calls,[{p_pendaftaran:row.id,p_hasil:'tidak_lolos',p_paket_tujuan:null,p_catatan:'Hasil seleksi tidak memenuhi syarat'}]);
    assert.equal(previews.length,0);
    await verifikasi.click();await modal.waitFor();
    const label=tarif==='subsidi'?(width===1366?'Rp625.000 per bulan':'Rp500.000 per bulan'):'Mandiri normal';
    if(subsidi){
     const detail=modal.locator('dl[aria-label="Pratinjau subsidi"]');
     await detail.waitFor();
     assert.deepEqual(await detail.locator('dd').allTextContents(),width===1366
      ?['Rp300.000','Rp625.000 × 1 bulan','Rp925.000']:['Rp1.000.000','Rp500.000 × 3 bulan','Rp2.500.000']);
     assert.equal(await modal.locator('option[value="subsidi"]').textContent(),'Subsidi · '+label);
    }else{
     await modal.getByText(/Tarif subsidi belum tersedia/).waitFor();
     assert(await modal.locator('option[value="subsidi"]').evaluate(o=>o.disabled));
     assert.equal(await modal.locator('option[value="normal"]').evaluate(o=>o.disabled),false);
    }
    assert.deepEqual(previews,[{p_pendaftaran:row.id}]);await check();
    await modal.getByRole('button',{name:'Tetapkan tarif'}).click();await modal.getByRole('alert').waitFor();
    assert.equal(calls.length,1);
    await modal.getByRole('combobox').selectOption(tarif);
    await modal.getByRole('textbox').fill('Verifikasi simulasi');
    await modal.getByRole('button',{name:'Tetapkan tarif'}).click();
    await page.getByText(label,{exact:true}).first().waitFor();await check();
    assert.equal(calls.length,2);
    assert.deepEqual(calls[1],{p_pendaftaran:row.id,p_tarif:tarif,p_catatan:'Verifikasi simulasi'});
    await page.goto(origin+'/admin/proses');
    await page.getByText('Non-KIP',{exact:true}).waitFor();
    await page.getByText('Tidak Ditagih',{exact:true}).waitFor();
    user.peran='calon';
    await page.goto(origin+'/calon');
    await page.locator('.calon-home-hero').getByText('Tarif kuliah sudah ditetapkan').waitFor();
    assert((await page.locator('.calon-home-hero').innerText()).includes(label));await check();
    await page.goto(origin+'/calon/tagihan');
    await page.getByText(label,{exact:true}).first().waitFor();
    if(subsidi){
     await page.goto(origin+'/calon/biaya');
     const rincian=page.locator('.paket-rincian');
     await rincian.waitFor();
     const isi=await rincian.innerText();
     assert(isi.includes('SPP '+subsidi.bulan_awal+' bulan'));
     assert(isi.includes('Tagihan kuliah pertama Rp'+subsidi.tagihan_pertama.toLocaleString('id-ID')));
     assert(isi.includes(subsidi.ipi?'IPI satu kali':'Dana kemahasiswaan'));
     await check();
    }
    await page.goto(origin+'/calon');
    await page.locator('.calon-home-hero').getByText('Tarif kuliah sudah ditetapkan').waitFor();
    row.verifikasi_tarif_kip='menunggu';row.hasil_pembiayaan='menunggu';
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await page.locator('.calon-home-hero').getByText('Menunggu verifikasi tarif').waitFor();
    assert.doesNotMatch(await page.locator('.calon-home-hero').innerText(),/sudah dicalonkan|jadwal TPA/i);
    await page.goto(origin+'/calon/pendaftaran');
    await page.getByText(/KIP tidak lolos · menunggu penetapan tarif/i).first().waitFor();
    assert.equal(await page.locator('#seleksi-kip').count(),0);
    await page.goto(origin+'/calon/tagihan');
    await page.getByText(/Anda tidak lolos KIP/).waitFor();
    assert.doesNotMatch(await page.locator('main').innerText(),/menunggu hasil seleksi/i);
    row.verifikasi_tarif_kip=null;row.mundur_pada='2027-01-02';
    await page.goto(origin+'/calon/pendaftaran');
    await page.getByText('Mundur dari KIP',{exact:true}).first().waitFor();
    await page.getByText(/Pencalonan KIP ditutup/).waitFor();
    assert.equal(await page.locator('#seleksi-kip input[type=file]').count(),0);
    await page.goto(origin+'/calon');
    await page.locator('.calon-home-hero').getByText('Pengunduran diri dari KIP tercatat').waitFor();
    assert.doesNotMatch(await page.locator('.calon-home-hero').innerText(),/sudah dicalonkan|jadwal TPA/i);
    console.log('OK '+width+' px · Tidak lolos, '+tarif+', Ringkasan, Beranda dan mundur KIP');
   }catch(e){
    console.error((await page.locator('body').innerText()).slice(-1000));throw e;
   }finally{await context.close()}
  }
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
