const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {join}=require('node:path');
const {tmpdir}=require('node:os');
const origin=process.env.PMB_QA_URL||'http://127.0.0.1:3399';
assert(['127.0.0.1','localhost'].includes(new URL(origin).hostname));
const id='11111111-1111-4111-8111-111111111111';
const admin={id,peran:'admin',nama:'Admin Uji',email:'qa@fixture.invalid',role:'authenticated',aktif:true,aud:'authenticated',factors:[],app_metadata:{},user_metadata:{}};
const token=[{alg:'HS256',typ:'JWT'},{sub:id,aud:'authenticated',role:'authenticated',aal:'aal1',exp:4102444800}]
  .map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.fixture';
const session={access_token:token,refresh_token:'fixture',expires_at:4102444800,expires_in:86400,token_type:'bearer',user:admin};
const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS','content-type':'application/json'};

async function periksa(browser,width){
  const ctx=await browser.newContext({viewport:{width,height:820},isMobile:width<500,hasTouch:width<500,serviceWorkers:'block'});
  await ctx.grantPermissions(['clipboard-read','clipboard-write'],{origin});
  await ctx.addCookies([{name:'sb-rxmbmnpcqvulyivkqtgi-auth-token',url:origin,
    value:'base64-'+Buffer.from(JSON.stringify(session)).toString('base64url')}]);
  const akreditasi={};
  const statusSurat={tidak_mundur:'menunggu',mahasiswa:'menunggu',orang_tua:'menunggu'};
  const nspts='051028';
  await ctx.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname;
    if(url.origin===origin&&!path.startsWith('/api/'))return route.continue();
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    let data=[];
    if(path==='/auth/v1/user'||path==='/rest/v1/pengguna')data=admin;
    if(path==='/rest/v1/konfigurasi_pmb')data=[{tahun_akademik_mulai:2027,status:'terbit'}];
    if(path==='/rest/v1/program_studi')data=[{kode:'IF',nama:'Informatika',jenjang:'S1'}];
    if(path.endsWith('/peringkat_tpa_kip_pmb')){
      const jenis=req.postDataJSON().p_jenis;
      data=jenis==='aspirasi'?[{id:null,nomor:null,nama:'Peserta Impor',nik:'1234567890123456',nomor_kip:'2026000000000000001',email_kip:'impor@example.org',tanggal_daftar:'2026-06-15',jenis_kip:'aspirasi',usulan_ukt_spp:500000,prodi:'Informatika',nim:null,nilai_tpa:88,cocok_web_kip:false,peringkat_jenis:1,peringkat_prodi:1}]:
        Array.from({length:17},(_,i)=>({id:`00000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`,nomor:String(2700001+i),nama:`Calon Peringkat ${i+1}`,nik:String(1234567890123456+i),nomor_kip:String(2026000000000000001+i),email_kip:'kip@example.org',tanggal_daftar:'2026-06-15',jenis_kip:'reguler',usulan_ukt_spp:500000,prodi:'Informatika',nim:null,nilai_tpa:i===16?null:100-i,cocok_web_kip:true,peringkat_jenis:i===16?null:i+1,peringkat_prodi:i===16?null:i+1}));
    }
    if(path.endsWith('/rekap_pencalonan_kip_pmb'))data=[{id,nomor:'2700001',nama:'Calon Uji',nik:'1234567890123456',jenis_kip:'reguler',desil:'Desil 3',prodi_dicalonkan:'IF',dicalonkan_pada:'2026-12-29T08:00:00Z',ditetapkan_pada:'2026-12-30T08:00:00Z',status:'ditetapkan',status_pmb:'diterima',hasil_pembiayaan:'lolos',revisi:'55555555-5555-4555-8555-555555555555',nim:'275510001',status_prodi:'cocok'}];
    if(path.endsWith('/rekap_ba_verval_kip_pmb')){
      const jenis=req.postDataJSON().p_jenis;
      data=jenis==='reguler'?
        {prioritas:[[75,74,81,75,305],[17,32,0,4,53]],akreditasi:[53,0,53,0],
          belum_terklasifikasi:[0,0],belum_akreditasi:akreditasi.IF?0:53,jenis_belum_diatur:3}:
        {prioritas:[[12,20,9,2,43],[12,16,7,1,36]],akreditasi:[36,0,36,0],
          belum_terklasifikasi:[0,0],belum_akreditasi:0,jenis_belum_diatur:3};
    }
    if(path==='/rest/v1/akreditasi_prodi_kip_pmb')data=akreditasi.IF?[akreditasi.IF]:[];
    if(path.endsWith('/simpan_akreditasi_prodi_kip_pmb')){
      const item=req.postDataJSON().p_data[0];
      akreditasi.IF={kode_prodi:'IF',kategori:item.kategori,usulan_ukt_spp:item.usulan_ukt_spp,revisi:'33333333-3333-4333-8333-333333333333'};
      data=null;
    }
    if(path.endsWith('/lampiran_ba_verval_kip_pmb'))data=[{id,nomor:'2700001',nama:'Calon Uji',nisn:'0012345678',
      prodi:'Informatika',jenjang:'S1',akreditasi:akreditasi.IF?.kategori||null,status:'Ya',keterangan:'-'}];
    if(path.endsWith('/lampiran_sk_kip_pmb'))data=Array.from({length:17},(_,i)=>({
      id:`00000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`,nomor:String(2700001+i),
      nama:`Calon ${String(i+1).padStart(2,'0')}`,nim:String(275510001+i),kode_prodi:'IF',prodi:'Informatika',
      jenjang:'S1',jenis_kip:i===16?'aspirasi':'reguler',akreditasi:akreditasi.IF?.kategori||null,
    }));
    if(path.endsWith('/bulk_rekening_kip_pmb'))data={nspts,peserta:Array.from({length:17},(_,i)=>({
      id:`00000000-0000-4000-8000-${String(i+1).padStart(12,'0')}`,nomor:String(2700001+i),
      nama:`Calon ${String(i+1).padStart(2,'0')}`,nim:String(275510001+i),kode_prodi:'IF',prodi:'Informatika',
      jenis_kip:i===16?'aspirasi':'reguler',nik:'1234567890123456',tempat_lahir:'Bantul',tanggal_lahir:'2007-06-30',
      nama_ibu:'Ibu Contoh',jenis_kelamin:'P',alamat_tinggal:'Jalan Contoh 1',provinsi_tinggal:'DI Yogyakarta',
      kabupaten_tinggal:'Bantul',kecamatan_tinggal:'Banguntapan',desa_kelurahan_tinggal:'Banguntapan',
      whatsapp:'+628123456789',email:'calon@example.org',dusun:'Contoh',rt:'001',rw:'002',
      nama_ptki:'Universitas Teknologi Digital Indonesia',nspts,alamat_pts:'Jl. Raya Janti No. 143, Banguntapan, Bantul, DI Yogyakarta 55198',kode_pos:'55198',
    }))};
    if(path.endsWith('/data_dokumen_pernyataan_kip_pmb'))data=[
      {id:'00000000-0000-4000-8000-000000000001',nomor:'2700001',nama:'Calon Pertama',nik:'1234567890123456',jenis_kip:'reguler',prodi:'Informatika',jenjang:'S1',tahun:2027,asal_sekolah:'SMA Contoh',nomor_kip:'1234567890123456789',tempat_lahir:'Bantul',tanggal_lahir:'2007-06-30',nim:'275510001',nama_ibu:'Ibu Pertama',nama_ayah:null,nama_wali:null,alamat_ibu:'Bantul',alamat_ayah:null,desa_ibu:null,kabupaten_ibu:null,
       ...Object.fromEntries(Object.keys(statusSurat).flatMap((j,i)=>[[`status_${j}`,statusSurat[j]],[`id_${j}`,`33333333-3333-4333-8333-${String(i+1).padStart(12,'0')}`],[`revisi_${j}`,'44444444-4444-4444-8444-444444444444']]))},
      {id:'00000000-0000-4000-8000-000000000002',nomor:'2700002',nama:'Calon Kedua',nik:'2345678901234567',jenis_kip:'aspirasi',prodi:'Informatika',jenjang:'S1',tahun:2027,asal_sekolah:'SMA Contoh',nomor_kip:'2234567890123456789',tempat_lahir:'Sleman',tanggal_lahir:'2006-05-21',nim:'275510002',nama_ibu:'Ibu Kedua',nama_ayah:null,nama_wali:null,alamat_ibu:'Sleman',alamat_ayah:null,desa_ibu:null,kabupaten_ibu:null,provinsi_ibu:null},
    ];
    if(path.endsWith('/periksa_dokumen_pernyataan_kip_pmb')){
      const b=req.postDataJSON(),i=Number(b.p_berkas.slice(-1));statusSurat[Object.keys(statusSurat)[i-1]]=b.p_status;data=null;
    }
    if(path.endsWith('/daftar_pencocokan_kip_pmb'))data={pmb:[],impor:[]};
    if(req.headers().accept?.includes('vnd.pgrst.object'))data=Array.isArray(data)?data[0]??null:data;
    return route.fulfill({status:200,headers,body:JSON.stringify(data)});
  });
  const page=await ctx.newPage();
  if(process.env.PMB_QA_DEBUG){page.on('console',m=>console.log('console',m.type(),m.text().slice(0,200)));page.on('request',r=>{if(r.url().includes('supabase'))console.log('request',r.method(),new URL(r.url()).pathname)});page.on('pageerror',e=>console.log('pageerror',e.message));}
  page.setDefaultTimeout(15000);
  await page.goto(origin+'/admin/kip');
  try{
  await page.getByRole('tab',{name:'Peringkat TPA'}).click();
  const peringkat=page.getByRole('region',{name:'Peringkat TPA KIP'});
  await peringkat.getByText('17 peserta reguler').waitFor();
  assert.equal(await peringkat.locator('tbody tr').count(),15);
  await peringkat.getByRole('button',{name:'Berikutnya'}).click();
  assert.equal(await peringkat.locator('tbody tr').count(),2);
  await peringkat.getByRole('combobox',{name:'Jenis KIP'}).selectOption('aspirasi');
  await peringkat.getByText('1 peserta aspirasi').waitFor();
  await peringkat.getByText('Peserta Impor').waitFor();
  assert.equal(await peringkat.locator('tbody tr').count(),1);
  assert.equal(await peringkat.locator('thead th').first().evaluate(el=>getComputedStyle(el).textAlign),'center');
  await page.getByRole('tab',{name:'Pencalonan & Penetapan'}).click();
  const statusKip=page.locator('.kip-rekap-status');
  await statusKip.getByRole('img',{name:'Diterima di PMB'}).waitFor();
  const posisi=await statusKip.evaluate(el=>{const a=el.querySelector('[aria-label="KIP ditetapkan"]').getBoundingClientRect(),b=el.querySelector('[aria-label="Diterima di PMB"]').getBoundingClientRect(),c=el.getBoundingClientRect();return {yA:a.y+a.height/2,yB:b.y+b.height/2,xA:a.x+a.width/2,xB:b.x+b.width/2,xKolom:c.x+c.width/2,overflow:el.scrollWidth>el.clientWidth+1}});
  assert(Math.abs(posisi.yA-posisi.yB)<6&&Math.abs((posisi.xA+posisi.xB)/2-posisi.xKolom)<6&&!posisi.overflow,`Ikon status belum sejajar pada ${width}px: ${JSON.stringify(posisi)}`);
  assert.equal(await page.locator('.kip-rekap thead th').first().evaluate(el=>getComputedStyle(el).textAlign),'center');
  await page.getByRole('tab',{name:'Berita Acara Verval'}).click();
  const form=page.getByRole('region',{name:'Berita Acara Verval KIP'});
  await form.getByRole('heading',{name:'Rekap prioritas · Reguler'}).waitFor();
  assert((await form.getByRole('row',{name:/Data Pendaftar/}).first().getByRole('cell').first().innerText()).trim().endsWith('75'));
  assert.equal(await form.getByRole('button',{name:'Salin tabel'}).count(),2);
  if(width===1366){
    await form.getByRole('button',{name:'Salin tabel'}).first().click();
    const salinan=await page.evaluate(()=>navigator.clipboard.readText());
    assert(salinan.includes('Data Pendaftar\t75\t74\t81\t75\t305'));
  }
  await form.getByText('Pengaturan akreditasi prodi · TA 2027/2028').click();
  await form.getByRole('combobox',{name:'Akreditasi'}).selectOption('B');
  await form.getByRole('spinbutton',{name:'Usulan UKT/SPP (Rp)'}).fill('500000');
  await form.getByRole('button',{name:'Simpan pengaturan prodi'}).click();
  await form.getByText('Pengaturan prodi tersimpan untuk TA 2027/2028.').waitFor();
  const unduhan=page.waitForEvent('download');
  await form.getByRole('button',{name:'Unduh lampiran Excel'}).click();
  const file=await unduhan;
  assert.equal(file.suggestedFilename(),'Lampiran_BA_Verval_KIP_Reguler_2027-2028.xlsx');
  await file.saveAs(join(tmpdir(),`ba-verval-qa-${width}.xlsx`));
  await form.getByRole('button',{name:'Aspirasi'}).click();
  await form.getByRole('heading',{name:'Rekap prioritas · Aspirasi'}).waitFor();
  assert(await form.getByText('Prioritas B.2 (KIP SMA, Desil 5–10/Tanpa DTSEN)').count()>0);
  await page.getByRole('tab',{name:'Lampiran SK'}).click();
  const sk=page.getByRole('region',{name:'Lampiran SK KIP'});
  await sk.getByText('17 calon dari total 17').waitFor();
  assert.equal(await sk.locator('tbody tr').count(),15);
  await sk.getByRole('button',{name:'Berikutnya'}).click();
  assert.equal(await sk.locator('tbody tr').count(),2);
  await sk.getByRole('combobox',{name:'Jenis KIP'}).selectOption('aspirasi');
  await sk.getByText('1 calon dari total 17').waitFor();
  const unduhanSk=page.waitForEvent('download');
  await sk.getByRole('button',{name:'Unduh Excel'}).click();
  const fileSk=await unduhanSk;
  assert.equal(fileSk.suggestedFilename(),'Lampiran_SK_KIP_2027-2028_aspirasi_semua.xlsx');
  await fileSk.saveAs(join(tmpdir(),`lampiran-sk-qa-${width}.xlsx`));
  await page.getByRole('tab',{name:'Bulk Rekening'}).click();
  const rekening=page.getByRole('region',{name:'Bulk Rekening KIP'});
  await rekening.getByText('17 calon dari total 17').waitFor();
  assert.equal(await rekening.locator('tbody tr').count(),15);
  assert.equal(await rekening.getByRole('textbox',{name:'NSPTS UTDI tersimpan'}).isDisabled(),true);
  assert.equal(await rekening.getByRole('textbox',{name:'NSPTS UTDI tersimpan'}).evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(231, 235, 240)');
  assert.equal(await rekening.getByRole('button',{name:'Unduh Excel'}).isEnabled(),true);
  await rekening.getByRole('combobox',{name:'Jenis KIP'}).selectOption('aspirasi');
  await rekening.getByText('1 calon dari total 17').waitFor();
  const unduhanRekening=page.waitForEvent('download');
  await rekening.getByRole('button',{name:'Unduh Excel'}).click();
  const fileRekening=await unduhanRekening;
  assert.equal(fileRekening.suggestedFilename(),'Bulk_Rekening_KIP_2027-2028_aspirasi_semua.xlsx');
  await fileRekening.saveAs(join(tmpdir(),`bulk-rekening-qa-${width}.xlsx`));
  await page.getByRole('tab',{name:'Dokumen KIP'}).click();
  const surat=page.getByRole('region',{name:'Dokumen pernyataan KIP Admin'});
  await surat.getByText('1 mahasiswa KIP reguler dengan NIM').waitFor();
  await surat.getByRole('checkbox',{name:'Pilih Calon Pertama 2700001'}).check();
  assert.equal(await surat.getByRole('button',{name:'Unduh gabungan · Pernyataan Mahasiswa (1)'}).isEnabled(),true);
  const unduhanSurat=page.waitForEvent('download');
  await surat.getByRole('button',{name:'Unduh gabungan · Pernyataan Mahasiswa (1)'}).click();
  const fileSurat=await unduhanSurat;
  assert.equal(fileSurat.suggestedFilename(),'Surat_KIP_mahasiswa_2027-2028_2700001.pdf');
  await fileSurat.saveAs(join(tmpdir(),`surat-tidak-mundur-qa-${width}.pdf`));
  await surat.getByRole('button',{name:'Kosongkan pilihan'}).click();
  assert.equal(await surat.getByRole('button',{name:'Unduh gabungan · Pernyataan Mahasiswa (0)'}).isDisabled(),true);
  await surat.getByText('Menunggu verifikasi: 3').waitFor();
  await surat.getByRole('button',{name:'Verifikasi'}).click();
  for(const j of ['Kesediaan Tidak Mundur','Pernyataan Mahasiswa','Pernyataan Orang Tua/Wali']){
    await surat.locator('article').filter({hasText:j}).getByRole('button',{name:'Tandai sesuai'}).click();
    await surat.getByText(new RegExp(`Sesuai: ${Object.values(statusSurat).filter(x=>x==='sesuai').length}`)).waitFor();
  }
  await surat.getByText('3 / 3 sesuai').waitFor();
  await surat.getByRole('button',{name:'Lihat surat Calon Pertama'}).click();
  assert.equal(await page.getByRole('menuitem',{name:/Lihat Pernyataan Mahasiswa/}).count(),1);
  const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.app-page,[aria-label="Bulk Rekening KIP"]')]
    .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.clientWidth,el.scrollWidth]));
  assert.deepEqual(overflow,[],width+'px overflow: '+JSON.stringify(overflow));
  console.log('Peringkat TPA dan halaman KIP lain lulus pada '+width+'px');
  }catch(error){console.error('UI',width,page.url(),(await page.locator('body').innerText()).slice(0,1200));throw error;}
  await ctx.close();
}

(async()=>{
  const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',headless:true});
  try{for(const width of [1366,390])await periksa(browser,width)}finally{await browser.close();}
})().catch(error=>{console.error(error instanceof Error?error.message:error);process.exitCode=1});
