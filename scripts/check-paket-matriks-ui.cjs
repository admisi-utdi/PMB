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
 const claims=Buffer.from(JSON.stringify({sub:id,aud:'authenticated',role:'authenticated',exp:4102444800})).toString('base64url');
 return head+'.'+claims+'.fixture';
};
async function buatHalaman(browser,width,role,{tersimpan=false}={}){
 const mobile=width<500;
 const ctx=await browser.newContext({viewport:{width,height:mobile?844:1000},deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile,reducedMotion:'reduce'});
 const pengguna={id:role==='admin'?id(91):id(92),email:'uji@fixture.invalid',nama:'Akun Uji',peran:role,aktif:true,app_metadata:{},user_metadata:{full_name:'Akun Uji'},aud:'authenticated',created_at:'2025-01-01T00:00:00Z'};
 if(role){
  const gotrue={access_token:fixtureToken(pengguna.id),refresh_token:'fixture-only',expires_at:4102444800,expires_in:86400,token_type:'bearer',user:pengguna};
  await ctx.addCookies([{name:'sb-rxmbmnpcqvulyivkqtgi-auth-token',value:'base64-'+Buffer.from(JSON.stringify(gotrue)).toString('base64url'),url:origin}]);
 }
 const daftar=[{id:id(30),pengguna_id:id(92),konfigurasi_id:period.id,nomor:'QA-001',nama:'Pendaftar QA S2',telepon:'+62812345678',asal_sekolah:'Kampus Uji',kode_prodi:'MTI',status:tersimpan?'diterima':'dikirim',dasar_seleksi:'seleksi_s2',cara_kuliah:'tatap_muka',paket_biaya_id:null,cara_bayar_s2:'lunas',klaim_biaya_s2:'umum',rincian_biaya:simulasiS2('lunas'),hasil_pembiayaan:'langsung',gelombang_id:gelombang.id}];
 const riwayat=[],panggilan=[];
 const syarat={id:id(51),konfigurasi_id:period.id,tahap:2,nama:'Rapor',jenis:'rapor',keterangan:'Unggah rapor',format_berkas:['application/pdf'],urutan:1,aktif:true,wajib:true};
 const cors={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,PATCH,OPTIONS','access-control-allow-headers':'*','content-type':'application/json'};
 await ctx.route(fixture+'/**',async route=>{
  const req=route.request(),url=new URL(req.url());
  if(req.method()==='OPTIONS'){await route.fulfill({status:204,headers:cors});return}
  const ident=url.pathname.split('/').at(-1);
  const body=req.method()==='POST'?(req.postDataJSON()??{}):{};
  let value=[];
  if(url.pathname.startsWith('/auth/'))value=pengguna;
  else if(ident==='persyaratan_pmb'){
   if(req.method()==='PATCH'){
    assert.equal(url.searchParams.get('id'),'eq.'+syarat.id);
    assert.equal(url.searchParams.get('konfigurasi_id'),'eq.'+period.id);
    assert.equal(url.searchParams.get('aktif'),'eq.'+syarat.aktif);
    syarat.aktif=req.postDataJSON().aktif;
    panggilan.push([ident,syarat.aktif]);value=[{id:syarat.id}];
   }else value=[syarat];
  }else if(ident==='kode_negara_whatsapp')value=[{kode:'ID',nama:'Indonesia',awalan:'+62',aktif:true}];
  else if(url.pathname.includes('/rpc/')){
   panggilan.push([ident,body]);
   switch(ident){
    case 'simpan_tarif_kip_s1':value=body.p_prodi?1:3;break;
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
 page.setDefaultNavigationTimeout(45000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 return {ctx,page,panggilan,errors};
}
const field=(where,name)=>where.getByRole('combobox',{name,exact:true});

function simulasiS2(cara){return {...quote,skema_s2:true,cara_bayar_s2:cara,rincian:[],jadwal_s2:[]}}
async function aksiPengaturan(browser,width){
 const {ctx,page,panggilan,errors}=await buatHalaman(browser,width,'admin');
 const perubahan=()=>panggilan.filter(([nama])=>nama==='persyaratan_pmb').map(([,aktif])=>aktif);
 const tombol=(name,root=page)=>root.getByRole('button',{name,exact:true});
 const tab=name=>page.getByRole('tab',{name,exact:true});
 const pilih=name=>page.getByRole('menuitem',{name,exact:true});
 await page.goto(origin+'/admin');
 await tab('Persyaratan Berkas').click();
 const aksi=tombol('Aksi persyaratan Rapor');
 await aksi.click();
 const menu=page.getByRole('menu',{name:'Aksi persyaratan Rapor'});
 await menu.waitFor();
 assert(await menu.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight}));
 await pilih('Edit').click();
 await page.getByRole('heading',{name:'Edit persyaratan'}).waitFor();
 assert(await aksi.isDisabled());
 await tombol('Batal',page.locator('.persyaratan-editor')).click();
 const dialog=page.getByRole('dialog',{name:'Arsipkan persyaratan?'});
 const arsipkan=async()=>{
  await aksi.press('ArrowUp');
  await pilih('Arsipkan').waitFor();
  assert(await pilih('Arsipkan').evaluate(el=>el===document.activeElement));
  await page.keyboard.press('Enter');
  await dialog.waitFor();
 };
 await arsipkan();
 assert.equal(await dialog.evaluate(el=>getComputedStyle(el,'::backdrop').backdropFilter),'blur(8px)');
 await tombol('Batal',dialog).click();
 assert.deepEqual(perubahan(),[]);
 await arsipkan();await tombol('Arsipkan',dialog).click();
 await aksi.waitFor({state:'hidden'});
 await field(page.getByRole('group',{name:'Filter persyaratan berkas'}),'Status').selectOption('tidak');
 await aksi.click();await pilih('Aktifkan kembali').press('Enter');
 await aksi.waitFor({state:'hidden'});assert.deepEqual(perubahan(),[false,true]);
 await tab('Periode & Gelombang').click();await tombol('Edit Gelombang awal').click();
 await page.getByRole('heading',{name:'Ubah gelombang'}).waitFor();
 await page.goto(origin+'/admin/kode-negara');
 await tombol('Edit kode negara Indonesia').click();
 await page.getByRole('heading',{name:'Edit Indonesia'}).waitFor();
 assert.deepEqual(errors,[]);await ctx.close();
 console.log(width,'PASS pengaturan, menu persyaratan, edit, konfirmasi arsip, aktifkan kembali, gelombang, kode negara');
}
async function cWait(page){await page.waitForFunction(()=>document.querySelector('[aria-label="Total SPP sampai lulus"]').value.replace(/\D/g,'')==='12000000')}
async function tarifKip(browser,width){
 const nonKip=paketAktif.filter(p=>p.kelompok!=='kip');
 const kip=prodi.filter(p=>p.jenjang==='S1').flatMap((p,i)=>['menunggu','lolos','tidak_lolos'].map((h,j)=>({
  ...paket(300+i*3+j,p.kode,'kip','reguler',h),biaya_berkala:h==='tidak_lolos'?500000:0,ipi:h==='tidak_lolos'?1000000:0
 })));
 paketAktif.splice(0,paketAktif.length,...nonKip,...kip);
 const {ctx,page,panggilan,errors}=await buatHalaman(browser,width,'admin');
 await page.goto(origin+'/admin');await page.getByRole('tab',{name:'Paket Jalur',exact:true}).click();
 const list=page.getByRole('region',{name:'Paket dari Matriks'});
 await list.getByRole('button',{name:'Lihat biaya'}).first().waitFor();
 await field(list,'Gelombang paket').selectOption({label:'Semua gelombang'});
 await field(list,'Filter pembiayaan paket').selectOption('kip');
 await list.locator('tbody').getByText('Gelombang 2',{exact:true}).first().waitFor();
 assert.equal(await list.locator('tbody tr').count(),6);
 await list.getByRole('button',{name:'Atur tarif KIP'}).click();
 const editor=page.getByRole('region',{name:'Tarif KIP S1'});
 await editor.getByText('3 prodi × 2 gelombang').waitFor();
 const scope=field(editor,'Cakupan tarif KIP');
 assert.equal(await scope.locator('option').count(),4);
 await scope.selectOption('IF');
 await editor.getByText('1 prodi × 2 gelombang').waitFor();
 await scope.selectOption('');
 await editor.getByText('Tagihan pertama subsidi · Rp2.500.000').waitFor();
 await editor.getByRole('button',{name:'Dana kemahasiswaan + 1 bulan SPP'}).click();
 const save=editor.getByRole('button',{name:'Simpan tarif KIP',exact:true});
 assert(await save.isDisabled());
 assert.equal(await field(editor,'Bulan awal subsidi').inputValue(),'1');
 await editor.getByLabel('Dana kemahasiswaan',{exact:true}).fill('150000');
 await editor.getByText('Tagihan pertama subsidi · Rp650.000').waitFor();
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await editor.screenshot({path:(process.env.PMB_QA_ARTIFACTS||'../')+'/qa-tarif-kip-'+width+'.png'});
 await editor.getByLabel('SPP subsidi per bulan').fill('475000');
 await editor.getByLabel('Biaya pendaftaran KIP').fill('25000');
 await editor.getByText('Tagihan pertama subsidi · Rp625.000').waitFor();
 await save.click();
 const dialog=page.getByRole('dialog');
 await dialog.getByRole('button',{name:'Batal'}).click();
 const calls=()=>panggilan.filter(([n])=>n==='simpan_tarif_kip_s1');
 assert.equal(calls().length,0);
 await save.click();
 await dialog.getByRole('button',{name:'Simpan di rancangan'}).click();
 await page.getByText('Tarif KIP untuk 3 prodi S1',{exact:false}).waitFor();
 assert.equal(calls().length,1);
 const post=calls()[0][1];
 assert.equal(post.p_prodi,null);assert.equal(post.p_konfigurasi,period.id);
 assert.deepEqual(post.p_tarif,{biaya_berkala:475000,biaya_daftar:25000,ipi:0,kemahasiswaan:150000,bulan_awal:1});
 assert.deepEqual(post.p_sebelum,kip);
 kip.at(-1).biaya_berkala=425000;
 await page.reload();await page.getByRole('tab',{name:'Paket Jalur',exact:true}).click();
 await list.getByRole('button',{name:'Atur tarif KIP'}).click();
 await editor.getByText('Tarif saat ini berbeda.',{exact:false}).waitFor();
 assert(await save.isDisabled());
 await editor.getByRole('button',{name:'Gunakan tarif ini'}).last().click();
 assert.equal(await editor.getByLabel('SPP subsidi per bulan').inputValue(),'425.000');
 await editor.getByText('Tagihan pertama subsidi · Rp2.275.000').waitFor();
 assert(await save.isEnabled());
 await editor.getByRole('button',{name:'Batal'}).click();
 assert.equal(calls().length,1);
 assert.deepEqual(errors,[]);await ctx.close();
 console.log(width,'PASS tarif KIP S1, semua gelombang, cakupan, simulasi, konfirmasi');
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});
 const initial=structuredClone(paketAktif);
 try{for(const width of [390,1440]){
 closed.clear();
 await aksiPengaturan(browser,width);
 await tarifKip(browser,width);
 paketAktif.splice(0,paketAktif.length,...structuredClone(initial));
 const a=await buatHalaman(browser,width,'admin'),page=a.page;
 await page.goto(origin+'/admin');await page.getByRole('tab',{name:'Paket Jalur',exact:true}).click();
 const list=page.getByRole('region',{name:'Paket dari Matriks'});
 const availability=list.getByRole('combobox',{name:'Filter ketersediaan biaya paket'});
 await availability.selectOption('belum');
 await list.getByRole('button',{name:'Isi biaya',exact:true}).first().waitFor();
 assert.equal(await list.getByRole('button',{name:'Lihat biaya',exact:true}).count(),0);
 await availability.selectOption('sudah');
 await list.getByRole('button',{name:'Lihat biaya',exact:true}).first().waitFor();
 assert.equal(await list.getByRole('button',{name:'Isi biaya',exact:true}).count(),0);
 await list.getByRole('button',{name:'Reset filter (1)',exact:true}).click();
 assert.equal(await availability.inputValue(),'');

 await list.getByRole('combobox',{name:'Filter jalur masuk paket',exact:true}).selectOption('rpl');
 await list.getByRole('combobox',{name:'Filter kelas paket',exact:true}).selectOption('karyawan');
 await list.getByRole('combobox',{name:'Filter pembiayaan paket',exact:true}).selectOption('mandiri');
 await list.getByRole('combobox',{name:'Filter skema bayar paket',exact:true}).selectOption('bulanan');
 const filtered=list.locator('tbody tr');await filtered.first().waitFor();
 for(const row of await filtered.all()){
  const cells=await row.locator('td').allTextContents();
  assert(cells[0].startsWith('RPL'));assert.equal(cells[1],'Malam (Karyawan)');
  assert.equal(cells[2],'Mandiri');assert.equal(cells[3],'Bulanan');
 }
 await list.getByRole('combobox',{name:'Filter pembiayaan paket',exact:true}).selectOption('kip');
 await list.getByText('Tidak ada kombinasi yang sesuai filter.',{exact:false}).waitFor();
 assert.equal(await list.locator('tbody tr').count(),0);
 await list.getByRole('button',{name:'Reset filter (4)',exact:true}).click();
 await list.getByRole('button',{name:'Berikutnya',exact:true}).click();
 await list.getByText('Halaman 2 dari',{exact:false}).waitFor();
 await list.getByRole('combobox',{name:'Filter jalur masuk paket',exact:true}).selectOption('non_rpl');
 await list.getByText('Halaman 1 dari',{exact:false}).waitFor();
 await list.getByRole('button',{name:'Reset filter (1)',exact:true}).click();
 await list.getByRole('combobox',{name:'Program studi paket'}).selectOption('BD');
 await list.getByRole('combobox',{name:'Status biaya paket'}).selectOption('belum');
 await list.getByRole('button',{name:'Isi biaya',exact:true}).click();
 const edit=page.getByRole('region',{name:'Detail biaya paket'});
 await page.waitForFunction(()=>Array.from(document.querySelectorAll('[role="tab"]')).some(t=>t.textContent==='Matriks pilihan'&&t.disabled));
 assert(await page.getByRole('tab',{name:'Matriks pilihan',exact:true}).isDisabled());
 await edit.getByRole('textbox',{name:'Total SPP sampai lulus',exact:true}).fill('12000000');
 await edit.getByRole('textbox',{name:'IPI sekali bayar',exact:true}).fill('2000000');
 await edit.getByText('Dana kemahasiswaan sudah termasuk dalam IPI, sehingga tidak ditambahkan sebagai tagihan terpisah.').waitFor();
 assert.equal(await edit.getByRole('combobox',{name:'Kelas kuliah',exact:true}).count(),0);
 await edit.getByRole('checkbox',{name:'Biaya siap digunakan'}).check();
 assert(await edit.getByRole('button',{name:'Simpan biaya',exact:true}).isDisabled());
 await edit.getByRole('checkbox',{name:'Saya sudah memeriksa nominal',exact:false}).check();
 await edit.getByRole('button',{name:'Simpan biaya',exact:true}).click();
 await edit.getByRole('button',{name:'Edit biaya',exact:true}).waitFor();
 assert(await edit.getByRole('textbox',{name:'Total SPP sampai lulus',exact:true}).isDisabled());
 const saved=paketAktif.find(x=>x.kelompok==='mandiri');assert(saved);assert.equal(saved.satuan_berkala,'sekali');assert.equal(saved.gelombang_id,gelombang.id);
 const call=a.panggilan.find(([n])=>n==='simpan_paket_biaya_pmb');assert.equal(call[1].p_data.kunci_matriks,'BD|non_rpl|reguler|mandiri|-|lunas');assert.equal(call[1].p_data.kemahasiswaan,0);
 await edit.getByRole('button',{name:'Edit biaya',exact:true}).click();
 await edit.getByRole('textbox',{name:'Total SPP sampai lulus',exact:true}).fill('9999999');
 await edit.getByRole('button',{name:'Batal',exact:true}).click();
 await cWait(page);
 assert.equal(a.panggilan.filter(([n])=>n==='simpan_paket_biaya_pmb').length,1);
 await edit.getByRole('button',{name:'Tutup',exact:true}).click();
 await list.getByRole('combobox',{name:'Status biaya paket'}).selectOption('dibuka');
 assert.equal(await list.locator('tbody tr').filter({hasText:'Sekaligus'}).count(),1);
 assert.equal(await list.getByRole('button',{name:'Isi biaya',exact:true}).count(),0);
 await page.screenshot({path:(process.env.PMB_QA_ARTIFACTS||'../')+'/qa-paket-matriks-'+width+'.png',fullPage:true});
 assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 const rows=list.locator('tbody tr');
 if(width>800){for(const row of await rows.all()){assert((await row.boundingBox()).height<85,'Compact package row');}}
 const base=list.locator('tbody tr').filter({hasText:'Tarif Prodi'}).first();
 await base.getByRole('button',{name:'Lihat biaya'}).click();
 await page.getByRole('heading',{name:'Tarif per program studi',exact:true}).waitFor();
 await page.getByRole('tab',{name:'Pratinjau Biaya',exact:true}).click();
 const preview=page.getByRole('region',{name:'Pratinjau paket dari Matriks'});
 await preview.getByRole('combobox',{name:'Paket pratinjau'}).selectOption(saved.id);
 await preview.getByText('Sekaligus sampai lulus',{exact:true}).waitFor();
 assert.deepEqual(a.errors,[]);await a.ctx.close();
 const c=await buatHalaman(browser,width,'calon');
 await c.page.goto(origin+'/calon/pendaftaran');
 await c.page.getByRole('combobox',{name:'Program studi',exact:true}).selectOption('BD');
 await c.page.getByRole('combobox',{name:'Pilihan biaya',exact:true}).selectOption('mandiri');
 await c.page.getByText('Sekaligus sampai lulus',{exact:true}).waitFor();
 assert(await c.page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(c.errors,[]);await c.ctx.close();
 closed.set(gelombang.id+'BD|non_rpl|reguler|mandiri|-|semesteran',true);
 const landing=await buatHalaman(browser,width,null);await landing.page.goto(origin+'/');
 const form=landing.page.locator('.landing-cost-form').first();
 await form.scrollIntoViewIfNeeded();
 await form.getByRole('combobox',{name:'Program studi',exact:true}).selectOption('BD');
 await form.getByRole('combobox',{name:'Pembiayaan',exact:true}).selectOption('mandiri');
 await landing.page.getByText('Sekaligus sampai lulus.',{exact:true}).waitFor();
 assert.equal(await form.getByRole('combobox',{name:'Pilihan biaya',exact:true}).count(),0);
 assert.deepEqual(landing.errors,[]);await landing.ctx.close();
 console.log(width,'PASS admin: matriks -> biaya -> simpan/lock/edit/cancel; calon Mandiri Sekaligus; no page overflow');
 }}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
