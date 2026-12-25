const fs=require('node:fs'),zlib=require('node:zlib');
const html=fs.readFileSync('.next/server/app/index.html','utf8');
const tags=[...html.matchAll(/<script[^>]+src="([^"]+)"[^>]*>/g)];
const sources=[...new Set(tags.filter(m=>!/nomodule/i.test(m[0])).map(m=>m[1]).filter(p=>p.startsWith('/_next/')))];
const legacy=[...new Set(tags.filter(m=>/nomodule/i.test(m[0])).map(m=>m[1]))];
const bytesOf=urls=>urls.reduce((sum,url)=>sum+zlib.gzipSync(fs.readFileSync('.next'+url.replace('/_next',''))).length,0);
const bytes=bytesOf(sources);
const limit=180*1024;
console.log(`Modern landing JS: ${(bytes/1024).toFixed(1)} KiB gzip; budget 180 KiB; ${sources.length} chunks`);
console.log(`Legacy nomodule fallback (not downloaded by modern browsers): ${(bytesOf(legacy)/1024).toFixed(1)} KiB; all tags: ${((bytes+bytesOf(legacy))/1024).toFixed(1)} KiB`);
console.log(`HTML including inline hydration/data: ${(zlib.gzipSync(html).length/1024).toFixed(1)} KiB gzip (separate from JS budget).`);
// A browser run through audit-landing-server records automatic JS and interaction chunks.
if(process.argv.includes('--network')){
 const audit=JSON.parse(fs.readFileSync('.next/landing-network-audit.json','utf8'));
 const observed=[...new Set(audit.scripts)];
 if(!sources.every(source=>observed.includes(source)))throw Error('Audit browser belum lengkap: buka landing dari awal melalui proxy audit.');
 const measured=bytesOf(observed);
 console.log(`Observed browser JS including later requests: ${(measured/1024).toFixed(1)} KiB, ${observed.length} chunks`);
 if(measured>limit){console.error('FAIL: network JavaScript budget exceeded');process.exitCode=1}
}
console.log('Excludes images/CSS/fonts. This is a transfer budget, not a Lighthouse/Core Web Vitals score.');
if(bytes>limit){console.error('FAIL: JavaScript budget exceeded');process.exitCode=1}else if(!process.exitCode)console.log('PASS');
