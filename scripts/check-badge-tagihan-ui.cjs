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


const btn=(page,name)=>page.getByRole('button',{name,exact:typeof name==='string'});
const aksi=(page,name)=>page.getByRole('menuitem',{name,exact:true});
async function ujiMenuTagihan(page,width){
 const belum=btn(page,/^Aksi Biaya registrasi · 2700002/);
 await belum.click();
 await aksi(page,'Verifikasi manual').waitFor();
 const menu=page.getByRole('menu');
 const kotak=await menu.boundingBox();
 assert(kotak.x>=0&&kotak.x+kotak.width<=width&&kotak.y>=0&&kotak.y+kotak.height<=page.viewportSize().height);
 if(process.env.PMB_QA_DIR)await page.screenshot({path:process.env.PMB_QA_DIR+'/menu-tagihan-'+width+'.png'});
 await aksi(page,'Verifikasi manual').click();
 await page.getByRole('region',{name:'Verifikasi biaya registrasi · 2700002',exact:true}).waitFor();
 await belum.click();
 await aksi(page,'Tutup verifikasi').click();
 assert(await belum.evaluate(el=>el===document.activeElement));
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.salinan=JSON.parse(value)}}}));
 await btn(page,/^Salin JSON · Biaya registrasi · 2700001/).click();
 assert.equal(await page.evaluate(()=>window.salinan.id_tagihan_pmb),id(33));
 await belum.press('ArrowUp');
 assert(await aksi(page,'Salin JSON').evaluate(el=>el===document.activeElement));
 await page.keyboard.press('Enter');
 assert.equal(await page.evaluate(()=>window.salinan.id_tagihan_pmb),id(34));
 assert(await belum.evaluate(el=>el===document.activeElement));
 const lunas=btn(page,/^Aksi Biaya daftar · 2700001/);
 await lunas.click();
 await aksi(page,'Koreksi verifikasi').click();
 const dialog=page.getByRole('dialog',{name:'Batalkan verifikasi manual?'});
 await dialog.waitFor();
 assert.equal(await dialog.evaluate(el=>getComputedStyle(el,'::backdrop').backdropFilter),'blur(8px)');
 assert(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));
 assert(await btn(page,'Ya, batalkan verifikasi').isDisabled());
 await dialog.getByLabel('Alasan koreksi verifikasi manual *').fill('Referensi keliru');
 assert(await btn(page,'Ya, batalkan verifikasi').isEnabled());
 if(process.env.PMB_QA_DIR)await page.screenshot({path:process.env.PMB_QA_DIR+'/dialog-koreksi-'+width+'.png'});
 await btn(page,'Batal').click();
 assert(await lunas.evaluate(el=>el===document.activeElement));
}
async function ujiProspek(browser,width,peran){
 const {ctx,page,errors}=await buatHalaman(browser,width,peran);
 const p={id:id(41),nama:'Uji FU',email:'uji@fixture.invalid',whatsapp:'081234567890',dibuat_pada:'2027-01-09',status_tindak_lanjut:'baru',catatan_tindak_lanjut:'',sudah_mendaftar:false};
 const prospek=[p,{...p,nama:'Sudah PMB',id:id(42),sudah_mendaftar:true}];
 await ctx.route(fixture+'/rest/v1/rpc/daftar_prospek_pmb',r=>r.fulfill({json:{total:2,prospek}}));
 let hapus=0;
 await ctx.route('**/api/admin/calon-baru/hapus',r=>{hapus++;return r.fulfill({json:{pesan:'Simulasi'}})});
 await page.goto(origin+'/'+peran+'/calon-baru');
 const langsung=btn(page,'Catat tindak lanjut Sudah PMB');
 await langsung.waitFor();
 assert.equal(await langsung.getAttribute('aria-haspopup'),null);
 if(peran==='admin'){
  const tombol=btn(page,'Aksi Uji FU');
  await tombol.click();
  await aksi(page,'Hapus akun').waitFor();
  if(process.env.PMB_QA_DIR)await page.screenshot({path:process.env.PMB_QA_DIR+'/menu-fu-'+width+'.png'});
  await aksi(page,'Hapus akun').click();
  const dialog=page.getByRole('dialog',{name:'Hapus akun calon?'});
  await dialog.waitFor();
  assert.equal(await dialog.evaluate(el=>getComputedStyle(el,'::backdrop').backdropFilter),'blur(8px)');
  await btn(page,'Batal').click();
  assert.equal(hapus,0);
  await tombol.click();
  await aksi(page,'Catat tindak lanjut').click();
 }else{
  assert.equal(await page.locator('.prospek-table button[aria-haspopup=menu]').count(),0);
  await btn(page,'Catat tindak lanjut Uji FU').click();
 }
 const panel=page.getByRole('region',{name:'Tindak lanjut: Uji FU'});
 await panel.waitFor();
 assert(await panel.evaluate(el=>el===document.activeElement));
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.deepEqual(errors,[]);
 await ctx.close();
 console.log(width,peran,'PASS FU menu, konfirmasi hapus, izin, fokus dan tombol tunggal');
}
(async()=>{const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});try{for(const width of [390,1440]){const {ctx,page,errors,daftar}=await buatHalaman(browser,width,'admin',{tersimpan:true});let counts={pendaftar:5,pembayaran:2,nim:3};
const send=(r,d)=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(d)});
await ctx.route(fixture+'/rest/v1/rpc/badge_menu_petugas_pmb',r=>{const input=r.request().postDataJSON();if(input.p_baca)counts[input.p_baca]=0;return send(r,counts)});
const calon={nomor:'2700001',nama:'Calon Uji',telepon:'+628123456789',kode_prodi:'IF',status:'diterima'};
await ctx.route(fixture+'/rest/v1/tagihan?*',r=>send(r,[{id:id(32),pendaftaran_id:id(30),jenis:'pendaftaran',nominal:100000,status:'lunas',pembayar:'calon',kredit_pengalihan:0,divalidasi_pada:'2026-12-29T01:15:00Z',metode_pelunasan:'manual',jatuh_tempo:'2027-01-05',pendaftaran:calon},{id:id(33),pendaftaran_id:id(30),jenis:'kuliah_pertama',nominal:3500000,status:'lunas',pembayar:'calon',metode_pelunasan:'va',divalidasi_pada:'2026-12-29T02:20:00Z',jatuh_tempo:'2027-01-28',pendaftaran:calon},{id:id(34),pendaftaran_id:id(31),jenis:'kuliah_pertama',nominal:2500000,status:'belum_bayar',pembayar:'calon',jatuh_tempo:'2027-01-28',pendaftaran:{...calon,nomor:'2700002',nama:'Calon Pending'}}]));
await ctx.route(fixture+'/rest/v1/riwayat_verifikasi_pembayaran_pmb?*',r=>send(r,[{id:id(40),tagihan_id:id(32),tindakan:'verifikasi_manual',tanggal_bayar:'2026-12-29',dicatat_pada:'2026-12-29T01:15:00Z',nomor_referensi_keuangan:'REF-01',catatan:'Dikonfirmasi Keuangan'}]));
await page.goto(origin+'/admin/akun');if(width<1024)await page.getByRole('button',{name:'Buka menu',exact:true}).click();
await page.getByRole('button',{name:'Buka submenu Proses PMB',exact:true}).click();
await page.getByLabel('5 pendaftar baru belum dibuka',{exact:true}).waitFor();
await page.getByLabel('2 pembayaran baru belum dibuka',{exact:true}).waitFor();
await page.getByLabel('3 calon menunggu penerbitan NIM',{exact:true}).waitFor();
await page.getByRole('link',{name:/^Pembayaran/}).click();
await page.getByRole('combobox',{name:'Tampilkan',exact:true}).selectOption('semua');
await ujiMenuTagihan(page,width);
await page.getByText('VA',{exact:true}).waitFor();
await page.getByText('Manual',{exact:true}).waitFor();
await page.getByText(/29 Desember 2026 pukul 08.15 WIB/).waitFor();
const item=page.locator('.tagihan-item').first(),info=await item.locator('.tagihan-info').boundingBox(),actions=await item.getByRole('button').boundingBox();
assert(actions.x>=info.x+info.width+8,JSON.stringify({info,actions}));
assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);counts={pendaftar:6,pembayaran:1};
await page.evaluate(()=>window.dispatchEvent(new Event('focus')));if(width<1024)await page.getByRole('button',{name:'Buka menu',exact:true}).click();
await page.getByLabel('1 pembayaran baru belum dibuka',{exact:true}).waitFor();
await page.getByRole('link',{name:/^Pembayaran/}).click();
await page.waitForFunction(()=>!document.querySelector('[aria-label="1 pembayaran baru belum dibuka"]'));
assert.deepEqual(errors,[]);if(process.env.PMB_QA_DIR)await page.screenshot({path:process.env.PMB_QA_DIR+'/tmp-tagihan-badge-'+width+'.png',fullPage:true});
await page.goto(origin+'/admin/proses');
await page.locator('.proses-pmb-table').waitFor();daftar.push({...daftar[0],id:id(98),nomor:'2700099',nama:'Pendaftar Badge Baru'});counts.pendaftar=1;
await page.evaluate(()=>window.dispatchEvent(new Event('focus')));if(width<1024)await page.getByRole('button',{name:'Buka menu',exact:true}).click();
await page.getByLabel('1 pendaftar baru belum dibuka',{exact:true}).waitFor();
await page.getByRole('link',{name:/^Ringkasan proses/}).click();
await page.getByText('Pendaftar Badge Baru',{exact:true}).waitFor();console.log(width,'PASS unread menu badge, clear on open/reopen, focus update, side actions, manual/VA validation time, no overflow');
await ctx.close();for(const peran of ['admin','operator'])await ujiProspek(browser,width,peran)}}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
