import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {writeFileSync} from 'node:fs';

const id=process.env.GOOGLE_DRIVE_CLIENT_ID,secret=process.env.GOOGLE_DRIVE_CLIENT_SECRET;
const folder=process.env.GOOGLE_DRIVE_FOLDER_ID??'1ZVEGfs9qH6wr-StN20Sdx5vRpSkhwF5_';
const redirect='http://localhost:8787/callback',state=randomBytes(24).toString('hex');
if(!id||!secret)throw Error('Isi GOOGLE_DRIVE_CLIENT_ID dan GOOGLE_DRIVE_CLIENT_SECRET di .env.drive.setup.local');
const url=new URL('https://accounts.google.com/o/oauth2/v2/auth');
for(const [key,value] of Object.entries({client_id:id,redirect_uri:redirect,response_type:'code',scope:'openid email https://www.googleapis.com/auth/drive',access_type:'offline',prompt:'consent',state}))url.searchParams.set(key,value);

const server=createServer(async(req,res)=>{
 const u=new URL(req.url??'/',redirect);
 if(u.pathname!=='/callback'){res.writeHead(404).end();return}
 if(u.searchParams.get('state')!==state||!u.searchParams.get('code')){res.writeHead(400).end('Otorisasi dibatalkan atau tidak valid.');return}
 try{
  const tokenResponse=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({code:u.searchParams.get('code'),client_id:id,client_secret:secret,redirect_uri:redirect,grant_type:'authorization_code'})});
  const token=await tokenResponse.json();if(!tokenResponse.ok||!token.refresh_token)throw Error('Refresh token tidak diberikan. Ulangi persetujuan Google.');
  const profileResponse=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:`Bearer ${token.access_token}`}});
  const profile=await profileResponse.json();if(!profileResponse.ok||profile.email?.toLowerCase()!=='admisi@utdi.ac.id')throw Error('Masuk dengan akun admisi@utdi.ac.id, bukan akun lain.');
  const folderResponse=await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(folder)}?fields=id,name,mimeType,owners(emailAddress)`,{headers:{Authorization:`Bearer ${token.access_token}`}});
  const info=await folderResponse.json();if(!folderResponse.ok||info.mimeType!=='application/vnd.google-apps.folder'||!info.owners?.some(o=>o.emailAddress?.toLowerCase()==='admisi@utdi.ac.id'))throw Error('Folder tujuan tidak dapat diakses atau bukan milik admisi@utdi.ac.id.');
  writeFileSync(new URL('../.env.drive.local',import.meta.url),`GOOGLE_DRIVE_REFRESH_TOKEN=${token.refresh_token}\n`,{flag:'w',mode:0o600});
  res.writeHead(200,{'Content-Type':'text/plain; charset=utf-8'}).end('Google Drive terhubung ke admisi@utdi.ac.id. Token tersimpan lokal di .env.drive.local. Tutup tab ini.');
  console.log('Berhasil: token tersimpan di .env.drive.local. Jangan kirim token melalui chat.');
 }catch(error){res.writeHead(500,{'Content-Type':'text/plain; charset=utf-8'}).end(error instanceof Error?error.message:'Otorisasi gagal');console.error(error instanceof Error?error.message:'Otorisasi gagal')}
 finally{server.close()}
});
server.listen(8787,'localhost',()=>console.log(`Buka tautan ini di browser lokal:\n${url.toString()}\n`));
