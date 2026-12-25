const zlib=require('node:zlib');
(async()=>{
 const base='https://pmb-xi.vercel.app';
 const html=await(await fetch(base)).text();
 for(const path of ['/','/masuk','/admin','/robots.txt','/sitemap.xml']){
  const res=await fetch(base+path); console.log(path,res.status);
  if(!res.ok)throw Error('Endpoint gagal: '+path);
 }
 if(!html.includes('landing19-r1'))throw Error('Penanda deployment tidak ditemukan');
 console.log('Build: landing19-r1; noindex:',html.includes('noindex'));
 const urls=[...new Set([...html.matchAll(/<script[^>]+src="([^"]+)"[^>]*>/g)].filter(m=>!/nomodule/i.test(m[0])).map(m=>m[1]))];
 let bytes=0;
 for(const url of urls){const res=await fetch(new URL(url,base));if(!res.ok)throw Error('Asset gagal');bytes+=zlib.gzipSync(Buffer.from(await res.arrayBuffer())).length;}
 console.log('Production JS gzip:',(bytes/1024).toFixed(1),'KiB;',urls.length,'chunks');
 if(bytes>180*1024)throw Error('Anggaran JavaScript terlampaui');
})().catch(e=>{console.error(e.message);process.exitCode=1});
