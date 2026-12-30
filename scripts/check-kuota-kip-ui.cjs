const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const origin=process.env.PMB_QA_URL||'http://127.0.0.1:3387';
assert(['127.0.0.1','localhost'].includes(new URL(origin).hostname));
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS','content-type':'application/json'};
const program=[['BD','Bisnis Digital'],['IF','Informatika'],['MR','Manajemen Ritel'],['SI','Sistem Informasi'],['TK','Teknik Komputer']].map(([kode,nama])=>({kode,nama,jenjang:'S1'}));
const admin={id:id(1),peran:'admin',nama:'Admin Uji',email:'qa@fixture.invalid',role:'authenticated',aktif:true,aud:'authenticated',factors:[],app_metadata:{},user_metadata:{}};
const session={access_token:[{alg:'HS256',typ:'JWT'},{sub:admin.id,aud:'authenticated',role:'authenticated',aal:'aal1',exp:4102444800}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.fixture',refresh_token:'fixture-only',expires_at:4102444800,expires_in:86400,token_type:'bearer',user:admin};
async function cek(browser,width){
  const ctx=await browser.newContext({viewport:{width,height:820},isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce'});
  await ctx.addCookies([{name:'sb-rxmbmnpcqvulyivkqtgi-auth-token',value:'base64-'+Buffer.from(JSON.stringify(session)).toString('base64url'),url:origin}]);
  const calon={id:id(5),nomor:'QA0005',nama:'Calon Simulasi',kode_prodi:'IF',kode_prodi_2:'SI',status_portal:'cocok',status_prodi:'cocok',jenis_kip:'reguler',nilai_tpa:97,hasil_wawancara:'lulus',status_pmb:'dikirim',hasil_pembiayaan:'menunggu',revisi:id(29),prodi_dicalonkan:'SI',dicalonkan_pada:'2027-01-01',berkas_siap:true,web1:'IF',web2:'SI',bisa_dicalonkan:true};
  const data=program.flatMap(({kode,nama},i)=>['reguler','aspirasi',null].map(jenis_kip=>({
    kode_prodi:kode,nama_prodi:nama,jenis_kip,kuota:jenis_kip==='reguler'?[null,30,15,20,15][i]:jenis_kip?5:null,
    revisi:id(i+20),pendaftar:jenis_kip==='reguler'?[42,85,25,45,30][i]:jenis_kip?9:1,
    dicalonkan:jenis_kip==='reguler'?[25,40,18,25,18][i]:jenis_kip?8:0,ditetapkan:jenis_kip==='reguler'?[0,25,12,20,10][i]:jenis_kip?5:0
  })));
  const si=data.find(r=>r.kode_prodi==='SI'&&r.jenis_kip==='reguler');
  Object.assign(data.find(r=>r.kode_prodi==='BD'&&r.jenis_kip==='aspirasi'),{kuota:0,ditetapkan:0});
  const saves=[],details=[],decisions=[];
  await ctx.route('https://*.supabase.co/**',async route=>{
    const req=route.request(),p=new URL(req.url()).pathname.split('/').pop();
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
    let value=[];
    if(p==='user'||p==='pengguna')value=admin;
    if(p==='konfigurasi_pmb')value=[{tahun_akademik_mulai:2027,status:'terbit'}];
    if(p==='program_studi')value=program;
    if(p==='daftar_pencocokan_kip_pmb')value={pmb:[calon],impor:[]};
    if(p==='kuota_kip_pmb')value=data;
    if(p==='simpan_kuota_kip_pmb'){
      saves.push(req.postDataJSON());
      si.kuota=21;
    }
    if(p==='rincian_kuota_kip_pmb'){
      const f=req.postDataJSON();
      details.push(f);
      const n=data.filter(r=>r.jenis_kip===f.p_jenis&&(!f.p_prodi||r.kode_prodi===f.p_prodi)).reduce((s,r)=>s+r[f.p_kelompok],0);
      value=Array.from({length:n},(_,i)=>({id:id(100+i),nomor:'QA'+i,nama:'Calon '+i,kode_prodi:f.p_prodi||'SI',status:f.p_kelompok}));
    }
    if(p==='tetapkan_seleksi_kip'){
      decisions.push(req.postDataJSON());
      Object.assign(calon,{ditetapkan_pada:'2027-02-01',hasil_pembiayaan:'lolos',revisi:id(200)});
    }
    await route.fulfill({status:200,headers:cors,body:JSON.stringify(value)});
  });
  await ctx.route(origin+'/api/**',r=>r.fulfill({status:200,headers:cors,body:'{}'}));
  const page=await ctx.newPage();
  page.setDefaultTimeout(12000);
  const btn=name=>page.getByRole('button',{name,exact:true});
  const tab=name=>page.getByRole('tab',{name,exact:true}).click();
  const dialog=page.getByRole('dialog');
  const panel=page.locator('section[aria-label="Monitoring kuota KIP"]');
  const tabel=panel.locator('table[aria-label^="Kuota KIP"]');
  const cekTabel=async jenis=>{
    await tabel.waitFor();
    assert.equal(await panel.locator('figure, [aria-label="Grafik kuota KIP"]').count(),0);
    assert.doesNotMatch(await tabel.innerText(),/NaN|Infinity|undefined/);
    assert(await tabel.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Tabel melebar di '+width);
    for(const b of data.filter(r=>r.jenis_kip===jenis)){
      const baris=tabel.locator('tbody tr').filter({has:page.getByText(b.nama_prodi,{exact:true})});
      for(const [label,n] of [['Pendaftar',b.pendaftar],['Dicalonkan',b.dicalonkan],['Ditetapkan',b.ditetapkan]]){
        if(n>0)await baris.getByRole('button',{name:label+' · '+b.nama_prodi+' · '+n,exact:true}).waitFor();
      }
      const teks=await baris.locator('[data-label="Capaian"]').innerText();
      const progres=baris.locator('[data-label="Ditetapkan"]').getByRole('progressbar');
      if(!b.kuota){
        assert.doesNotMatch(teks,/%/,'Kuota nol atau kosong tidak punya persentase');
        assert.equal(await progres.count(),0);
      }else{
        const rasio=b.ditetapkan/b.kuota;
        assert.equal(teks.trim(),(100*rasio).toLocaleString('id-ID',{maximumFractionDigits:1})+'%');
        assert.equal(await progres.getAttribute('aria-valuenow'),String(b.ditetapkan));
        assert.equal(await progres.getAttribute('aria-valuemax'),String(b.kuota));
        const [lebar,isi]=await progres.evaluate(el=>[el.getBoundingClientRect().width,el.firstElementChild.getBoundingClientRect().width]);
        assert(lebar>0&&Math.abs(isi-lebar*rasio)<1,'Panjang batang '+b.nama_prodi+' pada lebar '+width);
      }
    }
  };
  const fotoTabel=async()=>{
    if(!process.env.PMB_QA_DIR)return;
    const ukuran=page.viewportSize();
    const tinggi=Math.ceil((await tabel.boundingBox()).height)+240;
    // Lebar uji tetap sama. Sediakan ruang vertikal antara navigasi dan footer saat mengambil gambar.
    if(tinggi>ukuran.height)await page.setViewportSize({width,height:tinggi});
    try{
      await tabel.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      await tabel.screenshot({path:process.env.PMB_QA_DIR+'/kuota-'+width+'-chart.png',animations:'disabled'});
    }finally{if(tinggi>ukuran.height)await page.setViewportSize(ukuran)}
  };
  const visual=async name=>{
    if(process.env.PMB_QA_DIR)await page.screenshot({path:process.env.PMB_QA_DIR+'/kuota-'+width+'-'+name+'.png'});
    assert(await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.app-page,dialog[open],.v2-scroll')].every(e=>e.scrollWidth<=e.clientWidth+1)),name+' overflow '+width);
  };
  const tetapkan=async()=>{
    await btn('Aksi Calon Simulasi').click();
    await page.getByRole('menuitem',{name:'Edit seleksi Calon Simulasi'}).click();
    await page.getByLabel('Penetapan Calon Simulasi').selectOption('ya');
    await btn('Simpan seleksi Calon Simulasi').click();
  };
  try{
    await page.goto(origin+'/admin/kip',{timeout:30000});
    await tetapkan();
    await dialog.getByText(/Kuota penuh/).waitFor();
    await dialog.getByRole('button',{name:'Tutup'}).click();
    assert.equal(decisions.length,0);
    await tab('Kuota KIP');
    await btn('Dicalonkan · Sistem Informasi · 25').waitFor();
    await visual('monitor');
    await cekTabel('reguler');
    assert.match(await panel.innerText(),/83,8%/);
    await fotoTabel();
    await btn('Pendaftar · Informatika · 85').click();
    await dialog.getByText('Calon 1',{exact:true}).waitFor();
    assert.deepEqual(details.at(-1),{p_tahun:2027,p_jenis:'reguler',p_prodi:'IF',p_kelompok:'pendaftar'});
    await page.keyboard.press('Escape');
    await btn('KIP Aspirasi').click();
    await btn('Ditetapkan · Sistem Informasi · 5').waitFor();
    await cekTabel('aspirasi');
    await btn('Ditetapkan · Sistem Informasi · 5').click();
    await dialog.getByText('Calon 1',{exact:true}).waitFor();
    assert.deepEqual(details.at(-1),{p_tahun:2027,p_jenis:'aspirasi',p_prodi:'SI',p_kelompok:'ditetapkan'});
    await page.keyboard.press('Escape');
    await btn('KIP Reguler').click();
    await btn('5 pendaftar belum memiliki jenis KIP').click();
    await dialog.getByText('Calon 3',{exact:true}).waitFor();
    await page.keyboard.press('Escape');
    await btn('Ditetapkan · Sistem Informasi · 20').click();
    await dialog.getByText('Calon 1',{exact:true}).waitFor();
    await visual('rincian');
    await btn('Berikutnya').click();
    await dialog.getByText('Calon 19',{exact:true}).waitFor();
    await page.keyboard.press('Escape');
    assert.deepEqual(details.at(-1),{p_tahun:2027,p_jenis:'reguler',p_prodi:'SI',p_kelompok:'ditetapkan'});
    await btn('Atur kuota').click();
    await dialog.getByLabel('Kuota Sistem Informasi').fill('19');
    assert(await btn('Simpan kuota').isDisabled());
    assert.equal(saves.length,0);
    await dialog.getByLabel('Kuota Sistem Informasi').fill('21');
    await visual('edit');
    await btn('Simpan kuota').click();
    await page.getByText(/Kuota KIP Reguler tersimpan/).waitFor();
    await cekTabel('reguler');
    assert.deepEqual(saves,[{p_tahun:2027,p_data:[{jenis_kip:'reguler',kode_prodi:'SI',revisi:id(23),kuota:21}]}]);
    await tab('Seleksi');
    await btn('Simpan seleksi Calon Simulasi').click();
    await dialog.getByText(/1 → 0 · Kursi terakhir/).waitFor();
    await dialog.getByText(/KIP Kuliah menanggung 100% biaya registrasi/).waitFor();
    assert.doesNotMatch(await dialog.innerText(),/voucher/i);
    await visual('konfirmasi');
    await dialog.getByRole('button',{name:'Tetapkan penerima KIP'}).click();
    await btn('Terima di PMB · Calon Simulasi').waitFor();
    assert.equal(decisions.length,1);
    // Kondisi awal saat seluruh kuota belum diisi dan sudah ada penerima lama.
    for(const b of data.filter(r=>r.jenis_kip==='reguler')){
      Object.assign(b,{kuota:null,pendaftar:0,dicalonkan:0,ditetapkan:0});
    }
    Object.assign(si,{pendaftar:1,dicalonkan:1,ditetapkan:1});
    await tab('Kuota KIP');
    await btn('Ditetapkan · Sistem Informasi · 1').waitFor();
    await cekTabel('reguler');
    assert.doesNotMatch(await tabel.innerText(),/%/);
    assert.match(await tabel.innerText(),/Belum diatur/);
    console.log('PASS',width,'tabel KIP, batang capaian, persentase, kuota kosong dan nol, rincian, simpan, kursi terakhir, pembiayaan KIP');
  }catch(e){
    console.error(width,(await page.locator('body').innerText()).slice(-1300));throw e;
  }finally{await ctx.close()}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
  try{for(const width of [1366,390,320,820])await cek(browser,width)}
  finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
