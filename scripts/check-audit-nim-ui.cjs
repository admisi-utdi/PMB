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


(async()=>{const browser=await chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true});try{for(const width of [390,1440]){const {ctx,page,errors}=await buatHalaman(browser,width,'admin',{tersimpan:true});const send=(r,d)=>r.fulfill({status:200,contentType:'application/json',body:JSON.stringify(d)});const programs=[...prodi,{kode:'SI',nama:'Sistem Informasi',jenjang:'S1'},{kode:'TK',nama:'Teknik Komputer',jenjang:'S1'}];let fail=false;await ctx.route(fixture+'/rest/v1/program_studi?*',r=>send(r,programs));await ctx.route(fixture+'/rest/v1/konfigurasi_pmb?*',r=>send(r,[{tahun_akademik_mulai:2027,status:'terbit'},{tahun_akademik_mulai:2026,status:'arsip'}]));await ctx.route(fixture+'/rest/v1/rpc/audit_urutan_nim_pmb',r=>{if(fail)return r.fulfill({status:400,contentType:'application/json',body:JSON.stringify({message:'Koneksi uji gagal'})});const d=r.request().postDataJSON(),prefix=String(d.p_tahun).slice(-2)+(d.p_prodi==='MR'?'582':'541');return send(r,{prefix,rekam:d.p_prodi==='MR'?[{dikirim_pada:'2026-12-28T23:30:00Z',pembayaran_pendaftaran:{nominal:100000,status:'lunas',divalidasi_pada:'2026-12-29T01:23:00Z',metode:'manual'},pembayaran_registrasi:{nominal:3500000,status:'lunas',divalidasi_pada:'2026-12-29T03:10:00Z',metode:'va'},pindah_prodi:[{dari:'Informatika',ke:'Manajemen Ritel',dicatat_pada:'2026-12-29T02:00:00Z'}],nim:prefix+'0001',nama:'Pemilik Urutan 1',nomor_daftar:'2700001',pendaftaran_id:id(30),status:'berlaku',sumber:'penerbitan'},{pembayaran_registrasi:{nominal:0,status:'lunas',metode:'voucher_kip',divalidasi_pada:'2026-12-30T02:33:00Z'},nim:prefix+'1036',nama:'Pemilik Urutan 36',nomor_daftar:'2700036',pendaftaran_id:id(36),status:'berlaku',sumber:'penerbitan'},{nim:prefix+'0003',nama:'Nama Koreksi',nomor_daftar:'2700003',pendaftaran_id:id(3),status:'dicadangkan',sumber:'koreksi'},{nim:prefix+'0004',nama:'Pemilik Lama',nomor_daftar:'2700004',pendaftaran_id:id(4),status:'dilepas',sumber:'penerbitan'}]:[]})});await page.goto(origin+'/admin/audit-nim');await page.getByRole('tab',{name:'S1 Manajemen Ritel',exact:true}).click();const table=page.getByRole('table',{name:'Peta urutan NIM',exact:true});await table.getByText('Pemilik Urutan 1',{exact:true}).waitFor();assert.equal(await table.locator('tbody>tr').count(),20);await page.getByText('Urutan 1–20 dari 45 · Halaman 1 dari 3',{exact:true}).waitFor();assert(await table.getByText('Dicadangkan · koreksi',{exact:true}).isVisible());await table.getByText('Riwayat',{exact:true}).last().click();await table.getByText(/Pemilik Lama/).waitFor();await page.getByRole('button',{name:'Berikutnya',exact:true}).click();await table.getByText('Pemilik Urutan 36',{exact:true}).waitFor();
const kip=table.locator('tbody>tr').filter({hasText:'Pemilik Urutan 36'}).locator('details');
await kip.getByText('Riwayat',{exact:true}).click();
await kip.getByText('Lunas · KIP Kuliah (100%) · 30 Desember 2026 pukul 09.33 WIB',{exact:true}).waitFor();
assert.doesNotMatch(await kip.innerText(),/voucher|Tidak dikenakan biaya/i);
await page.getByRole('button',{name:'Berikutnya',exact:true}).click();assert.equal(await table.locator('tbody>tr').count(),5);await page.getByRole('tab',{name:'S1 Informatika',exact:true}).click();await page.getByText('Urutan 1–20 dari 35 · Halaman 1 dari 2',{exact:true}).waitFor();assert.equal(await table.locator('tbody>tr').count(),20);await page.getByRole('tab',{name:'S1 Manajemen Ritel',exact:true}).click();await table.getByText('Pemilik Urutan 1',{exact:true}).waitFor();await page.getByRole('combobox',{name:'Tahun akademik',exact:true}).selectOption('2026');await table.getByText('265820001',{exact:true}).waitFor();await page.getByRole('button',{name:'Muat ulang',exact:true}).click();await page.getByRole('button',{name:'Muat ulang',exact:true}).waitFor();assert.equal(await page.getByRole('combobox',{name:'Tahun akademik',exact:true}).inputValue(),'2026');assert.equal(await page.getByRole('tab',{name:'S1 Manajemen Ritel',exact:true}).getAttribute('aria-selected'),'true');assert.equal(await page.getByRole('tab').count(),6);assert.deepEqual(await table.getByRole('columnheader').allTextContents(),['Urutan','NIM','Nama','No Daftar','Kelas','Status']);
await page.getByRole('textbox',{name:'Filter nama',exact:true}).fill('pemilik urutan 36');await table.getByText('Pemilik Urutan 36',{exact:true}).waitFor();assert.equal(await table.locator('tbody>tr').count(),1);await page.getByRole('combobox',{name:'Filter kelas',exact:true}).selectOption('karyawan');await page.getByRole('combobox',{name:'Filter status',exact:true}).selectOption('terpakai');await page.getByRole('textbox',{name:'Filter NIM',exact:true}).fill('265821036');await page.getByRole('textbox',{name:'Filter No Daftar',exact:true}).fill('2700036');await page.getByRole('textbox',{name:'Filter urutan',exact:true}).fill('036');assert.equal(await table.locator('tbody>tr').count(),1);await page.getByRole('textbox',{name:'Filter nama',exact:true}).fill('tidak ada');await page.getByText('Tidak ada urutan yang sesuai dengan filter.',{exact:true}).waitFor();assert.equal(await table.locator('tbody>tr').count(),0);await page.getByRole('button',{name:'Reset filter (6)',exact:true}).click();assert.equal(await table.locator('tbody>tr').count(),20);await page.getByRole('combobox',{name:'Filter status',exact:true}).selectOption('dicadangkan');await table.getByText('Nama Koreksi',{exact:true}).waitFor();assert.equal(await table.locator('tbody>tr').count(),1);await page.getByRole('button',{name:'Reset filter (1)',exact:true}).click();
const first=table.locator('tbody>tr').first();await first.getByText('Riwayat',{exact:true}).click();const history=first.locator('details');await history.locator('li').filter({hasText:'Informatika → Manajemen Ritel'}).waitFor();assert((await history.textContent()).includes('29 Desember 2026 pukul 06.30 WIB'));assert((await history.textContent()).includes('29 Desember 2026 pukul 08.23 WIB · Manual'));assert((await history.textContent()).includes('29 Desember 2026 pukul 10.10 WIB · VA'));assert.equal(await first.getByText('Pemilik Urutan 1',{exact:true}).count(),1);assert.equal(await history.getByText('2700001',{exact:true}).count(),0);await first.scrollIntoViewIfNeeded();await page.screenshot({path:'tmp-audit-nim-history-'+width+'.png'});
fail=true;await page.getByRole('button',{name:'Muat ulang',exact:true}).click();await page.getByRole('alert').filter({hasText:'Snapshot sebelumnya tetap ditampilkan.'}).waitFor();assert(await table.getByText('265820001',{exact:true}).isVisible());const paging=await page.getByRole('navigation',{name:'Halaman audit NIM',exact:true}).boundingBox(),bounds=await table.boundingBox();assert(paging.y>=bounds.y+bounds.height);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);assert.deepEqual(errors,[]);await page.screenshot({path:'tmp-audit-nim-'+width+'.png',fullPage:true});console.log(width,'PASS six tabs, 20 rows/page, baseline35 and extension45, owners/history/reservation, year isolation, refresh preserves selection, failure retains snapshot, event history without duplicate current identity, combined filters/reset, no overflow');await ctx.close()}}finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
