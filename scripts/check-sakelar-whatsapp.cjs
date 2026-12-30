// Semua layanan eksternal diganti dengan simulasi lokal. Tidak ada pesan yang dikirim.
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const {PGlite}=require('@electric-sql/pglite');
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');

async function hakAkses(){
 const db=new PGlite();
 try{
  await db.exec(`
   create role anon; create role authenticated; create role service_role bypassrls;
   create schema pmb_private; create schema auth; grant usage on schema auth to authenticated;
   create table public.pengguna(id uuid primary key);
   insert into public.pengguna values('${id(1)}'),('${id(2)}'),('${id(3)}');
   create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid')::uuid$$;
   create function public.admin_pmb() returns boolean language sql stable as $$select auth.uid()='${id(1)}'$$;
   create function public.petugas_pmb() returns boolean language sql stable as $$select auth.uid() in ('${id(1)}','${id(2)}')$$;
  `);
  const file=fs.readdirSync('supabase/migrations').find(s=>s.endsWith('_sakelar_whatsapp_pmb.sql'));
  await db.exec(fs.readFileSync('supabase/migrations/'+file,'utf8'));
  const baca=()=>db.query('select aktif,revisi,diubah_pada from public.pengaturan_whatsapp_pmb where id=1').then(r=>r.rows[0]);
  const ubah=(aktif,revisi)=>db.query('update public.pengaturan_whatsapp_pmb set aktif=$1 where id=1 and revisi=$2 returning aktif,revisi,diubah_pada',[aktif,revisi]).then(r=>r.rows[0]);
  const awal=await baca();
  assert.equal(awal.aktif,false);
  await db.exec('set role anon');
  await assert.rejects(baca(),/permission denied/);
  await assert.rejects(ubah(true,awal.revisi),/permission denied/);
  await db.exec('reset role;set role service_role');
  assert.deepEqual(await baca(),awal);
  await db.exec(`reset role;set role authenticated;set test.uid='${id(3)}'`);
  assert.equal(await baca(),undefined);
  assert.equal(await ubah(true,awal.revisi),undefined);
  await db.exec(`set test.uid='${id(2)}'`);
  assert.deepEqual(await baca(),awal);
  assert.equal(await ubah(true,awal.revisi),undefined);
  await db.exec(`set test.uid='${id(1)}'`);
  const aktif=await ubah(true,awal.revisi);
  assert(aktif.aktif&&aktif.revisi!==awal.revisi);
  assert.equal(await ubah(false,awal.revisi),undefined,'Tab lama tidak dapat mengubah sakelar');
  assert.equal((await ubah(false,aktif.revisi)).aktif,false);
  await assert.rejects(db.exec('delete from public.pengaturan_whatsapp_pmb'),/permission denied/);
  await assert.rejects(db.exec('update public.pengaturan_whatsapp_pmb set revisi=gen_random_uuid()'),/permission denied/);
  await db.exec('reset role');
  assert.equal((await db.query('select diubah_oleh from public.pengaturan_whatsapp_pmb')).rows[0].diubah_oleh,id(1));
 }finally{await db.close()}
 console.log('PASS RLS, Admin ON/OFF, operator hanya baca, tab lama dan akses anonim/calon ditolak.');
}

async function pengiriman(){
 const env={PMB_WA_SIGNUP_ENABLED:'true',NEXT_PUBLIC_DRIVE_UPLOAD_ENABLED:'true',PMB_WA_ACCESS_TOKEN:'mock',
  PMB_WA_PHONE_NUMBER_ID:'1234567890',SUPABASE_SERVICE_ROLE_KEY:'mock',PMB_SMTP_HOST:'fixture.invalid',
  PMB_SMTP_PORT:'587',PMB_SMTP_USER:'mock',PMB_SMTP_APP_PASSWORD:'mock'};
 const meta=[],email=[];
 let aktif=false,revisi=id(1),gagalBaca=false,ubahSaatKirim=false,nim=null;
 const calon={id:id(5),nomor:'2700001',nama:'Calon Uji',telepon:'+628111111111',kode_prodi:'IF',
  konfigurasi_id:id(6),status:'diterima',hasil_pembiayaan:'lolos',mundur_pada:null};
 const nimBaru=()=>({nim:'2700010001',status_nim:'berlaku',diterbitkan_pada:'2027-01-02T00:00:00Z',id_drive:null,wa_nim_status:'belum_dikirim'});
 const db={
  from(table){
   let patch=null;
   function hasil(){
    switch(table){
     case 'pengaturan_whatsapp_pmb':
      if(gagalBaca)throw Error('Koneksi putus');
      return {data:{aktif,revisi,diubah_pada:'2027-01-01T00:00:00Z'}};
     case 'pengguna':return {data:null};
     case 'pendaftaran':return {data:calon};
     case 'tagihan':return {data:[]};
     case 'konfigurasi_pmb':return {data:{tahun_akademik_mulai:2027}};
     case 'program_studi':return {data:{nama:'Informatika',jenjang:'S1'}};
     case 'data_awal_pendaftaran':
      if(ubahSaatKirim)revisi=id(3);
      return {data:{email:'user@fixture.invalid'}};
     case 'penerbitan_nim_pmb':
      if(patch)Object.assign(nim,patch);
      return {data:nim?{...nim}:null};
     default:throw Error('Tabel belum disimulasikan '+table);
    }
   }
   const q={select:()=>q,eq:()=>q,neq:()=>q,is:()=>q,or:()=>q,gt:()=>q,limit:()=>q,abortSignal:()=>q,
    update:data=>{patch=data;return q},maybeSingle:hasil,single:hasil,then:fn=>fn(hasil())};
   return q;
  },
  rpc:async nama=>{
   if(nama==='terbitkan_nim_otomatis_pmb'){nim=nimBaru();return {data:[nim]}}
   assert(['jawab_tantangan_akun_pmb','ambil_kuota_otp_pmb'].includes(nama));return {data:true};
  },
  auth:{admin:{generateLink:async()=>{
   if(ubahSaatKirim)revisi=id(2);
   return {data:{properties:{email_otp:'12345678'}}};
  }}}
 };
 const auth={adminDb:()=>db,petugas:async()=>({user:{id:id(1)}})};
 const mocks={
  'server-only':{},'node:crypto':require('node:crypto'),'next/server':{NextResponse:Response},
  './pmb-auth':auth,'@/lib/server/pmb-auth':auth,
  '@/lib/server/request-security':{bacaTeks:r=>r.text(),bacaJson:r=>r.json(),galatPublik:()=>''},
  '@/lib/server/drive':{unggahDrive:async()=>'file-pdf'},'@/lib/server/folder-calon':{pastikanFolderCalon:async()=>({id:'map'})},
  '@/lib/server/bukti-nim':{buatBuktiNim:async()=>new Uint8Array()},
  '@/lib/server/konteks-surat':{konteksSurat:async()=>({})},
  '@/lib/server/syarat-surat-penerimaan':{biayaDaftarLunasUntukSurat:async()=>true},
  nodemailer:{createTransport:()=>({sendMail:async data=>email.push(data)})}
 };
 function load(file){
  const mod={exports:{}},js=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  vm.runInNewContext(js,{module:mod,exports:mod.exports,require:key=>{assert(Object.hasOwn(mocks,key),key);return mocks[key]},
   URL,Request,Response,AbortSignal,console,process:{env},fetch:async(url,init)=>{
    assert(url.startsWith('https://graph.facebook.com/'));meta.push(JSON.parse(init.body).template.name);
    return Response.json({messages:[{id:'simulasi'}]});
   }});
  return mod.exports;
 }
 mocks['@/lib/server/whatsapp-cloud']=load('src/lib/server/whatsapp-cloud.ts');
 mocks['./email-layout']=load('src/lib/server/email-layout.ts');
 mocks['@/lib/server/email-verifikasi']=load('src/lib/server/email-verifikasi.ts');
 const akun=load('src/app/api/akun/daftar/route.ts'),terbit=load('src/app/api/nim/route.ts');
 const req=data=>new Request('https://fixture.invalid/api',{method:'POST',headers:{Origin:'https://fixture.invalid'},body:JSON.stringify(data)});
 const daftar=async(kirimWa=true)=>{
  const count=email.length;
  const r=await akun.POST(req({nama:'Calon Uji',email:'uji@fixture.invalid',whatsapp:calon.telepon,jenisKelamin:'P',sandi:'Contoh123!',tantanganId:id(4),jawaban:9,setuju:true,kirimWa}));
  const data=await r.json();assert.equal(r.status,200,data.pesan);assert.equal(email.length,count+1);assert.equal(data.emailDikirim,true);
  assert.equal(email.at(-1).to.address,'uji@fixture.invalid');
  for(const s of [email.at(-1).html,email.at(-1).text])assert(s.includes('12345678')&&s.includes('10 menit'));
  return data;
 };
 const nimPost=async(kirim_wa=false)=>{
  const r=await terbit.POST(req({pendaftaran_id:calon.id,catatan:'Pemeriksaan lengkap',konfirmasi_pembayaran:true,kirim_wa}));
  const data=await r.json();assert.equal(r.status,200,data.pesan);assert.equal(nim.id_drive,'file-pdf');return data;
 };
 assert.deepEqual(await akun.GET().then(r=>r.json()),{viaServer:true,tersedia:false});
 assert((await daftar()).waNonaktif);
 await nimPost();await nimPost(true);
 assert.equal(nim.wa_nim_status,'belum_dikirim');
 aktif=true;gagalBaca=true;
 assert((await daftar()).waNonaktif);
 await nimPost(true);
 assert.equal(nim.wa_nim_status,'belum_dikirim');
 gagalBaca=false;
 assert.deepEqual(await akun.GET().then(r=>r.json()),{viaServer:true,tersedia:true});
 assert((await daftar(false)).waNonaktif);
 nim={...nimBaru(),diterbitkan_pada:'2026-12-01T00:00:00Z'};
 await nimPost();
 assert.equal(meta.length,0,'OFF, status tidak terbaca, PDF lama atau tab lama tidak boleh memicu pengiriman');
 ubahSaatKirim=true;
 assert((await daftar()).waNonaktif);
 await nimPost(true);
 assert.equal(nim.wa_nim_status,'belum_dikirim');
 assert.equal(meta.length,0,'Perubahan sakelar harus menghentikan pengiriman yang belum keluar');
 ubahSaatKirim=false;
 assert((await daftar()).waDikirim);
 await nimPost(true);
 assert.equal(nim.wa_nim_status,'diterima_meta');
 await nimPost(true);
 nim=null;await nimPost();
 assert.deepEqual(meta,['pendaftaran_pmb_26','info_nim_mahasiswa_baru','info_nim_mahasiswa_baru']);
 console.log('PASS simulasi OTP email/WA, NIM, PDF, kirim ulang, pergantian sakelar dan gangguan koneksi. Tidak ada pesan nyata.');
}
hakAkses().then(pengiriman).catch(e=>{console.error(e);process.exitCode=1});
