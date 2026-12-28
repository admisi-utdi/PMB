import {bacaTeks} from '@/lib/server/request-security';
let windowStart=Date.now(),reported=0;
export async function POST(request:Request){
 if(Date.now()-windowStart>60000){windowStart=Date.now();reported=0}
 if(reported>=30)return new Response(null,{status:204});
 try{const report=JSON.parse(await bacaTeks(request,8192));const r=report['csp-report'];
 if(r&&typeof r['violated-directive']==='string'){
  reported++;let blocked='unknown';const value=r['blocked-uri'];
  if(typeof value==='string'){try{blocked=new URL(value).hostname}catch{if(['inline','eval','data','self'].includes(value))blocked=value}}
  console.info('PMB_CSP',JSON.stringify({directive:r['violated-directive'].slice(0,80),blocked}));
 }
 }catch{}
 return new Response(null,{status:204,headers:{'Cache-Control':'no-store'}});
}
