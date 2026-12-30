// Arahkan PMB_QA_URL ke build lokal. Aktifkan NEXT_PUBLIC_DRIVE_UPLOAD_ENABLED
// saat build dan saat pengujian untuk turut memeriksa tombol surat penerimaan.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const origin=new URL(process.env.PMB_QA_URL||'http://127.0.0.1:3387').origin;
assert(['127.0.0.1','localhost'].includes(new URL(origin).hostname));
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS','content-type':'application/json'};

async function periksa(browser,width,kip){
 const ctx=await browser.newContext({viewport:{width,height:800},isMobile:width<500,hasTouch:width<500});
 const nama=kip?'KIP':'Reguler',errors=[],queries=[];
 const user={id:id(1),nama:'Calon Uji '+nama,email:'calon@fixture.invalid',peran:'calon',role:'authenticated',aktif:true,aud:'authenticated',factors:[],app_metadata:{},user_metadata:{}};
 const token=[{alg:'HS256',typ:'JWT'},{sub:user.id,aud:'authenticated',role:'authenticated',aal:'aal1',exp:4102444800}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.fixture';
 const session={access_token:token,refresh_token:'fixture-only',expires_at:4102444800,expires_in:86400,token_type:'bearer',user};
 await ctx.addCookies([{name:'sb-rxmbmnpcqvulyivkqtgi-auth-token',value:'base64-'+Buffer.from(JSON.stringify(session)).toString('base64url'),url:origin}]);
 const prodi={kode:'SI',nama:'Sistem Informasi',jenjang:'S1'};
 const harga=kip?{kelompok:'kip',hasil:'lolos',biaya_daftar:0,tagihan_pertama:0,rincian:[],biaya_berkala:0,ipi_awal:0,satuan_berkala:'bulan',pembayar:'program'}:
  {biaya_daftar:0,tagihan_pertama:4250000,semester_1:4250000,rincian:[{kode:'spp_tetap',nama:'SPP tetap',nominal:4250000,pertama:true}]};
 const p={id:id(2),nomor:'QA001',nama:user.nama,kode_prodi:'SI',status:'diterima',hasil_pembiayaan:kip?'lolos':null,paket_biaya_id:kip?id(3):null,
  rincian_biaya:harga,asal_sekolah:'Sekolah Simulasi',cara_kuliah:'tatap_muka',dasar_seleksi:'rapor',prodi};
 const tables={
  pengguna:user,program_studi:[prodi],pendaftaran:[p],
  data_awal_pendaftaran:[{pendaftaran_id:p.id,email:'biodata@fixture.invalid',jalur_masuk:'non_rpl'}],
  data_kip_pendaftaran:kip?[{pendaftaran_id:p.id,kode_prodi_2:'IF',nama_ibu_kandung:'Ibu Simulasi',
   rt:'002',rw:'001',dusun:'Dusun Simulasi',nilai_rapor_4:86,nilai_rapor_5:87,nilai_rapor_6:85}]:[],
  berkas_pendaftaran:(kip?['rapor','kip_pasca_kk',...(width===320?['pas_foto','bukti_desil','foto_rumah','kip_pasca_desil','kip_pasca_kartu_peserta','kip_pasca_formulir_peserta','kip_pasca_penghasilan_sktm','kip_pasca_rapor','kip_pasca_ktp','kip_pasca_ijazah_skl','kip_pasca_prestasi','kip_pasca_rekening_listrik','kip_pasca_pbb']:[])]:['rapor'])
   .map((jenis,i)=>({id:id(10+i),pendaftaran_id:p.id,jenis,nama_asli:jenis+'.pdf',lokasi_berkas:jenis+'.pdf'})),
  surat_penerimaan_pmb:[{pendaftaran_id:p.id,id_drive:'simulasi'}],
  tagihan:[{id:id(4),pendaftaran_id:p.id,jenis:'kuliah_pertama',urutan:1,nominal:harga.tagihan_pertama,status:kip?'lunas':'belum_bayar',
   jatuh_tempo:'2027-01-30',nomor_keuangan:kip?null:'991234567890',pembayar:kip?'program':'calon',rincian:kip?[{kode:'kip',nominal:0,persen_voucher:100,nominal_voucher:4250000}]:harga.rincian}],
  status_nim_pmb:[{terbit:false,aktif:false,ada_pdf:false}],status_seleksi_kip_calon_pmb:null
 };
 await ctx.route('**/*',r=>{
  const req=r.request(),url=new URL(req.url());
  if(url.origin===origin&& !url.pathname.startsWith('/api/'))return r.continue();
  if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
  const table=url.pathname.split('/').at(-1);
  // Avatar di header hanya meminta pas foto akun, terpisah dari daftar berkas pendaftaran.
  if(table==='berkas_pendaftaran'&&url.searchParams.get('jenis')==='eq.pas_foto'&&url.searchParams.get('pendaftaran.pengguna_id')==='eq.'+user.id)
   return r.fulfill({status:200,headers,body:'[]'});
  if(url.pathname.startsWith('/storage/v1/object/')&&url.pathname.endsWith('/rapor.pdf'))
   return r.fulfill({status:200,headers:{...headers,'content-type':'application/pdf'},body:'%PDF-1.4\n%%EOF'});
  queries.push(table);
  let result=url.pathname==='/auth/v1/user'?user:Object.hasOwn(tables,table)?tables[table]:[];
  if(table==='program_studi'&&url.searchParams.has('kode'))result=prodi;
  if(table==='surat_penerimaan_pmb'&&url.searchParams.get('select')==='id_drive')result=tables[table][0];
  return r.fulfill({status:200,headers,body:JSON.stringify(result)});
 });
 const page=await ctx.newPage();
 page.setDefaultTimeout(10000);
 page.on('pageerror',e=>errors.push(e.message));
 const main=page.locator('main');
 async function hanyaBiaya(label){
  const text=await main.innerText();
  assert.doesNotMatch(text,/surat penerimaan|berkas|unduh|biodata@|Sekolah Simulasi|Ibu Simulasi|riwayat perubahan pendaftaran|voucher/i);
  assert.equal(await main.locator('.pendaftaran-berkas,.pendaftaran-ringkas,.pendaftaran-kip-ringkas,.riwayat-pilihan-pmb').count(),0);
  assert.deepEqual(queries.filter(t=>['berkas_pendaftaran','koreksi_pilihan_pmb','data_awal_pendaftaran','registrasi_lanjutan'].includes(t)),[]);
  // Progres reguler di luar halaman menggunakan id_drive untuk menentukan tahap.
  if(kip){
   assert(!queries.includes('surat_penerimaan_pmb'));
   assert.match(text,/KIP Kuliah \(100%\)/);
   assert.match(text,/lunas/i);
   assert.match(text,/Rp\s*0\b/);
  }else assert.match(text,/4\.250\.000/);
  assert(await page.evaluate(()=>[document.documentElement,document.querySelector('.app-page')].every(el=>el.scrollWidth<=el.clientWidth+1)),'overflow '+label);
  if(process.env.PMB_QA_DIR)await page.screenshot({path:process.env.PMB_QA_DIR+'/'+label+'-'+nama+'-'+width+'.png'});
 }
 try{
  await page.goto(origin+'/calon/tagihan');
  const rincian=main.getByRole('link',{name:'Rincian pembiayaan',exact:true});
  const caraBayar=main.getByRole('button',{name:'Cara bayar',exact:true});
  const portal=main.getByRole('link',{name:/portal pembayaran UTDI/i});
  const wa=main.getByRole('link',{name:/WhatsApp/i});
  await rincian.waitFor();
  assert.equal(await main.locator('a[href="/calon/biaya"]').count(),1);
  assert.equal(await main.getByRole('button',{name:/rincian/i}).count(),0);
  async function tanpaCaraBayar(){
   assert.equal(await main.getByRole('button').count(),0);
   assert.equal(await portal.count(),0);
   assert.equal(await wa.count(),0);
   assert.equal(await rincian.count(),1);
  }
  if(kip){
   await tanpaCaraBayar();
  }else{
   await caraBayar.click();
   const tutup=main.getByRole('button',{name:'Tutup cara bayar',exact:true});
   await tutup.waitFor();
   assert.match(await main.innerText(),/991234567890/);
   assert.match(await portal.getAttribute('href'),/^https:\/\/pmb\.utdi\.ac\.id(?:\/|$)/);
   assert.match(await wa.getAttribute('href'),/^https:\/\/wa\.me\/\d+/);
   await hanyaBiaya('cara-bayar');
   await tutup.click();
   await caraBayar.waitFor();
   assert.equal(await portal.count(),0);
   assert.equal(await wa.count(),0);
   if(width===390){
    // Perubahan status saat petunjuk masih terbuka harus menutup akses pembayaran.
    await caraBayar.click();
    await portal.waitFor();
    for(const [status,label] of [['menunggu','Menunggu verifikasi'],['lunas','Lunas']]){
     tables.tagihan[0].status=status;
     await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
     await main.getByText(label,{exact:true}).first().waitFor();
     await tanpaCaraBayar();
    }
    tables.tagihan[0].status='belum_bayar';
    await page.reload();
    await caraBayar.waitFor();
   }
  }
  await hanyaBiaya('tagihan');
  await rincian.click();
  await page.waitForURL('**/calon/biaya');
  await main.getByText(kip?/KIP Kuliah \(100%\)/:/4\.250\.000/).first().waitFor();
  await hanyaBiaya('biaya');
  if(kip)assert.equal(await main.getByText(/4\.250\.000/).count(),2);
  const beranda=main.getByRole('link',{name:/Kembali ke Beranda/});
  assert.equal(await beranda.getAttribute('href'),'/calon');
  await beranda.click();
  await page.waitForURL(origin+'/calon');
  await main.getByRole('heading',{name:'Beranda calon',exact:true}).waitFor();
  await page.goto(origin+'/calon/pendaftaran');
  await main.locator('.pendaftaran-table-row').click();
  const dokumen=main.locator('.pendaftaran-berkas');
  const opsi=dokumen.getByRole('button',{name:'Unduh berkas pendaftaran',exact:true});
  const rapor=kip?page.getByRole('menuitem',{name:'Rapor',exact:true}):dokumen.getByRole('button',{name:'Unduh Rapor',exact:true});
  if(kip){
   await opsi.click();
   const menu=page.getByRole('menu',{name:'Unduh berkas pendaftaran'});
   await menu.waitFor();
   assert.equal(await menu.getByRole('menuitem').count(),tables.berkas_pendaftaran.length);
   assert.equal(await menu.getByRole('menuitem',{name:'KIP · Kartu Keluarga',exact:true}).count(),1);
   assert(await menu.evaluate(el=>{const rect=el.getBoundingClientRect();return rect.left>=0&&rect.right<=innerWidth&&rect.top>=0&&rect.bottom<=innerHeight&&el.scrollWidth<=el.clientWidth+1}));
   if(process.env.PMB_QA_DIR)await page.screenshot({path:process.env.PMB_QA_DIR+'/menu-unduh-'+width+'.png'});
   await page.keyboard.press('End');
   assert(await menu.getByRole('menuitem').last().evaluate(el=>el===document.activeElement));
   await page.keyboard.press('Escape');
   await menu.waitFor({state:'hidden'});
   assert(await opsi.evaluate(el=>el===document.activeElement));
   await opsi.click();
  }else{
   await rapor.waitFor();
   assert.equal(await opsi.count(),0);
  }
  const [unduhan]=await Promise.all([page.waitForEvent('download'),rapor.click()]);
  await page.locator('[data-jenis="sukses"]').getByText('Unduhan berkas dimulai.').waitFor();
  assert.equal(unduhan.suggestedFilename(),'rapor.pdf');
  assert.equal(await page.getByRole('menu',{name:'Unduh berkas pendaftaran'}).count(),0);
  assert(await page.evaluate(()=>document.querySelector('.app-page').scrollWidth<=innerWidth+1));
  if(process.env.NEXT_PUBLIC_DRIVE_UPLOAD_ENABLED==='true')await main.getByRole('button',{name:/Unduh surat penerimaan/}).waitFor();
  if(width===390){
   async function cekRincian(patch,hargaBaru,label){
    Object.assign(p,patch,{rincian_biaya:hargaBaru});
    queries.length=0;
    await page.goto(origin+'/calon/biaya');
    await main.getByText(label).first().waitFor();
    assert.doesNotMatch(await main.innerText(),/berkas|surat penerimaan|Unduh|Ibu Simulasi|biodata@|Sekolah Simulasi/i);
    assert(!queries.includes('berkas_pendaftaran'));
    assert(await page.evaluate(()=>document.querySelector('.app-page').scrollWidth<=innerWidth+1));
   }
   if(kip){
    tables.tagihan=[];
    await cekRincian({status:'dikirim'},harga,/KIP Kuliah \(100%\)/);
    assert.doesNotMatch(await main.innerText(),/4\.250\.000/);
    await cekRincian({hasil_pembiayaan:'menunggu'},{...harga,hasil:'menunggu'},/KIP diajukan/);
    assert.doesNotMatch(await main.innerText(),/Registrasi lunas|Ditanggung KIP Kuliah/i);
    await cekRincian({status:'diterima',hasil_pembiayaan:'tidak_lolos'},{...harga,hasil:'tidak_lolos',pembayar:'calon',biaya_berkala:500000,tagihan_pertama:1500000},/500\.000/);
    assert.doesNotMatch(await main.innerText(),/Ditanggung KIP Kuliah|KIP Kuliah \(100%\)/);
   }else{
    await cekRincian({status:'dikirim'},harga,/masih berupa perkiraan/);
    await cekRincian({status:'diterima'},{...harga,individual:{cara:'bulanan',periode_awal:3,komponen:[{nama:'SPP',basis:'semester',nominal:600000}]}},/Ketetapan biaya khusus/);
    assert.match(await main.innerText(),/300\.000/);
    await cekRincian({cara_bayar_s2:'bulanan',verifikasi_biaya_s2:true},{...harga,skema_s2:true,cara_bayar_s2:'bulanan',lama_bulan:18,bulan_awal_s2:3,jadwal_s2:[]},/Perhitungan biaya S2/);
    assert.match(await main.innerText(),/4\.250\.000/);
   }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS',nama,width,'tagihan, rincian pembiayaan, berkas pendaftaran');
 }finally{await ctx.close()}
}

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
 try{
  for(const width of [1366,390,320])for(const kip of [true,false])await periksa(browser,width,kip);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
