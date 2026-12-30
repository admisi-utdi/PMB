const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const origin = process.env.PMB_QA_URL || 'http://127.0.0.1:3387';
assert(['localhost','127.0.0.1'].includes(new URL(origin).hostname));
const id = n => '00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const headers = {'access-control-allow-origin':'*','access-control-allow-headers':'*',
 'access-control-allow-methods':'GET,POST,PUT,PATCH,OPTIONS','content-type':'application/json'};
const user = {id:id(1),nama:'Admin Uji',email:'admin@fixture.invalid',peran:'admin',role:'authenticated',
 aktif:true,aud:'authenticated',factors:[],app_metadata:{},user_metadata:{}};
const access_token = [{alg:'HS256',typ:'JWT'},{sub:user.id,aud:user.aud,role:user.role,aal:'aal1',exp:4102444800}]
 .map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.fixture';
const session = {access_token,refresh_token:'fixture',expires_at:4102444800,expires_in:86400,token_type:'bearer',user};
const program = [{kode:'IF',nama:'Informatika',jenjang:'S1'},{kode:'SI',nama:'Sistem Informasi',jenjang:'S1'}];

async function periksa(browser,width) {
 const ctx=await browser.newContext({viewport:{width,height:820},isMobile:width<500,hasTouch:width<500,serviceWorkers:'block'});
 await ctx.addCookies([{name:'sb-rxmbmnpcqvulyivkqtgi-auth-token',url:origin,
  value:'base64-'+Buffer.from(JSON.stringify(session)).toString('base64url')}]);
 const nama='Calon Simulasi',catatan='Hasil wawancara terdahulu',alasan='Berpindah jalur atas permintaan sendiri';
 const peserta={id:null,nomor:null,nama,nik:'0011223344556677',nomor_kip:'0123456789012345678',status_portal:'belum_pmb',
  kode_prodi:null,kode_prodi_2:null,web1:'IF',web2:'SI',status_prodi:'belum',jenis_kip:null,nilai_tpa:87.5,
  jadwal_wawancara:'2027-02-17T10:00:00+07:00',hasil_wawancara:'lulus',catatan,revisi:id(20),riwayat_wawancara:[]};
 const simpan=[];
 await ctx.route('**/*',async r=>{
  const req=r.request(),url=new URL(req.url()),path=url.pathname;
  if(url.origin===origin&&!path.startsWith('/api/'))return r.continue();
  if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
  let data=[];
  if(path==='/auth/v1/user'||path==='/rest/v1/pengguna')data=user;
  if(path==='/rest/v1/konfigurasi_pmb')data=[{status:'terbit',tahun_akademik_mulai:2027,id:id(60)}];
  if(path==='/rest/v1/program_studi')data=program;
  if(path==='/rest/v1/pendaftaran')data={nama,nomor:peserta.nomor,kode_prodi:'IF'};
  if(path==='/rest/v1/data_awal_pendaftaran')data=[{email:'calon@fixture.invalid'}];
  if(path.endsWith('/daftar_pencocokan_kip_pmb'))data=peserta.id?{pmb:[peserta],impor:[]}:{pmb:[],impor:[peserta]};
  if(path.endsWith('/simpan_penilaian_portal_kip')){
   const x=req.postDataJSON();simpan.push(x);
   peserta.riwayat_wawancara=[{jadwal_lama:peserta.jadwal_wawancara,jadwal_baru:x.p_jadwal,
    hasil_lama:peserta.hasil_wawancara,catatan_lama:peserta.catatan,dicatat_pada:'2027-02-18T02:00:00Z'}];
   Object.assign(peserta,{jadwal_wawancara:x.p_jadwal,hasil_wawancara:x.p_hasil,catatan:x.p_catatan,revisi:id(21)});
   data=peserta.revisi;
  }
  if(path.endsWith('/simpan_penilaian_kip_pmb')){
   const x=req.postDataJSON();simpan.push(x);
   if(x.p_mundur)Object.assign(peserta,{alasan_mundur:x.p_catatan,mundur_pada:'2027-02-28',revisi:id(24)});
   else Object.assign(peserta,{hasil_wawancara:x.p_hasil,catatan:x.p_catatan,jenis_kip:x.p_jenis,
    prodi_dicalonkan:x.p_prodi,dicalonkan_pada:'2027-02-27',revisi:id(23)});
   data=peserta.revisi;
  }
  return r.fulfill({status:200,headers,body:JSON.stringify(data)});
 });
 const page=await ctx.newPage();
 page.setDefaultTimeout(16000);
 const tombol=label=>page.getByRole('button',{name:label,exact:true});
 const menu=tombol('Aksi '+nama),save=tombol('Simpan seleksi '+nama);
 const item=label=>page.getByRole('menuitem',{name:label,exact:true});
 const edit=item('Edit seleksi '+nama);
 async function pilih(label){
  await menu.click();
  await item(label).click();
  assert.equal(await page.getByRole('menu').count(),0);
 }
 const jadwal=page.getByLabel(/Jadwal wawancara/),hasil=page.getByLabel(/Hasil wawancara/);
 const notes=page.getByLabel('Catatan wawancara');
 const jenis=page.getByLabel('Jenis KIP '+nama),prodi=page.getByLabel('Pencalonan '+nama);
 async function cek(tahap){
  const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.app-page,.kip-antrean-scroll,dialog[open],.kip-wawancara,td[data-label=Aksi],[role=menu]')]
   .filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.tagName,e.className,e.clientWidth,e.scrollWidth]));
  assert.deepEqual(overflow,[],width+' px, '+tahap+': '+JSON.stringify(overflow));
  if(process.env.PMB_QA_DIR)await page.screenshot({path:process.env.PMB_QA_DIR+'/kip-jadwal-'+width+'-'+tahap+'.png'});
 }
 try {
  await page.goto(origin+'/admin/kip');
  await menu.click();
  await edit.waitFor();
  assert.equal(await page.getByRole('dialog').count(),0);
  await cek('menu');
  await page.keyboard.press('Escape');
  assert(await menu.evaluate(el=>el===document.activeElement));
  await pilih('Edit seleksi '+nama);
  await pilih('Isi wawancara');
  assert.equal(await notes.inputValue(),catatan);
  await jadwal.fill('2027-02-25T13:30');
  await page.getByText(/catatan lama masuk riwayat/i).waitFor();
  assert(await hasil.isDisabled()&&await notes.isDisabled());
  assert.equal(await hasil.inputValue(),'belum');
  assert.equal(await notes.inputValue(),'');
  await cek('jadwal-ulang');
  await save.click();
  await pilih('Lihat wawancara');
  const arsip=page.locator('details').filter({hasText:'Riwayat wawancara (1)'});
  await arsip.locator('summary').click();
  assert.match(await arsip.innerText(),/2027-02-17 10:00 WIB.*Lulus.*Hasil wawancara terdahulu/);
  assert.deepEqual(simpan,[{p_revisi:id(20),p_tahun:2027,p_nik:peserta.nik,p_jenis:null,p_nilai:87.5,
   p_jadwal:'2027-02-25T13:30:00+07:00',p_hasil:'belum',p_catatan:''}]);
  await cek('riwayat');

  // Sesudah NIK cocok petugas mengisi hasil ulang dan memilih jenis sebelum mencalonkan.
  Object.assign(peserta,{id:id(5),nomor:'PMB001',kode_prodi:'IF',kode_prodi_2:'SI',status_portal:'cocok',
   status_prodi:'cocok',bisa_dicalonkan:true,hasil_pembiayaan:'menunggu',status_pmb:'dikirim',
   riwayat_wawancara:null,revisi:id(22)});
  await page.reload();
  await page.getByText('PMB001',{exact:true}).waitFor();
  await pilih('Isi wawancara');
  await jenis.selectOption('reguler');
  assert(await prodi.isDisabled());
  await menu.click();
  assert(await item('Tidak lolos · '+nama).isDisabled());
  await page.keyboard.press('Escape');
  await jenis.selectOption('');
  assert(await jadwal.isDisabled());
  assert.equal(await hasil.inputValue(),'belum');
  await hasil.selectOption('lulus');
  await notes.fill('Wawancara kedua selesai');
  assert(await prodi.isDisabled());
  await jenis.selectOption('aspirasi');
  assert(await prodi.isEnabled());
  await prodi.selectOption('IF');
  await jenis.selectOption('');
  assert.equal(await prodi.inputValue(),'');
  assert(await prodi.isDisabled());
  await jenis.selectOption('aspirasi');
  await prodi.selectOption('SI');
  await cek('jenis');
  await save.click();
  await menu.click();
  await item('Berkas pencalonan').waitFor();
  assert.equal(simpan[1].p_jenis,'aspirasi');
  assert.equal(simpan[1].p_prodi,'SI');
  assert.equal(simpan[1].p_catatan,'Wawancara kedua selesai');
  await edit.click();
  await menu.click();
  await item('Catat pengunduran diri').waitFor();
  await cek('menu-edit');
  await item('Catat pengunduran diri').click();
  assert(await tombol('Catat mundur').isDisabled());
  await page.getByLabel('Alasan mundur').fill(alasan);
  await tombol('Catat mundur').click();
  const dialog=page.getByRole('dialog');
  await dialog.getByText(alasan).waitFor();
  await cek('konfirmasi');
  await dialog.getByRole('button',{name:'Catat pengunduran diri'}).click();
  await page.getByText('Mundur',{exact:true}).waitFor();
  assert.equal(simpan.length,3);
  assert.equal(simpan[2].p_mundur,true);
  assert.equal(simpan[2].p_catatan,alasan);
  await menu.click();
  await item('Lihat wawancara').waitFor();
  assert.equal(await edit.count(),0);
  assert.equal(await item('Catat pengunduran diri').count(),0);
  await item('Lihat wawancara').click();
  assert.equal(await notes.inputValue(),'Wawancara kedua selesai');
  await page.getByText('PMB001',{exact:true}).click();
  await dialog.getByText(alasan).waitFor();
  await page.keyboard.press('Escape');
  await tombol('Lihat detail '+nama).click();
  await dialog.getByText('Alasan mundur').waitFor();
  await dialog.getByText(alasan).waitFor();
  await cek('detail');
  console.log('PASS',width,'jadwal ulang, riwayat impor, jenis wajib, pencalonan, konfirmasi mundur dan detail');
 } catch(e){
  console.error('Gagal',width,page.url(),(await page.locator('body').innerText()).slice(-900));
  throw e;
 } finally {await ctx.close()}
}
async function main(){
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH});
 try {for(const width of [1366,390,320]) await periksa(browser,width)}
 finally {await browser.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
