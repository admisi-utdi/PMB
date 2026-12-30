// Jalankan dengan PMB_QA_URL yang mengarah ke build lokal. Semua data calon disimulasikan.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const origin=new URL(process.env.PMB_QA_URL||'http://127.0.0.1:3388').origin;
assert(['127.0.0.1','localhost'].includes(new URL(origin).hostname));
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS','content-type':'application/json'};

async function periksa(browser,width){
 const ctx=await browser.newContext({viewport:{width,height:800},isMobile:width<500,hasTouch:width<500});
 const user={id:id(1),nama:'Calon Simulasi',email:'calon@fixture.invalid',peran:'calon',role:'authenticated',aktif:true,aud:'authenticated',factors:[],app_metadata:{},user_metadata:{full_name:'Calon Simulasi',whatsapp:'+628123456789',jenis_kelamin:'P'}};
 const token=[{alg:'HS256',typ:'JWT'},{sub:user.id,aud:'authenticated',role:'authenticated',aal:'aal1',exp:4102444800}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.fixture';
 const session={access_token:token,refresh_token:'fixture-only',expires_at:4102444800,expires_in:86400,token_type:'bearer',user};
 await ctx.addCookies([{name:'sb-rxmbmnpcqvulyivkqtgi-auth-token',value:'base64-'+Buffer.from(JSON.stringify(session)).toString('base64url'),url:origin}]);
 const prodi={kode:'SI',nama:'Sistem Informasi',jenjang:'S1'};
 const p={id:id(2),nomor:'QA001',nama:user.nama,asal_sekolah:'SMA Simulasi',kode_prodi:prodi.kode,prodi,status:'diterima',mundur_pada:null,
  hasil_pembiayaan:'lolos',rincian_biaya:{kelompok:'kip',hasil:'lolos',biaya_daftar:0,tagihan_pertama:0,pembayar:'program'}};
 const nim={terbit:true,aktif:false,ada_pdf:true};
 const awal={pendaftaran_id:p.id,jalur_masuk:'non_rpl',jenis_sekolah:'SMA',jurusan_sekolah:'IPA',nisn:'0091234567',nisn_pengganti:false};
 const kip={pendaftaran_id:p.id,nama_ibu_kandung:'Ibu Simulasi',nama_ayah:'Ayah Simulasi',whatsapp_ayah:'0812-3456-781',whatsapp_ibu:'628123456782',
  telepon_seluler_ibu:'+628123456783',telepon_seluler_ayah:'+628123456784'};
 const tagihan={id:id(3),pendaftaran_id:p.id,jenis:'kuliah_pertama',urutan:1,nominal:0,status:'lunas',pembayar:'program',rincian:[{kode:'kip',nominal:0}]};
 const tables={
  pengguna:user,program_studi:[prodi],pendaftaran:[p],tagihan:[tagihan],status_nim_pmb:[nim],
  data_awal_pendaftaran:awal,data_kip_pendaftaran:kip,registrasi_lanjutan:null,berkas_tahap3_pmb:[],
  penerbitan_nim_pmb:{email_aktivasi_status:'terkirim',nim:'275120001'},surat_penerimaan_pmb:{id_drive:'simulasi'},status_seleksi_kip_calon_pmb:null
 };
 const alamat={alamat:'Jalan Uji 13',provinsi:'Provinsi Uji',kabupaten:'Kabupaten Uji',kecamatan:'Kecamatan Uji',desa_kelurahan:'Kelurahan Uji'};
 for(const [key,value] of Object.entries(alamat))awal[key+'_tinggal']=value;
 Object.assign(awal,{status_kelulusan:'sudah_lulus',tahun_lulus:2024});
 const paket={id:id(5),konfigurasi_id:id(4),kode_prodi:prodi.kode,gelombang_id:null,nama:'KIP Kuliah',kelompok:'kip',hasil:'menunggu',aktif:true,kelas:'reguler',jalur:'non_rpl',program:'KIP',biaya_daftar:0};
 Object.assign(tables,{
  konfigurasi_pmb:[{id:id(4),status:'terbit',nama:'PMB Simulasi',tahun_akademik_mulai:2027,semester_masuk:'ganjil'}],
  gelombang_aktif_pmb:id(6),gelombang_pmb:{id:id(6),seleksi_tutup:[]},paket_biaya_pmb:[paket],
  matriks_pilihan_pmb:[{kode:prodi.kode,buka:true,paket_id:paket.id}],
  hitung_paket_biaya_pmb:{...paket,menunggu_hasil:true,paket_id:paket.id,nama_paket:paket.nama,rincian:[],jadwal_ipi:[]}
 });
 let tersimpan,jumlahSimpan=0,percobaan=0;
 await ctx.route('**/*',r=>{
  const req=r.request(),url=new URL(req.url());
  if(url.origin===origin&&!url.pathname.startsWith('/api/'))return r.continue();
  if(req.method()==='OPTIONS')return r.fulfill({status:204,headers});
  const table=url.pathname.split('/').at(-1);
  let result=url.pathname==='/auth/v1/user'?user:Object.hasOwn(tables,table)?tables[table]:[];
  if(!tables.pendaftaran.length&&['tagihan','data_awal_pendaftaran','data_kip_pendaftaran','registrasi_lanjutan','surat_penerimaan_pmb'].includes(table))result=[];
  if(table==='program_studi'&&url.searchParams.has('kode'))result=prodi;
  if(table==='simpan_registrasi_lanjutan'){jumlahSimpan++;tersimpan=req.postDataJSON().p_data;}
  if(url.pathname==='/api/nim/aktivasi'){
   if(++percobaan===1)return r.fulfill({status:503,headers,body:JSON.stringify({aktif:false,pesan:'Aktivasi tertunda.'})});
   nim.aktif=true;
   tables.penerbitan_nim_pmb.email_aktivasi_status=percobaan===2?'gagal':'terkirim';
   result={aktif:true,email:tables.penerbitan_nim_pmb.email_aktivasi_status};
  }
  return r.fulfill({status:200,headers,body:JSON.stringify(result)});
 });
 const page=await ctx.newPage(),errors=[];
 page.setDefaultTimeout(8000);
 page.on('pageerror',e=>errors.push(e.message));
 const main=page.locator('main');
 const ayah=main.getByRole('group',{name:'Data ayah',exact:true});
 const ibu=main.getByRole('group',{name:'Data ibu',exact:true});
 const alamatAyah=ayah.getByLabel(/^Alamat jalan/);
 const alamatIbu=ibu.getByLabel(/^Alamat jalan/);
 const telAyah=ayah.locator('input[type="tel"]');
 const telIbu=ibu.locator('input[type="tel"]');
 const salin=main.getByRole('button',{name:/Gunakan alamat calon/});
 const nisn=main.locator('input[aria-describedby="petunjuk-nisn-tahap3"]');
 try{
  tables.pendaftaran=[];
  await page.goto(origin+'/calon/pendaftaran');
  await main.getByRole('combobox',{name:'Program studi',exact:true}).selectOption(prodi.kode);
  const wa=main.getByLabel('Nomor WhatsApp',{exact:true});
  const seluler=main.getByLabel(/^Nomor telepon seluler calon/);
  await main.locator('input[type="tel"][value="'+user.user_metadata.whatsapp+'"]').first().waitFor();
  assert.equal(await seluler.inputValue(),user.user_metadata.whatsapp);
  await wa.fill('+628888888888');
  assert.equal(await seluler.inputValue(),'+628888888888');
  await seluler.fill('+628111111111');
  await wa.fill('+628222222222');
  assert.equal(await seluler.inputValue(),'+628111111111');
  await seluler.fill('');
  await wa.fill('+628333333333');
  assert.equal(await seluler.inputValue(),'');
  assert(await seluler.evaluate(el=>el.validity.valueMissing));
  tables.pendaftaran=[p];
  await page.goto(origin+'/calon/registrasi');
  await ayah.waitFor();
  assert.equal(await nisn.inputValue(),awal.nisn);
  assert.equal(await ayah.getByLabel(/^Nama lengkap/).inputValue(),kip.nama_ayah);
  assert.equal(await ibu.getByLabel(/^Nama lengkap/).inputValue(),kip.nama_ibu_kandung);
  assert.equal(await telAyah.inputValue(),'+628123456781');
  assert.equal(await telIbu.inputValue(),'+628123456782');
  const sekolah=main.getByRole('group',{name:'Data pendidikan dari pendaftaran'});
  for(const value of [p.asal_sekolah,awal.jurusan_sekolah,String(awal.tahun_lulus)])assert((await sekolah.innerText()).includes(value));
  assert.equal(await alamatAyah.inputValue(),'');
  assert.equal(await alamatIbu.inputValue(),'');
  assert.equal(await salin.count(),2);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await ayah.getByRole('button',{name:/Gunakan alamat calon/}).click();
  assert.equal(await alamatAyah.inputValue(),alamat.alamat);
  assert.equal(await alamatIbu.inputValue(),'');
  await alamatIbu.fill('Jalan Ibu 22');
  assert.equal(await salin.count(),0);
  await main.getByLabel(/^Jumlah saudara kandung/).fill('0');
  await main.getByRole('button',{name:'Simpan dan aktifkan NIM'}).click();
  await main.getByRole('alert').filter({hasText:'Aktivasi tertunda.'}).waitFor();
  assert.equal(page.url(),origin+'/calon/registrasi');
  await main.getByRole('button',{name:'Lanjutkan aktivasi'}).click();
  await page.waitForURL(origin+'/calon');
  await main.getByRole('heading',{name:'NIM aktif',exact:true}).waitFor();
  assert.equal(jumlahSimpan,1,'Aktivasi ulang tidak mengirim ulang formulir');
  for(const [key,value] of Object.entries(alamat))assert.equal(tersimpan[key+'_ayah'],value);
  assert.equal(tersimpan.alamat_ibu,'Jalan Ibu 22');
  assert(!tersimpan.provinsi_ibu);
  assert.equal(tersimpan.telepon_ayah,'+628123456781');
  assert.equal(tersimpan.tahun_lulus,'2024');
  assert.equal(tersimpan.nisn,awal.nisn);

  // Hasil koreksi registrasi, termasuk telepon yang sengaja dikosongkan, harus bertahan.
  tables.registrasi_lanjutan={...tersimpan,nama_ayah:'Ayah Koreksi',telepon_ayah:null,telepon_ibu:'+628111111111',tahun_lulus:2023,kelengkapan_s1_pada:'2025-01-01'};
  await page.goto(origin+'/calon/registrasi');
  await main.getByRole('button',{name:'Kirim email aktivasi'}).click();
  await main.getByText('Email aktivasi telah dikirim.',{exact:true}).waitFor();
  assert.equal(page.url(),origin+'/calon/registrasi','Kirim ulang email tetap di formulir');
  await main.getByRole('button',{name:'Ubah',exact:true}).click();
  assert.equal(await ayah.getByLabel(/^Nama lengkap/).inputValue(),'Ayah Koreksi');
  assert.equal(await telAyah.inputValue(),'');
  assert.equal(await telIbu.inputValue(),'+628111111111');
  assert.equal(await salin.count(),0);
  assert.equal(await alamatIbu.inputValue(),'Jalan Ibu 22');
  assert.match(await sekolah.innerText(),/2023/);

  tables.registrasi_lanjutan=null;
  nim.aktif=false;
  kip.whatsapp_ayah='nomor-salah';
  kip.telepon_seluler_ayah='-08123456781';
  await page.reload();
  assert.equal(await telAyah.inputValue(),'nomor-salah');
  await main.getByLabel(/^Jumlah saudara kandung/).fill('0');
  tersimpan=null;
  await main.getByRole('button',{name:'Simpan dan aktifkan NIM'}).click();
  await main.getByRole('alert').filter({hasText:/Gunakan format internasional/}).first().waitFor();
  assert.equal(tersimpan,null);

  tables.data_kip_pendaftaran=null;
  awal.jalur_masuk='rpl';
  awal.status_kelulusan='kelas_12';
  await page.reload();
  const tahun=main.getByLabel(/^Tahun lulus/);
  assert.equal(await tahun.inputValue(),'');
  assert.equal(await nisn.inputValue(),awal.nisn);
  awal.status_kelulusan='sudah_lulus';
  prodi.jenjang='S2';
  await page.reload();
  assert.equal(await tahun.inputValue(),'2024');
  assert.equal(await nisn.count(),0);
  assert.deepEqual(errors,[]);
  console.log('PASS',width,'isian KIP, NISN, kontak, alamat sesuai pilihan, koreksi, validasi nomor dan tahun lulus.');
 }finally{await ctx.close()}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
 try{for(const width of [1366,390,320])await periksa(browser,width)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
