const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const origin=process.env.PMB_QA_URL||'http://127.0.0.1:3388';
assert(['127.0.0.1','localhost'].includes(new URL(origin).hostname));
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS','content-type':'application/json'};
const program=[['BD','Bisnis Digital'],['IF','Informatika'],['MR','Manajemen Ritel'],['SI','Sistem Informasi'],['TK','Teknik Komputer']].map(([kode,nama])=>({kode,nama,jenjang:'S1'}));
const admin={id:id(1),peran:'admin',nama:'Admin Uji',email:'qa@fixture.invalid',role:'authenticated',aktif:true,aud:'authenticated',factors:[],app_metadata:{},user_metadata:{}};
const session={access_token:[{alg:'HS256',typ:'JWT'},{sub:admin.id,aud:'authenticated',role:'authenticated',aal:'aal1',exp:4102444800}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.fixture',refresh_token:'fixture-only',expires_at:4102444800,expires_in:86400,token_type:'bearer',user:admin};
async function cek(browser,width){
  const ctx=await browser.newContext({viewport:{width,height:820},isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce'});
  await ctx.addCookies([{name:'sb-rxmbmnpcqvulyivkqtgi-auth-token',value:'base64-'+Buffer.from(JSON.stringify(session)).toString('base64url'),url:origin}]);
  const simpan=[],tahunDiminta=[],versiDiminta=[],filterProses=[];
  const prodi=[...program,{kode:'TI',nama:'Teknologi Informasi',jenjang:'S2'}].map(({kode,nama,jenjang},i)=>({
    kode_prodi:kode,nama,jenjang,pendaftar:[24,64,14,28,22,8][i],aktif:[20,35,5,12,18,3][i],
    target:[20,30,0,24,null,16][i],revisi:i===4?null:id(20+i),
  }));
  function contoh(tahun){
    const kosong=tahun===2026;
    const ringkas=o=>kosong?Object.fromEntries(Object.keys(o).map(k=>[k,0])):o;
    return {tahun,daftar_tahun:[2027,2026],daftar_gelombang:kosong?[]:['Gelombang 1','Gelombang 2'],jumlah:kosong?0:160,
      tahap:ringkas({pemeriksaan:10,pembayaran:25,nim:28,selesai:93,ditolak:4}),
      rekap:ringkas({non_rpl:145,rpl:15,pagi:138,karyawan:14,tanpa_kelas:8,kip:20,non_kip:140}),
      sebaran:kosong?[]:[['DI Yogyakarta',80],['Jawa Tengah',35],['Jawa Timur',16],['Jawa Barat',9],['Papua Barat',7],['Bali',5],['Kalimantan Timur',4],['',4]].map(([provinsi,jumlah])=>({provinsi,jumlah,kabupaten:'',sekolah:'',aktif:0})),
      prodi:kosong?prodi.map(p=>({...p,pendaftar:0,aktif:0,target:null,revisi:null})):prodi,
    };
  }
  await ctx.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),p=url.pathname.split('/').pop();
    if(url.origin===origin&&!url.pathname.startsWith('/api/'))return route.continue();
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
    let value=[];
    if(p==='user'||p==='pengguna')value=admin;
    if(p==='konfigurasi_pmb'&&url.searchParams.get('select')==='id'){
      tahunDiminta.push(url.searchParams.get('tahun_akademik_mulai'));
      value=[{id:id(123)},{id:id(124)}];
    }
    if(p==='pendaftaran'){
      versiDiminta.push(url.searchParams.get('konfigurasi_id'));
      filterProses.push(url.searchParams);
      value=[
        {id:id(10),nomor:'2700001',nama:'Calon KIP',kode_prodi:'IF',status:'diterima',mundur_pada:null,hasil_pembiayaan:'lolos',rincian_biaya:{kelompok:'kip',biaya_daftar:0,tagihan_pertama:0}},
        {id:id(11),nomor:'2700002',nama:'Calon kedua',kode_prodi:'SI',status:'dikirim',mundur_pada:null,hasil_pembiayaan:null,rincian_biaya:{kelompok:'reguler',biaya_daftar:100000}},
      ];
    }
    if(p==='tagihan')value=[{pendaftaran_id:id(10),jenis:'kuliah_pertama',pembayar:'program',status:'lunas',nominal:0,urutan:1}];
    if(p==='penerbitan_nim_pmb')value=[];
    if(p==='data_awal_pendaftaran')value=[{pendaftaran_id:id(10),email:'calon@fixture.invalid'}];
    if(p==='program_studi')value=program;
    if(p==='dashboard_admin_sekolah'){
      const {p_tahun,p_gelombang,p_prodi}=req.postDataJSON();
      value=contoh(p_tahun??2027);
      if(p_gelombang==='Gelombang 2'&&p_tahun===2027){
        const satu=p_prodi==='IF';
        const sekolah=[
          ['DI Yogyakarta','Kab. Sleman','SMA Uji A',3,2],
          ['PROVINSI D.I. YOGYAKARTA','Kabupaten Sleman','SMK Uji B',2,1],
          ['DIY','Kota Yogyakarta','SMA Uji C',1,1],
        ];
        if(!satu)sekolah.push(['Jawa Tengah','Kabupaten Klaten','SMA Uji D',2,0]);
        value.sebaran=sekolah.map(([provinsi,kabupaten,sekolah,jumlah,aktif])=>({provinsi,kabupaten,sekolah,jumlah,aktif}));
        value.jumlah=satu?6:8;
        value.tahap={pemeriksaan:satu?1:3,pembayaran:0,nim:1,selesai:4,ditolak:0};
        value.rekap={non_rpl:value.jumlah,rpl:0,pagi:value.jumlah,karyawan:0,tanpa_kelas:0,kip:1,non_kip:value.jumlah-1};
      }
    }
    if(p==='simpan_target_pmb'){
      simpan.push(req.postDataJSON());
      prodi[1].target=70;
    }
    return route.fulfill({status:200,headers:cors,body:JSON.stringify(value)});
  });
  const page=await ctx.newPage(),errors=[];
  page.setDefaultTimeout(9000);
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(13000);
  const main=page.getByRole('main'),dialog=page.getByRole('dialog');
  const klik=name=>page.getByRole('button',{name,exact:true}).click();
  async function tampilan(nama){
    assert(await main.evaluate(el=>[el,document.documentElement,...el.querySelectorAll('.v2-scroll')].every(e=>e.scrollWidth<=e.clientWidth+1)),'Melebar '+width+' '+nama);
    assert.doesNotMatch(await main.innerText(),/NaN|undefined|Infinity/);
    if(nama!=='atur')await page.evaluate(async()=>{
      window.scrollTo({top:0,behavior:'instant'});
      await document.fonts.ready;
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    });
    if(process.env.PMB_QA_DIR)await page.screenshot({path:process.env.PMB_QA_DIR+'/dashboard-'+nama+'-'+width+'.png',fullPage:nama!=='atur'});
  }
  const baris=nama=>main.locator('tbody tr').filter({hasText:nama});
  try{
    await page.goto(origin+'/admin/dashboard');
    await main.getByText('160 pendaftar',{exact:true}).waitFor();
    const kartu=main.getByRole('navigation',{name:'Ringkasan proses'});
    assert(await kartu.evaluate(el=>el.getBoundingClientRect().top>=document.querySelector('main h1').getBoundingClientRect().bottom),'Kartu menindih judul '+width);
    for(const [tahap,n] of Object.entries(contoh(2027).tahap)){
      const tautan=kartu.locator('a[href="/admin/proses?tahap='+tahap+'&tahun=2027"]');
      assert((await tautan.innerText()).includes(String(n)));
    }
    for(const label of ['Non-RPL','RPL','Pagi','Karyawan','KIP','Non-KIP'])await main.getByText(label,{exact:true}).waitFor();
    const peta=main.getByRole('img',{name:/Sebaran pendaftar/});
    assert.equal(await peta.locator('path').count(),38);
    const provinsi=main.getByRole('list',{name:'Jumlah pendaftar menurut provinsi'});
    assert.equal(await provinsi.getByRole('button',{name:/Daerah Istimewa Yogyakarta/}).getAttribute('aria-pressed'),'true');
    const pilihProvinsi=main.getByRole('combobox',{name:'Filter provinsi'});
    assert(await pilihProvinsi.isVisible());
    await pilihProvinsi.selectOption('Jawa Tengah');
    assert.equal(await provinsi.getByRole('button').count(),1);
    assert.equal(await provinsi.getByRole('button',{name:/Jawa Tengah/}).count(),1);
    assert.equal(await main.getByText('160 pendaftar',{exact:true}).count(),1);
    await main.getByRole('button',{name:'Lihat rincian'}).click();
    await dialog.getByRole('heading',{name:'Jawa Tengah'}).waitFor();
    await dialog.getByText('35',{exact:true}).first().waitFor();
    await dialog.getByRole('button',{name:'Tutup rincian wilayah'}).click();
    await pilihProvinsi.selectOption('');
    assert.equal(await provinsi.getByRole('button').count(),8);
    await provinsi.getByRole('button',{name:/Jawa Tengah/}).click();
    await dialog.getByRole('heading',{name:'Jawa Tengah'}).waitFor();
    await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
    await main.getByText('35 pendaftar',{exact:true}).waitFor();
    assert.match(await baris('Informatika').innerText(),/116,7%/);
    assert.match(await baris('Manajemen Ritel').innerText(),/Tanpa target/);
    assert.match(await baris('Teknik Komputer').innerText(),/Belum diatur/);
    await tampilan('ringkas');
    await klik('Atur target'); await dialog.waitFor();
    await tampilan('atur');
    assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Dialog melebar '+width);
    const isian=dialog.getByLabel('Target S1 Informatika',{exact:true});
    await isian.fill('12.5');
    assert(await dialog.getByRole('button',{name:'Simpan target'}).isDisabled());
    await klik('Batal');assert.equal(simpan.length,0);
    await klik('Atur target');await isian.fill('70');await klik('Simpan target');
    await main.getByText('Target tahun akademik 2027/2028 tersimpan.').waitFor();
    await baris('Informatika').getByText('50%',{exact:true}).waitFor();
    assert.deepEqual(simpan,[{p_tahun:2027,p_data:[{kode_prodi:'IF',revisi:id(21),target:70}]}]);
    await main.getByRole('combobox',{name:'Tahun akademik'}).selectOption('2026');
    await main.getByText('0 pendaftar',{exact:true}).waitFor();
    await main.getByText('Belum ada pendaftar untuk filter ini.',{exact:true}).waitFor();
    await kartu.locator('a[href="/admin/proses?tahap=pemeriksaan&tahun=2026"]').waitFor();
    await tampilan('kosong');
    await main.getByRole('combobox',{name:'Tahun akademik'}).selectOption('2027');
    await main.getByText('160 pendaftar',{exact:true}).waitFor();
    await kartu.locator('a[href="/admin/proses?tahap=nim&tahun=2027"]').click();
    await page.waitForURL(origin+'/admin/proses?tahap=nim&tahun=2027');
    await main.getByText('Calon KIP',{exact:true}).waitFor();
    assert.equal(await main.getByRole('combobox',{name:'Tahap'}).inputValue(),'nim');
    assert.equal(await main.locator('.proses-pmb-table tbody tr').count(),1);
    assert.match(await main.innerText(),/Tahun akademik 2027\/2028/);
    assert.equal(tahunDiminta.at(-1),'eq.2027');
    assert.equal(versiDiminta.at(-1),'in.('+id(123)+','+id(124)+')');
    assert.equal(await main.getByRole('link',{name:'Proses NIM · Calon KIP'}).getAttribute('href'),'/admin/nim?pendaftaran_id='+id(10));
    await page.goto(origin+'/admin/dashboard');
    const pilih=async(nama,v)=>main.getByRole('combobox',{name:nama,exact:true}).selectOption(v);
    await pilih('Gelombang','Gelombang 2');
    await main.getByText('8 pendaftar',{exact:true}).waitFor();
    await pilih('Program studi','IF');
    await main.getByText('6 pendaftar',{exact:true}).waitFor();
    assert.equal(await baris('Informatika').count(),1);
    assert.equal(await main.locator('tbody tr').count(),1);
    assert.match(await baris('Informatika').innerText(),/50%/);
    assert.equal(await kartu.locator('[data-tahap="nim"] strong').innerText(),'1');
    assert.match(await main.getByRole('region',{name:'Rekap pendaftar'}).innerText(),/16,7%/);
    assert.equal(await provinsi.getByRole('button').count(),1);
    await tampilan('filter');
    if(width>=1280)await peta.locator('path[data-provinsi="Daerah Istimewa Yogyakarta"]').dispatchEvent('click');
    else await provinsi.getByRole('button',{name:/Yogyakarta/}).click();
    await dialog.getByRole('heading',{name:'DI Yogyakarta'}).waitFor();
    await dialog.getByText('SMA Uji A').waitFor();
    const sleman=dialog.locator('details').filter({hasText:'Kabupaten Sleman'});
    assert.deepEqual(await sleman.locator('summary strong').allTextContents(),['5','3']);
    assert.equal(await sleman.getByRole('listitem').count(),2);
    assert.match(await dialog.innerText(),/66,7%/);
    assert(await dialog.evaluate(el=>[el,...el.querySelectorAll('summary,li')].every(k=>k.scrollWidth<=k.clientWidth+1)));
    if(process.env.PMB_QA_DIR)await page.screenshot({animations:'disabled',path:process.env.PMB_QA_DIR+'/dashboard-wilayah-'+width+'.png'});
    await dialog.getByRole('searchbox').fill('uji c');
    await dialog.getByText('SMA Uji C').waitFor();
    assert.equal(await dialog.locator('summary').count(),1);
    await klik('Tutup rincian wilayah');
    await dialog.waitFor({state:'hidden'});
    await kartu.locator('[data-tahap="nim"]').click();
    await main.getByText('Calon KIP',{exact:true}).waitFor();
    const q=filterProses.at(-1);
    assert.equal(q.get('gelombang_pmb.nama'),'eq.Gelombang 2');
    assert.equal(q.get('kode_prodi'),'eq.IF');
    await main.locator('a[href*="/admin/dashboard?"]').click();
    await main.getByText('6 pendaftar',{exact:true}).waitFor();
    await klik('Reset filter');
    await main.getByText('160 pendaftar',{exact:true}).waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS',width,'Dashboard, tahun, kartu ke antrean NIM, rekap, target dan pembatalan, tampilan kosong.');
  }finally{await ctx.close()}
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
  try{for(const width of [1366,1024,768,390,320])await cek(browser,width)}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
