const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),ts=require('typescript');
function load(file,mocks){const m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:m,exports:m.exports,require:n=>{if(n in mocks)return mocks[n];throw Error('Unexpected dependency '+n)},Request,Response,console:{warn(){}},Date,Intl});return m.exports;}
(async()=>{
 const emailJobs=['pendaftaran','koreksi_kip','koreksi_tahap3','lewati'].map((jenis,i)=>({id:String(i),kunci:'lease'+i,jenis}));
 const results=[],sent=[];let retry=true;
 const email=load('src/lib/server/antrean-email.ts',{
  'server-only':{},
  './pmb-auth':{adminDb:()=>({rpc:async(name,args)=>{
   if(name==='ambil_email_calon_pmb')return {data:emailJobs.shift()};
   assert.equal(name,'selesaikan_email_calon_pmb');
   assert.equal(args.p_kunci,'lease'+args.p_id);
   if(retry){retry=false;return {error:true}}
   results.push(args.p_hasil);return {data:true};
  }})},
  './email-notifikasi':{kirimPesanNotifikasi:async t=>{
   sent.push(t.jenis);
   if(t.jenis==='koreksi_kip')throw {command:'DATA'};
   if(t.jenis==='koreksi_tahap3')throw {command:'DATA',responseCode:451};
  }}
 });
 await email.jalankanAntreanEmail('satu');
 assert.equal(sent.length,1);
 await email.jalankanAntreanEmail();
 assert.deepEqual(sent,['pendaftaran','koreksi_kip','koreksi_tahap3']);
 assert.deepEqual(results,['terkirim','cek_smtp','gagal','lewati']);
 console.log('PASS antrean email, pengulangan konfirmasi tanpa mengirim dua kali, SMTP terputus, kegagalan sementara dan catatan usang.');
 const job={pendaftaran_id:'11111111-1111-4111-8111-111111111111',kunci:'lease',versi:1};let fail=false,acks=[],moves=[];
 let prosesRpl=0;
 const worker=load('src/lib/server/antrean-drive.ts',{'server-only':{},'./antrean-email-rpl':{jalankanAntreanEmailRpl:async()=>{prosesRpl++}},'./antrean-kip':{jalankanAntreanKip:async()=>{}},'./antrean-email':{jalankanAntreanEmail:async()=>{}},'./pmb-auth':{adminDb:()=>({rpc:async(n,p)=>n==='ambil_antrean_drive_pmb'?{data:[job]}:(acks.push(p),{data:true})})},'./dokumen-koreksi':{perbaruiDokumenKoreksi:async()=>{}},'./folder-calon':{rapikanBerkasCalon:async id=>{moves.push(id);if(fail)throw Error('offline')}}});
 await worker.jalankanAntreanDrive();assert.equal(prosesRpl,1);assert.equal(acks.at(-1).p_berhasil,true);fail=true;await worker.prosesAntreanDrive();assert.equal(acks.at(-1).p_berhasil,false);assert.equal(acks.at(-1).p_kunci,job.kunci);
 let scheduled=[],ran=0,authorized=true;
 const internal=load('src/app/api/internal/drive/route.ts',{'next/server':{after:fn=>scheduled.push(fn)},'@/lib/server/pmb-auth':{adminDb:()=>({rpc:async()=>({data:authorized})})},'@/lib/server/antrean-drive':{jalankanAntreanDrive:async()=>{ran++}}});
 assert.equal((await internal.POST(new Request('https://fixture/api',{method:'POST'}))).status,401);
 const req=()=>new Request('https://fixture/api',{method:'POST',headers:{Authorization:'Bearer '+'a'.repeat(64)}});
 authorized=false;assert.equal((await internal.POST(req())).status,401);authorized=true;assert.equal((await internal.POST(req())).status,202);assert.equal(ran,0,'response must not wait for Drive');await scheduled.pop()();assert.equal(ran,1);
 let loggedIn=true,owns=true;
 const route=load('src/app/api/berkas/rapikan/route.ts',{'next/server':{NextResponse:{json:(v,o)=>Response.json(v,o)},after:fn=>scheduled.push(fn)},'@/lib/server/request-security':{bacaJson:r=>r.json()},'@/lib/server/pmb-auth':{session:async()=>loggedIn?{db:{from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:owns?{id:job.pendaftaran_id}:null})})})})}}:null},'@/lib/server/antrean-drive':{jalankanAntreanDrive:async()=>{ran++}}});
 const userReq=()=>new Request('https://fixture/api',{method:'POST',body:JSON.stringify({pendaftaran_id:job.pendaftaran_id})});loggedIn=false;assert.equal((await route.POST(userReq())).status,401);loggedIn=true;owns=false;assert.equal((await route.POST(userReq())).status,404);owns=true;assert.equal((await route.POST(userReq())).status,202);assert.equal(ran,1);await scheduled.pop()();assert.equal(ran,2);
 let partial=true,moved=[];
 const query=(table)=>{const filters={};const q={select(){return q},eq(k,v){filters[k]=v;return q},async single(){return {data:table==='pendaftaran'?{id:job.pendaftaran_id,nomor:'QA-001',nama:'Calon Uji'}:{persyaratan_saat_daftar:[]}}},async maybeSingle(){return {data:table==='folder_drive_pmb'?{id_drive:'fixture_folder'}:{id_drive:filters.lokasi_berkas.split('/').at(-1),mime:'application/pdf'}}},then(resolve,reject){return Promise.resolve({data:[{jenis:'rapor',lokasi_berkas:'calon/drive/file_A'},{jenis:'ijazah',lokasi_berkas:'calon/drive/file_B'}]}).then(resolve,reject)}};return q;};
 const src=fs.readFileSync('src/lib/server/folder-calon.ts','utf8').replace('process.env.GOOGLE_DRIVE_FOLDER_ID',"'fixture_root'");
 const berkas=load('src/lib/nama-berkas-pendaftaran.ts',{});
 const m={exports:{}};vm.runInNewContext(ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{module:m,exports:m.exports,require:n=>n==='server-only'?{}:n==='../nama-berkas-pendaftaran'?berkas:n==='./pmb-auth'?{adminDb:()=>({from:query})}:{namaDriveAman:berkas.namaDriveAman,pindahDanNamaiDrive:async id=>{moved.push(id);if(partial&&id==='file_B')throw Error('offline')}}});
 await assert.rejects(()=>m.exports.rapikanBerkasCalon(job.pendaftaran_id),/offline/);partial=false;await m.exports.rapikanBerkasCalon(job.pendaftaran_id);assert.deepEqual(moved,['file_A','file_B','file_A','file_B']);
 const dates=load('src/lib/format-tanggal-id.ts',{});assert.equal(dates.tanggalHariIniWib(new Date('2026-12-28T16:59:59Z')),'2026-12-28');assert.equal(dates.tanggalHariIniWib(new Date('2026-12-28T17:00:00Z')),'2026-12-29');
 console.log('PASS worker success/retry acknowledgements, response before background work, worker token denial, user ownership gate, partial Drive failure and same file IDs on retry, WIB boundary.');
})().catch(e=>{console.error(e);process.exitCode=1});
