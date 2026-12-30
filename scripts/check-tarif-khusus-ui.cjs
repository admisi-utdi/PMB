const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const origin=process.env.PMB_QA_URL||'http://127.0.0.1:3282';
const fixture='https://rxmbmnpcqvulyivkqtgi.supabase.co';
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const period={id:id(1),nama:'PMB Pengujian',status:'rancangan',semester_masuk:'ganjil',mulai:'2025-01-01',selesai:'2030-12-30',tahun_akademik_mulai:2027};
const gelombang={id:id(2),konfigurasi_id:period.id,nama:'Gelombang awal',aktif:true,mulai:'2025-01-01',selesai:'2030-12-30',potongan_ipi_persen:0};
const prodi=[{kode:'IF',nama:'Informatika',jenjang:'S1'},{kode:'BD',nama:'Bisnis Digital',jenjang:'S1'},{kode:'MR',nama:'Manajemen Ritel',jenjang:'S1'},{kode:'MTI',nama:'Teknologi Informasi',jenjang:'S2'}];
const tarif=prodi.map(p=>({konfigurasi_id:period.id,kode_prodi:p.kode,dibuka:true,seleksi:['rapor','tka','tes'],cara_kuliah:['tatap_muka'],biaya_daftar:100000,ipi:2000000,spp_tetap:1000000,tarif_sks:150000,sks_semester_1:18,spp_bulanan:650000,bulan_semester_1:6,lama_bulan:24,angsuran_ipi:[{persen:100,semester:1}],tagihan_pertama:['ipi_1']}));
const paket=(n,kode,kelompok,kelas,hasil='langsung',kategori=null)=>({id:id(n),konfigurasi_id:period.id,kode_prodi:kode,
 nama:kelompok==='rpl'?'RPL '+kategori:kelompok==='karyawan'?'Kelas Karyawan':'KIP '+hasil,kelompok,program:kelompok==='kip'?'KIP':'',
 jalur:kelompok==='rpl'?'rpl':'non_rpl',kategori_rpl:kategori,kelas,hasil,aktif:true,gelombang_id:null,cara_kuliah:'tatap_muka',
 pembayar:hasil==='lolos'?'program':'calon',sumber_pembiayaan:kelompok==='kip'&&hasil!=='tidak_lolos'?'KIP Kuliah':'mandiri',
 ipi_saat_daftar:false,tunggu_hasil:hasil==='menunggu',biaya_daftar:kelompok==='rpl'?350000:kelompok==='kip'?0:100000,
 ipi:0,kemahasiswaan:0,anvullen_per_sks:0,biaya_berkala:650000,satuan_berkala:'bulan',bulan_awal:3,syarat:''});
const paketAktif=[paket(10,'IF','karyawan','karyawan'),paket(11,'IF','rpl','reguler','langsung','internal'),
 paket(12,'IF','rpl','karyawan','langsung','internal'),paket(13,'IF','kip','reguler','menunggu'),
 paket(14,'IF','kip','reguler','lolos'),paket(15,'IF','kip','reguler','tidak_lolos'),
 paket(16,'BD','kip','reguler','menunggu'),paket(17,'MTI','rpl','reguler','langsung','eksternal')];
const wave2={...gelombang,id:id(3),nama:'Gelombang 2'};
const closed=new Map(),methods=new Map();
function matrix(w){
 const rows=[];
 for(const p of prodi)for(const b of p.jenjang==='S2'?['bulanan','semesteran','lunas']:['semesteran']){
  const r={kode:p.kode,jalur:'non_rpl',kelas:p.jenjang==='S1'?'reguler':'-',dana:'mandiri',asal:'-',bayar:b,paket_id:null};
  r.kunci=[r.kode,r.jalur,r.kelas,r.dana,r.asal,b].join('|'); r.buka=!closed.get(w+r.kunci);rows.push(r);
 }
 return rows.concat(paketAktif.filter(x=>x.aktif&&(!x.gelombang_id||x.gelombang_id===w)&&['langsung','menunggu'].includes(x.hasil)).map(x=>{
 const r={kode:x.kode_prodi,paket_id:x.id,buka:true,bayar:x.kelompok==='kip'?'hasil':({bulan:'bulanan',semester:'semesteran',sekali:'lunas'})[x.satuan_berkala],jalur:x.jalur,kelas:x.kode_prodi==='MTI'?'-':x.kelas,dana:x.kelompok==='kip'?'kip':x.kelompok==='kerjasama'?'kerjasama':'mandiri',asal:x.kategori_rpl??'-'};
 r.kunci=[r.kode,r.jalur,r.kelas,r.dana,r.asal,r.bayar].join('|');return r;
 }));

}
const quote={biaya_daftar:100000,tagihan_pertama:3500000,semester_1:3500000,proyeksi_studi:null,rincian:[{kode:'spp_tetap',nama:'SPP tetap',nominal:3500000,pertama:true}],jadwal_ipi:[]};
const fixtureToken=(id)=>{
 const head=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url');
 const claims=Buffer.from(JSON.stringify({sub:id,aud:'authenticated',role:'authenticated',aal:'aal1',exp:4102444800})).toString('base64url');
 return head+'.'+claims+'.fixture';
};
let qaMode='plain';
async function buatHalaman(browser,width,role,{tersimpan=false}={}){
 const mobile=width<500;
 const ctx=await browser.newContext({viewport:{width,height:mobile?844:1000},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
 const pengguna={id:role==='admin'?id(91):id(92),email:'uji@fixture.invalid',nama:'Akun Uji',peran:role,aktif:qaMode!=='inactive',factors:qaMode==='challenge'?[{id:id(800),factor_type:'totp',status:'verified',friendly_name:'PMB UTDI'}]:[],app_metadata:{},user_metadata:{full_name:'Akun Uji'},aud:'authenticated',created_at:'2025-01-01T00:00:00Z'};
 if(role){
  const gotrue={access_token:fixtureToken(pengguna.id),refresh_token:'fixture-only',expires_at:4102444800,expires_in:86400,token_type:'bearer',user:pengguna};
  await ctx.addCookies([{name:'sb-rxmbmnpcqvulyivkqtgi-auth-token',value:'base64-'+Buffer.from(JSON.stringify(gotrue)).toString('base64url'),url:origin}]);
 }
 const daftar=[{id:id(30),pengguna_id:id(92),konfigurasi_id:period.id,nomor:'QA-001',nama:'Pendaftar QA S2',telepon:'+62812345678',asal_sekolah:'Kampus Uji',kode_prodi:'MTI',status:tersimpan?'diterima':'dikirim',dasar_seleksi:'seleksi_s2',cara_kuliah:'tatap_muka',paket_biaya_id:null,cara_bayar_s2:'lunas',klaim_biaya_s2:'umum',rincian_biaya:simulasiS2('lunas'),hasil_pembiayaan:'langsung',gelombang_id:gelombang.id}];
 const riwayat=[],panggilan=[];
 const cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*','content-type':'application/json'};
 await ctx.route(fixture+'/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(req.method()==='OPTIONS'){await route.fulfill({status:204,headers:cors});return}
  const ident=url.pathname.split('/').at(-1);
  const body=req.method()==='POST'?(req.postDataJSON()??{}):{};
  let value=[];
  if(url.pathname.startsWith('/auth/'))value=pengguna;
  else if(url.pathname.includes('/rpc/')){
   panggilan.push([ident,body]);
   switch(ident){
    case 'simpan_paket_biaya_pmb':{
 const {kunci_matriks,sebelum,...p}=body.p_data;const idx=paketAktif.findIndex(x=>x.id===p.id);
 p.id=p.id||id(800+paketAktif.length);if(idx<0)paketAktif.push(p);else paketAktif[idx]=p;value=p.id;break;
}
case 'matriks_pilihan_pmb':value=matrix(body.p_gelombang);break;
    case 'atur_matriks_semua_pmb': for(const g of [gelombang,wave2]) (body.p_metode?methods:closed).set(g.id+body.p_kunci,!body.p_buka);value=null;break;
    case 'atur_matriks_pmb':
     if(body.p_metode)methods.set(body.p_gelombang+body.p_kunci,!body.p_buka);
     else closed.set(body.p_gelombang+body.p_kunci,!body.p_buka);
     value=null;break;
    case 'gelombang_aktif_pmb':value=gelombang.id;break;
    case 'hitung_biaya_pmb':value=quote;break;
    case 'hitung_biaya_s2':value=simulasiS2(body.p_cara_bayar);break;
    case 'tetapkan_kategori_biaya_s2':daftar[0].cara_bayar_s2=body.p_cara_bayar;daftar[0].rincian_biaya=simulasiS2(body.p_cara_bayar);daftar[0].verifikasi_biaya_s2=true;value=null;break;
    case 'waktu_validasi_tagihan_calon_pmb':value=[{tagihan_id:id(32),divalidasi_pada:'2026-12-28T08:00:00Z'}];break;
    case 'simulasi_potongan_spa':value={harga:quote,opsi:[]};break;
    case 'hitung_paket_biaya_pmb':{
     const p=paketAktif.find(x=>x.id===body.p_paket);
     value={...quote,...p,paket_id:p.id,nama_paket:p.nama,ipi_awal:0,ipi_bersih:0,menunggu_hasil:p.hasil==='menunggu',menunggu_asesmen:p.jalur==='rpl'};
     break;
    }
    case 'persyaratan_untuk_pilihan_klaim':
     value=body.p_paket===id(10)?[{id:id(41),jenis:'surat_kerja',nama:'Surat keterangan kerja',wajib:true,format_berkas:['application/pdf'],keterangan:'Unggah surat kerja'}]:
      [{id:id(40),jenis:'rapor',nama:'Rapor',wajib:true,format_berkas:['application/pdf'],keterangan:'Unggah rapor'}];break;
    case 'koreksi_jalur_pmb':{
     const sebelumnya=daftar[0].paket_biaya_id?'karyawan':'reguler';
     const sesudah=body.p_paket?'karyawan':'reguler';
     daftar[0].paket_biaya_id=body.p_paket;
     daftar[0].rincian_biaya={...quote,kelas:sesudah,jalur:'non_rpl'};
     riwayat.push({id:id(60+riwayat.length),sebelum:{jalur_masuk:'non_rpl',kelas:sebelumnya,prodi:'IF'},sesudah:{jalur_masuk:'non_rpl',kelas:sesudah,prodi:'IF'},alasan:body.p_alasan,dicatat_pada:'2026-12-28T08:00:00Z'});
     value=null;
     break;
    }
    default:value=[];
   }
  }else{
   const tables={program_studi:prodi,konfigurasi_pmb:[period],pengaturan_prodi:tarif,gelombang_pmb:[gelombang,wave2].map(w=>({...w,kombinasi_diminta:w.id===gelombang.id?['BD|non_rpl|reguler|mandiri|-|lunas','BD|non_rpl|reguler|mandiri|-|semesteran']:[],kombinasi_tutup:[],seleksi_tutup:methods.get(w.id+"rapor")?["rapor"]:[]})),paket_biaya_pmb:paketAktif,
    pendaftaran:role==='admin'||role==='operator'||tersimpan?daftar:[],pengguna:[pengguna],aturan_biaya_s2:[{konfigurasi_id:period.id,kode_prodi:'MTI',bulan_awal:3,potongan_alumni:1000000,potongan_terbaik_persen:40,potongan_lunas:1500000,potongan_lunas_gabung_alumni:true,potongan_terbaik_gabung_alumni:false,potongan_lunas_gabung_terbaik:true}],
    tagihan:role==='admin'||role==='operator'||tersimpan?[{id:id(32),pendaftaran_id:daftar[0].id,jenis:'pendaftaran',status:'lunas',nominal:100000,jatuh_tempo:'2027-01-15',pembayar:'calon',urutan:1},{id:id(33),pendaftaran_id:daftar[0].id,jenis:'kuliah_pertama',status:'belum_bayar',nominal:15600000,jatuh_tempo:'2027-02-01',pembayar:'calon',urutan:1}]:[],
    data_awal_pendaftaran:[],berkas_pendaftaran:role==='admin'?[{id:id(42),pendaftaran_id:daftar[0].id,jenis:'rapor',lokasi_berkas:'fixture/rapor.pdf',nama_asli:'rapor.pdf'}]:[],
    koreksi_pilihan_pmb:riwayat};
   value=tables[ident]??[];
   if(ident==='gelombang_pmb'&&url.searchParams.has('id'))value=value.filter(x=>x.id===url.searchParams.get('id').slice(3));
   if(ident==='pengaturan_prodi'&&url.searchParams.get('kode_prodi')?.startsWith('eq.'))value=value.filter(x=>x.kode_prodi===url.searchParams.get('kode_prodi').slice(3));
   if(ident==='paket_biaya_pmb'&&url.searchParams.get('kode_prodi')?.startsWith('eq.'))value=value.filter(x=>x.kode_prodi===url.searchParams.get('kode_prodi').slice(3));
   if(ident==='paket_biaya_pmb'&&url.searchParams.get('id')?.startsWith('eq.'))value=value.filter(x=>x.id===url.searchParams.get('id').slice(3));
   if(req.headers().accept?.includes('vnd.pgrst.object'))value=value[0]??null;
  }
  await route.fulfill({status:200,headers:cors,body:JSON.stringify(value)});
 });
 const page=await ctx.newPage();
 page.setDefaultTimeout(13000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 return {ctx,page,panggilan,errors,daftar};
}
const field=(where,name)=>where.getByRole('combobox',{name,exact:true});

function simulasiS2(cara){return {...quote,skema_s2:true,cara_bayar_s2:cara,rincian:[],jadwal_s2:[]}}
async function cWait(page){await page.waitForFunction(()=>document.querySelector('[aria-label="Total SPP sampai lulus"]').value.replace(/\D/g,'')==='12000000')}

(async()=>{const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});try{
 for(const width of [390,1440]){
  const {ctx,page,errors,daftar}=await buatHalaman(browser,width,'admin',{tersimpan:true});
  let previewed=0,saved=0;const plan={cara:'bulanan',periode_awal:3,ditetapkan_pada:'2026-12-29T01:00:00Z',komponen:[{nama:'SPP',basis:'semester',nominal:2100000}]};
  const p={...daftar[0],kode_prodi:'IF',cara_bayar_s2:null,nama:'Calon Biaya Khusus',rincian_biaya:{...quote,tagihan_pertama:1050000,individual:plan}};
  const send=(r,d)=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(d)});
  await ctx.route(fixture+'/rest/v1/pendaftaran?*',r=>send(r,[p]));
  await ctx.route(fixture+'/rest/v1/tagihan?*',r=>send(r,[{id:id(32),pendaftaran_id:p.id,jenis:'pendaftaran',status:'lunas',nominal:100000,jatuh_tempo:'2027-01-15',pembayar:'calon',urutan:1},{id:id(33),pendaftaran_id:p.id,jenis:'kuliah_pertama',status:'lunas',nominal:1050000,jatuh_tempo:'2027-02-01',pembayar:'calon',urutan:1}]));
  await ctx.route(origin+'/api/admin/koreksi-tarif-khusus',r=>{const body=r.request().postDataJSON();assert.equal(body.data.id,p.id);assert.equal(body.data.komponen[0].nominal,1800000);assert(body.memo);if(body.pratinjau)previewed++;else{assert.equal(body.data.konfirmasi,true);assert.equal(body.sidik,'preview-fixture');saved++;p.rincian_biaya.individual={...plan,komponen:body.data.komponen};p.rincian_biaya.tagihan_pertama=900000}return send(r,{hasil:{sidik:'preview-fixture',tagihan_awal_lama:1050000,tagihan_awal_baru:900000,tersedia:1050000,dialihkan:900000,kekurangan:0,kelebihan:150000,tagihan:[{jenis:'kuliah_pertama',urutan:1,nominal_lama:1050000,nominal:900000,kredit_pengalihan:900000}]}})});
  await ctx.route(origin+'/api/admin/memo-khusus',r=>send(r,{berhasil:true}));await ctx.route(origin+'/api/berkas/rapikan',r=>send(r,{berhasil:true}));
  await page.goto(origin+'/admin/pendaftaran?detail='+p.id);
  await page.getByRole('button',{name:'Koreksi biaya khusus',exact:true}).click();await page.getByRole('textbox',{name:'Nominal SPP',exact:true}).fill('1800000');await page.getByRole('textbox',{name:'Alasan biaya khusus *',exact:true}).fill('Koreksi sesuai memo Rektor terbaru');await page.getByLabel('Memo pendukung (PDF, maksimal 2 MB)',{exact:true}).setInputFiles({name:'memo-koreksi.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4 fixture %%EOF')});await page.getByRole('button',{name:'Pratinjau koreksi tarif',exact:true}).click();
  const panel=page.getByRole('region',{name:'Pratinjau koreksi tarif'});await panel.waitFor();assert((await panel.textContent()).includes('Rp1.050.000 → Rp900.000'));assert((await panel.textContent()).includes('Rp150.000'));assert(await panel.getByRole('button',{name:'Simpan koreksi tarif',exact:true}).isDisabled());await panel.scrollIntoViewIfNeeded();await page.screenshot({path:'tmp-koreksi-tarif-'+width+'.png'});
  await page.getByRole('textbox',{name:'Nominal SPP',exact:true}).fill('1900000');assert.equal(await panel.count(),0);await page.getByRole('textbox',{name:'Nominal SPP',exact:true}).fill('1800000');await page.getByRole('button',{name:'Pratinjau koreksi tarif',exact:true}).click();await panel.getByRole('checkbox').check();await panel.getByRole('button',{name:'Simpan koreksi tarif',exact:true}).click();await page.getByText(/Koreksi tarif tersimpan\./).waitFor();assert.equal(previewed,2);assert.equal(saved,1);await page.getByText('Penagihan lanjutan',{exact:true}).click();await page.getByText(/Kelulusan di sini berarti/).waitFor();await page.getByRole('button',{name:'Catat lulus kuliah',exact:true}).waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(errors,[]);await ctx.close();
 }
 for(const width of [320,390]){
  const {ctx,page,errors}=await buatHalaman(browser,width,'calon');await ctx.route(fixture+'/rest/v1/pengguna?*',r=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify({id:id(92),nama:'Nama Calon Sangat Panjang untuk Uji Tampilan HP',peran:'calon',aktif:true})}));
  let logout=0;
  await ctx.route(fixture+'/auth/v1/logout*',r=>{logout++;return r.fulfill({status:204})});
  await page.goto(origin+'/calon/pendaftaran');
  await field(page,'Program studi').selectOption('BD');
  await page.getByRole('button',{name:'Kirim Pendaftaran',exact:true}).click();
  const dialog=page.getByRole('dialog',{name:'Periksa data pendaftaran'});
  await dialog.waitFor();
  assert.equal(await dialog.evaluate(el=>getComputedStyle(el,'::backdrop').backdropFilter),'blur(8px)');
  assert(await dialog.evaluate(el=>el.matches(':modal')&&el.scrollWidth<=el.clientWidth+1));
  const foto=async nama=>{
   if(process.env.PMB_QA_DIR)await page.screenshot({path:process.env.PMB_QA_DIR+'/calon-'+nama+'-'+width+'.png'});
  };
  await foto('validasi');
  await dialog.getByRole('button',{name:'Mengerti'}).click();
  await dialog.waitFor({state:'hidden'});
  await page.goto(origin+'/calon/akun');
  await page.getByRole('button',{name:'Akun saya',exact:true}).click();
  const exit=page.getByRole('menuitem',{name:'Keluar',exact:true});
  await exit.waitFor();
  const b=await exit.boundingBox();
  assert(b.x>=0&&b.x+b.width<=width);
  assert(await exit.evaluate(el=>{const b=el.getBoundingClientRect();return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))}));
  await page.keyboard.press('Escape');
  const menu=page.getByRole('button',{name:'Buka menu',exact:true});
  const sidebar=page.getByRole('complementary',{name:'Menu Calon'});
  await menu.click();
  await sidebar.getByRole('button',{name:'Keluar',exact:true}).waitFor();
  const latar=page.locator('.portal-calon > .app-scrim');
  assert(await latar.evaluate(el=>{
   const s=getComputedStyle(el);
   return s.backdropFilter==='blur(8px)'&&s.borderRadius==='0px'&&[1,innerHeight-1].every(y=>document.elementFromPoint(innerWidth-1,y)===el);
  }),'Latar buram harus menutup layar sampai ke tepi, termasuk navigasi bawah');
  for(const tombol of [menu,sidebar.getByRole('button',{name:'Tutup menu',exact:true}),sidebar.getByRole('button',{name:'Keluar',exact:true})]){
   const area=await tombol.boundingBox();
   assert(area.width>=44&&area.height>=44,'Target sentuh menu seluler minimal 44px');
  }
  await foto('menu');
  await page.keyboard.press('Escape');
  assert.equal(await menu.getAttribute('aria-expanded'),'false');
  const media=await ctx.newCDPSession(page);
  await media.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-transparency',value:'reduce'}]});
  await menu.click();
  assert.equal(await latar.evaluate(el=>getComputedStyle(el).backdropFilter),'none');
  await latar.click({position:{x:width-5,y:250}});
  await latar.waitFor({state:'hidden'});
  await media.detach();
  await menu.click();
  await sidebar.getByRole('button',{name:'Keluar',exact:true}).click();
  await page.waitForURL('**/masuk');assert.equal(logout,1);assert.deepEqual(errors,[]);await ctx.close();
 }
 console.log('PASS 390/1440 correction form, memo, preview delta/credit, confirmation, stale form reset, one save, graduation explanation; 320/390 calon validation, avatar logout, drawer backdrop, Escape and sign-out.');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});


