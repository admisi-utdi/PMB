const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),ts=require('typescript');
function load(file,mocks){const m={exports:{}};vm.runInNewContext(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,{module:m,exports:m.exports,require:n=>n in mocks?mocks[n]:require(n),Request,Response,Headers,Buffer,Uint8Array,TextDecoder,setTimeout,clearTimeout,process,console});return m.exports}
(async()=>{
 let role='admin',active=true,calls=0,error=null;
 const db={rpc:async(name)=>name==='admin_pmb'?{data:role==='admin'&&active,error:null}:(calls++,{data:{sidik:'fixture'},error})};
 const security=load('src/lib/server/request-security.ts',{'server-only':{},'./pmb-auth':{}}),pdf=load('src/lib/server/validasi-berkas.ts',{'server-only':{}});
 const api=load('src/app/api/admin/koreksi-tarif-khusus/route.ts',{'@/lib/server/pmb-auth':{session:async()=>active&&role?{db}:null},'@/lib/server/request-security':security,'@/lib/server/validasi-berkas':pdf});
 const doc=await require('pdf-lib').PDFDocument.create();doc.addPage();const memo=Buffer.from(await doc.save()).toString('base64');
 const request=(extra={})=>new Request('https://fixture.invalid/api/admin/koreksi-tarif-khusus',{method:'POST',body:JSON.stringify({data:{id:'fixture'},memo,pratinjau:true,...extra})});
 for(const who of [null,'calon','operator']){role=who;assert.equal((await api.POST(request())).status,who?403:401)}role='admin';active=false;assert.equal((await api.POST(request())).status,401);active=true;assert.equal(calls,0);
 assert.equal((await api.POST(request({memo:Buffer.from('not a PDF').toString('base64')}))).status,400);assert.equal(calls,0);
 assert.equal((await api.POST(request({pratinjau:'true'}))).status,400);assert.equal((await api.POST(request())).status,200);assert.equal(calls,1);
 const {PDFName}=require('pdf-lib');doc.catalog.set(PDFName.of('OpenAction'),doc.context.obj({S:PDFName.of('JavaScript'),JS:doc.context.obj('fixture')}));assert.equal((await api.POST(request({memo:Buffer.from(await doc.save()).toString('base64')}))).status,400);assert.equal(calls,1);
 error={code:'P0001',message:'Data berubah. Buka pratinjau lagi'};assert.equal((await api.POST(request())).status,409);error={code:'XX000',message:'Internal SQL confidential detail'};const result=await api.POST(request());assert.equal(result.status,409);assert(!(await result.text()).includes('confidential'));assert.equal(result.headers.get('cache-control'),'no-store');
 console.log('PASS correction API: active Admin only, anonymous/Operator/Calon denial, bounded input, valid/invalid/active PDF, data-conflict response, internal errors not exposed.');
})().catch(e=>{console.error(e);process.exitCode=1});
