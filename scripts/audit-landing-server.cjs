// Local-only audit proxy. Records paths of JS requests, never cookies or query data.
const http=require('node:http'),fs=require('node:fs');
const scripts=new Set();
http.createServer((req,res)=>{
 const path=new URL(req.url,'http://localhost:3011').pathname;
 if(path.startsWith('/_next/static/')&&path.endsWith('.js')){scripts.add(path);fs.writeFileSync('.next/landing-network-audit.json',JSON.stringify({scripts:[...scripts]},null,2))}
 const upstream=http.request({hostname:'127.0.0.1',port:3010,path:req.url,method:req.method,headers:{...req.headers,host:'localhost:3010'}},response=>{res.writeHead(response.statusCode,response.headers);response.pipe(res)});
 upstream.on('error',()=>{res.writeHead(502);res.end('Local preview unavailable')});req.pipe(upstream);
}).listen(3011,'127.0.0.1',()=>console.log('Local audit proxy: http://localhost:3011'));
