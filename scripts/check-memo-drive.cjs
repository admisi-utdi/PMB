const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require('typescript');
function load(file,mocks,extra={}){
 const module={exports:{}};
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 vm.runInNewContext(code,{module,exports:module.exports,require:n=>{if(n in mocks)return mocks[n];throw Error('Unexpected dependency '+n)},Buffer,Response,Request,URL,URLSearchParams,AbortSignal,crypto:require('node:crypto').webcrypto,process:{env:{}},...extra});
 return module.exports;
}
(async()=>{
 let requests=[],mode='new';
 const drive=load('src/lib/server/drive.ts',{'server-only':{},'../nama-berkas-pendaftaran':load('src/lib/nama-berkas-pendaftaran.ts',{})},{process:{env:{GOOGLE_DRIVE_CLIENT_ID:'test',GOOGLE_DRIVE_CLIENT_SECRET:'test',GOOGLE_DRIVE_REFRESH_TOKEN:'test'}},fetch:async(url,init={})=>{
  requests.push({url,init});
  if(url.includes('oauth2'))return Response.json({access_token:'fixture'});
  if(url.includes('generateIds'))return Response.json({ids:['reserved_drive_id_12345']});
  if(init.method==='POST'&&url.includes('uploadType=multipart'))return mode==='retry'?new Response(null,{status:409}):mode==='fail'?new Response(null,{status:503}):Response.json({id:'reserved_drive_id_12345'});
  if(init.method==='PATCH')return Response.json({});
  if(url.includes('fields=id,parents,name'))return Response.json({parents:['folder_calon_123456']});
  throw Error('Unexpected request '+url);
 }});
 assert.equal(await drive.buatIdDrive(),'reserved_drive_id_12345');
 await drive.simpanPdfDriveDenganId('reserved_drive_id_12345',Buffer.from('%PDF-1.4\n%%EOF'),'2700001 - MEMO KHUSUS.pdf','folder_calon_123456');
 const uploaded=requests.find(x=>x.url.includes('multipart')).init.body.toString();
 assert(uploaded.includes('2700001 - MEMO KHUSUS.pdf'));assert(uploaded.includes('folder_calon_123456'));assert(uploaded.includes('reserved_drive_id_12345'));
 mode='retry';requests=[];await drive.simpanPdfDriveDenganId('reserved_drive_id_12345',Buffer.from('%PDF-1.4\n%%EOF'),'2700001 - MEMO KHUSUS.pdf','folder_calon_123456');
 assert(requests.some(x=>x.init.method==='PATCH'&&x.url.includes('uploadType=media')));
 mode='fail';await assert.rejects(()=>drive.simpanPdfDriveDenganId('reserved_drive_id_12345',Buffer.from('PDF'),'memo.pdf','folder_calon_123456'));
 let role='none',meta={id:null,tersimpan:null},saves=0,driveFails=false,uploads=[];
 const route=load('src/app/api/admin/memo-khusus/route.ts',{
  '@/lib/server/request-security':{bacaJson:r=>r.json(),galatPublik:()=> 'Sinkronisasi memo gagal.'},
  '@/lib/server/validasi-berkas':{periksaBerkas:async b=>b},
  'next/server':{NextResponse:{json:(x,o)=>Response.json(x,o)}},
  '@/lib/server/pmb-auth':{
   session:async()=>role==='none'?null:{db:{rpc:async(name)=>name==='admin_pmb'?{data:role==='admin'}:{data:Buffer.from('%PDF-1.4\n%%EOF').toString('base64')}}},
   adminDb:()=>({rpc:async(name,p)=>{
    if(name==='memo_khusus_drive'){
     if(p.p_drive)meta.id??=p.p_drive;
     return {data:{...meta}};
    }
    assert.equal(name,'selesaikan_sinkron_memo_khusus');
    assert.equal(p.p_drive,meta.id);
    assert.equal(p.p_memo,Buffer.from('%PDF-1.4\n%%EOF').toString('base64'));
    meta.tersimpan='now';saves++;return {data:true};
   }})
  },
  '@/lib/server/folder-calon':{pastikanFolderCalon:async()=>({id:'folder_calon_123456',nomor:'2700001'})},
  '@/lib/server/drive':{buatIdDrive:async()=>'reserved_drive_id_12345',simpanPdfDriveDenganId:async(...args)=>{uploads.push(args);if(driveFails)throw Error('Simulated Drive failure')}}
 });
 const request=()=>new Request('http://localhost/api/admin/memo-khusus',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({pendaftaran_id:'00000000-0000-4000-8000-000000000001'})});
 assert.equal((await route.POST(request())).status,401);role='operator';assert.equal((await route.POST(request())).status,403);
 role='admin';driveFails=true;assert.equal((await route.POST(request())).status,502);assert.equal(saves,0);assert.equal(meta.id,'reserved_drive_id_12345');
 driveFails=false;assert.equal((await route.POST(request())).status,200);assert.equal(saves,1);assert.equal(uploads[1][0],uploads[0][0]);assert.equal(uploads[1][2],'2700001 - MEMO KHUSUS.pdf');assert.equal(uploads[1][3],'folder_calon_123456');
 assert.equal((await route.POST(request())).status,200);assert.equal(uploads.length,2);assert.equal(saves,1);
 console.log('PASS memo Drive: authentication, admin only, filename/folder, stable ID retry, failure recovery, idempotent completion');
})().catch(e=>{console.error(e);process.exitCode=1});
