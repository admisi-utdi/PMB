// Gunakan build lokal. Semua permintaan data, unggahan, dan aktivasi disimulasikan.
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const origin=new URL(process.env.PMB_QA_URL||'http://127.0.0.1:3388').origin;
assert(['127.0.0.1','localhost'].includes(new URL(origin).hostname));
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const headers={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'GET,POST,OPTIONS','content-type':'application/json'};

async function periksa(browser,width){
 const prodi={kode:'SI',nama:'Sistem Informasi',jenjang:'S1'};
 const p={id:id(2),nomor:'QA001',nama:'Calon Simulasi',asal_sekolah:'SMA Simulasi',kode_prodi:prodi.kode,prodi,
  status:'diterima',mundur_pada:null,hasil_pembiayaan:'lolos',
  rincian_biaya:{kelompok:'kip',hasil:'lolos',biaya_daftar:0,tagihan_pertama:0,pembayar:'program'}};
 const nim={terbit:true,aktif:false,ada_pdf:true};
 const kip={pendaftaran_id:p.id,nisn:'0091234567',nama_ibu_kandung:'Ibu Simulasi',nama_ayah:'Ayah Simulasi',
  whatsapp_ayah:'+628123456781',whatsapp_ibu:'+628123456782'};
 const pdf=['application/pdf','image/jpeg','image/png'];
 const lokasi=n=>id(1)+'/drive/simulasi-'+n;
 const foto={jenis:'pas_foto',nama:'Pas foto',format_berkas:['image/jpeg','image/png'],berkas_id:id(10),nama_asli:'foto.jpg',lokasi_berkas:lokasi(10),status:'menunggu',revisi:id(10)};
 const kk={jenis:'kartu_keluarga',nama:'Kartu Keluarga',format_berkas:pdf,berkas_id:id(11),nama_asli:'kk-kip.pdf',lokasi_berkas:lokasi(11),status:'sesuai',revisi:null};
 const surat={jenis:'surat_bebas_narkoba',nama:'Surat Keterangan Bebas Narkoba',format_berkas:pdf,berkas_id:null,nama_asli:null,lokasi_berkas:null,status:'belum_unggah',revisi:null};
 const tables={
  program_studi:[prodi],pendaftaran:[p],status_nim_pmb:[nim],penerbitan_nim_pmb:{email_aktivasi_status:'terkirim',nim:'275120001'},
  tagihan:[{id:id(3),pendaftaran_id:p.id,jenis:'kuliah_pertama',urutan:1,nominal:0,status:'lunas',pembayar:'program',rincian:[{kode:'kip',nominal:0}]}],
  data_awal_pendaftaran:{pendaftaran_id:p.id,jalur_masuk:'non_rpl',jenis_sekolah:'SMA',jurusan_sekolah:'IPA',nisn:null,nisn_pengganti:false},
  data_kip_pendaftaran:kip,registrasi_lanjutan:null,surat_penerimaan_pmb:{id_drive:'simulasi'},status_seleksi_kip_calon_pmb:null,
  berkas_tahap3_pmb:[foto,kk,surat].map(b=>Object.assign(b,{wajib:true,keterangan:'',catatan:''})),
  antrean_berkas_tahap3_pmb:[{id:p.id,nomor:p.nomor,nama:p.nama,prodi:prodi.nama,menunggu:2,perbaiki:0,sesuai:1}]
 };
 const unggahan=[],simpan=[],aktivasi=[],pemeriksaan=[],errors=[];

 async function buka(peran,path,tes){
  const ctx=await browser.newContext({viewport:{width,height:820},isMobile:width<500,hasTouch:width<500,reducedMotion:'reduce'});
  const user={id:id(peran==='admin'?5:1),nama:peran==='admin'?'Admin Uji':p.nama,email:peran+'@fixture.invalid',peran,role:'authenticated',aktif:true,aud:'authenticated',factors:[],app_metadata:{},user_metadata:{}};
  const token=[{alg:'HS256',typ:'JWT'},{sub:user.id,aud:'authenticated',role:'authenticated',aal:'aal1',exp:4102444800}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.fixture';
  const session={access_token:token,refresh_token:'fixture-only',expires_at:4102444800,expires_in:86400,token_type:'bearer',user};
  await ctx.addCookies([{name:'sb-rxmbmnpcqvulyivkqtgi-auth-token',value:'base64-'+Buffer.from(JSON.stringify(session)).toString('base64url'),url:origin}]);
  await ctx.route('**/*',route=>{
   const req=route.request(),url=new URL(req.url()),table=url.pathname.split('/').at(-1);
   if(url.origin===origin&&!url.pathname.startsWith('/api/'))return route.continue();
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   let result=Object.hasOwn(tables,table)?tables[table]:[];
   if(table==='pengguna'||url.pathname==='/auth/v1/user')result=user;
   if(table==='program_studi'&&url.searchParams.has('kode'))result=prodi;
   if(url.pathname==='/api/berkas'&&req.method()==='POST'){
    unggahan.push(req.postDataBuffer().toString());
    result={lokasi:lokasi(12)};
   }
   if(table==='simpan_registrasi_lanjutan'){
    const input=req.postDataJSON();
    simpan.push(input);
    tables.registrasi_lanjutan={...input.p_data,pendaftaran_id:p.id,kelengkapan_s1_pada:'2027-01-01'};
    Object.assign(surat,{berkas_id:id(12),nama_asli:'surat.pdf',lokasi_berkas:lokasi(12),status:'menunggu',revisi:id(12)});
    result=null;
   }
   if(url.pathname==='/api/nim/aktivasi'){
    aktivasi.push(req.postDataJSON());
    nim.aktif=true;
    result={aktif:true,email:'terkirim'};
   }
   if(table==='periksa_berkas_tahap3_pmb'){
    pemeriksaan.push(req.postDataJSON());
    result=null;
   }
   return route.fulfill({status:200,headers,body:JSON.stringify(result)});
  });
  const page=await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror',e=>errors.push(e.message));
  const main=page.locator('main');
  async function cekTampilan(langkah){
   assert(await main.evaluate(m=>[document.documentElement,m].every(el=>el.scrollWidth<=el.clientWidth+1)),'Overflow '+langkah+' '+width);
   if(process.env.PMB_QA_DIR)await page.screenshot({path:process.env.PMB_QA_DIR+'/pakai-ulang-'+langkah+'-'+width+'.png'});
  }
  try{
   await page.goto(origin+path);
   await tes(main,cekTampilan,page);
  }finally{await ctx.close()}
 }

 await buka('calon','/calon/registrasi',async(main,cekTampilan,page)=>{
  const input=main.getByLabel(/^Surat Keterangan Bebas Narkoba/);
  await input.waitFor();
  assert.equal(await main.locator('input[type=file]').count(),1);
  const grup=main.getByRole('group',{name:'Berkas registrasi',exact:true});
  for(const b of [foto,kk])await grup.getByText(b.nama,{exact:true}).waitFor();
  await grup.getByText(/dari pendaftaran/i).waitFor();
  await grup.getByText(/diverifikasi di KIP/i).waitFor();
  assert.equal(await main.locator('input[aria-describedby="petunjuk-nisn-tahap3"]').inputValue(),kip.nisn);
  await main.getByLabel(/^Jumlah saudara kandung/).fill('1');
  await input.scrollIntoViewIfNeeded();
  await cekTampilan('calon');
  const tombol=main.getByRole('button',{name:'Simpan dan aktifkan NIM'});
  await tombol.click();
  await main.getByRole('alert').filter({hasText:'Periksa isian yang ditandai merah'}).waitFor();
  assert.equal(await input.getAttribute('aria-invalid'),'true');
  assert.equal(await input.getAttribute('aria-describedby'),'galat-berkas-'+surat.jenis);
  await grup.getByText('Unggah '+surat.nama+'.',{exact:true}).waitFor();
  assert.equal(simpan.length+unggahan.length+aktivasi.length,0,'Surat wajib sebelum simpan');
  await input.setInputFiles({name:'surat.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-1.4\n%%EOF')});
  await tombol.click();
  await page.waitForURL(origin+'/calon');
  await page.locator('[data-jenis="sukses"]').getByText('NIM Anda berhasil diaktifkan.').waitFor();
  await main.getByRole('heading',{name:'Beranda calon',exact:true}).waitFor();
  await main.getByRole('heading',{name:'NIM aktif',exact:true}).waitFor();
  await main.getByText(tables.penerbitan_nim_pmb.nim,{exact:true}).first().waitFor();
  await page.goto(origin+'/calon/registrasi');
  await main.getByRole('link',{name:'Lihat NIM',exact:true}).waitFor();
  assert.equal(unggahan.length,1);
  assert.match(unggahan[0],/surat_bebas_narkoba/);
  assert.equal(simpan.length,1);
  assert.equal(simpan[0].p_pendaftaran,p.id);
  const data=simpan[0].p_data;
  assert.deepEqual(data.berkas_registrasi,[{jenis:surat.jenis,nama:'surat.pdf',lokasi:lokasi(12)}]);
  assert.equal(data.nisn,kip.nisn);
  assert.equal(data.nama_ayah,kip.nama_ayah);
  assert.equal(data.nama_ibu,kip.nama_ibu_kandung);
  assert.equal(data.telepon_ayah,kip.whatsapp_ayah);
  assert.equal(data.telepon_ibu,kip.whatsapp_ibu);
  assert.deepEqual(aktivasi,[{pendaftaran_id:p.id}]);
  const panel=main.locator('#berkas-tahap3');
  await panel.locator('article').filter({hasText:kk.nama}).locator('[data-status="sesuai"]').waitFor();
  assert.equal(await panel.locator('input[type=file]').count(),0);
 });

 await buka('admin','/admin/berkas-tahap-3',async(main,cekTampilan)=>{
  await main.getByRole('button',{name:'Periksa berkas',exact:true}).click();
  const kartu=main.getByRole('article',{name:kk.nama,exact:true});
  await kartu.getByText(kk.nama_asli,{exact:true}).waitFor();
  assert(await kartu.getByRole('button',{name:/Lihat berkas/}).isEnabled());
  assert.equal(await kartu.locator('textarea:enabled,button:enabled').count(),1,'KK terverifikasi hanya boleh dilihat');
  for(const b of [foto,surat]){
   const item=main.getByRole('article',{name:b.nama,exact:true});
   await item.getByText('Menunggu pemeriksaan',{exact:true}).waitFor();
   assert(await item.getByRole('button',{name:/Tandai sesuai/}).isEnabled());
  }
  await kartu.scrollIntoViewIfNeeded();
  await cekTampilan('admin');
  await main.getByRole('button',{name:'Tandai sesuai · '+foto.nama,exact:true}).click();
  await main.getByText('Berkas ditandai sesuai.',{exact:true}).waitFor();
  assert.deepEqual(pemeriksaan,[{p_id:p.id,p_berkas:foto.berkas_id,p_revisi:foto.revisi,p_status:'sesuai',p_catatan:''}]);
 });
 assert.deepEqual(errors,[]);
 console.log('PASS',width,'KIP, data keluarga dan NISN terisi, satu unggahan surat, aktivasi, KK hanya dilihat, foto dan surat dapat diperiksa');
}

(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true});
 try{for(const width of [1366,390,320])await periksa(browser,width)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
