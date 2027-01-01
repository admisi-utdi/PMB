const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
function load(file,mocks){const m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,{module:m,exports:m.exports,require:n=>{if(n in mocks)return mocks[n];return require(n)},Request,Response,Headers,Buffer,Uint8Array,TextDecoder,AbortSignal,setTimeout,clearTimeout,crypto:require('node:crypto').webcrypto,console,process:{env:{NEXT_PUBLIC_SUPABASE_URL:'https://fixture.invalid',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'fixture'}}});return m.exports}
(async()=>{
 let profile={peran:'calon',aktif:true},allow=true;
 const client={auth:{getUser:async()=>({data:{user:{id:'fixture-user'}},error:null})},from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:profile,error:null})})})}),rpc:async()=>({data:allow,error:null})};
 const auth=load('src/lib/server/pmb-auth.ts',{'server-only':{},'@supabase/supabase-js':{createClient:()=>client}});
 const req=()=>new Request('https://fixture.invalid/api',{headers:{Authorization:'Bearer fixture'}});
 assert(await auth.session(req()));profile.aktif=false;assert.equal(await auth.session(req()),null);
 profile={peran:'admin',aktif:true};assert(await auth.session(req()));allow=false;assert.equal(await auth.session(req()),null);
 profile.peran='operator';assert.equal(await auth.session(req()),null);allow=true;assert(await auth.session(req()));
 assert.equal(await auth.session(new Request('https://fixture.invalid')),null);
 const helper=load('src/lib/server/request-security.ts',{'server-only':{},'./pmb-auth':{adminDb:()=>client}});
 assert.equal(await helper.bacaTeks(new Request('https://fixture.invalid',{method:'POST',body:'test'}),4),'test');
 await assert.rejects(()=>helper.bacaTeks(new Request('https://fixture.invalid',{method:'POST',body:'12345'}),4),/terlalu besar/);
 const body=new ReadableStream({start(c){c.enqueue(new Uint8Array(100));c.enqueue(new Uint8Array(100));c.close()}});
 await assert.rejects(()=>helper.bacaBytes(new Request('https://fixture.invalid',{method:'POST',body,duplex:'half'}),150),/terlalu besar/);
 const validasi=load('src/lib/server/validasi-berkas.ts',{'server-only':{}});
 const {periksaBerkas:periksa,cocokIsi,ekstensiBerkas}=validasi;
 for(const [mime,ext,signature] of [['application/pdf','pdf',Buffer.from('%PDF-')],['image/jpeg','jpg',Buffer.from([255,216,255])],['image/png','png',Buffer.from([137,80,78,71,13,10,26,10])]]){
  assert.equal(ekstensiBerkas[mime],ext);
  assert.equal(cocokIsi(signature,mime),true);
  assert.equal(cocokIsi(signature.subarray(0,-1),mime),false);
  assert.equal(cocokIsi(signature,'text/plain'),false);
 }
 const {PDFDocument,PDFName}=require('pdf-lib');const pdf=await PDFDocument.create();pdf.addPage();const bytes=await pdf.save();assert((await periksa(bytes,'application/pdf')).length);
 pdf.catalog.set(PDFName.of('OpenAction'),pdf.context.obj({S:PDFName.of('JavaScript'),JS:pdf.context.obj('fixture')}));
 const malicious=await pdf.save();await assert.rejects(()=>periksa(malicious,'application/pdf')); // active PDF must be rejected
 const img=await require('sharp')({create:{width:4,height:4,channels:3,background:'#fff'}}).png().toBuffer();assert((await periksa(img,'image/png')).length);
 await assert.rejects(()=>periksa(Buffer.from('not an image'),'image/png'));
 for(const file of ['src/app/api/berkas/route.ts','src/app/api/berkas/sesi/route.ts']){
 const route=load(file,{'next/server':{NextResponse:{json:(a,b)=>Response.json(a,b)}},'@/lib/server/pmb-auth':{session:async()=>null,adminDb:()=>{throw Error('Inactive account reached privileged db')}},'@/lib/server/request-security':helper,'@/lib/server/validasi-berkas':validasi,'@/lib/server/drive':{},'@/lib/pendaftaran-admin':{headerCalonPendaftaran:'x-pmb-calon'},'@/lib/server/pendaftaran-admin':{},'@/lib/server/folder-calon':{}});
 assert.equal((await route.POST(req())).status,401);if(route.PUT)assert.equal((await route.PUT(req())).status,401);if(route.DELETE)assert.equal((await route.DELETE(req())).status,401);
 }
 console.log('PASS API security: inactive accounts, admin/operator MFA gate, anonymous, streaming size limits, normal/active PDF, image sanitization, upload POST/PUT/DELETE denial.');
})().catch(e=>{console.error(e);process.exitCode=1});
