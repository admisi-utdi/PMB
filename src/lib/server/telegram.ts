import 'server-only';
import {adminDb} from './pmb-auth';
import {gambarTelegram,pesanTelegram,tombolTelegram,type DataTelegram,type JenisTelegram} from './telegram-pesan';

type Config={aktif:boolean;akun:boolean;registrasi:boolean;rekap:boolean;channel:string};
type Jawaban={ok:boolean;error_code?:number;parameters?:{retry_after?:number};result?:{type?:string;username?:string;active_usernames?:string[];message_id?:number}};
export function telegramSiap(){
 return process.env.TELEGRAM_NOTIFICATION_ENABLED==='true'&&!!process.env.TELEGRAM_BOT_TOKEN&&!!process.env.TELEGRAM_CHAT_ID;
}
async function api(metode:string,body:FormData|Record<string,unknown>):Promise<Jawaban>{
 // Never log the URL, raw errors, or Telegram responses (may include user data).
 const form=body instanceof FormData;
 const res=await fetch('https://api.telegram.org/bot'+process.env.TELEGRAM_BOT_TOKEN+'/'+metode,{
  method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000),
  headers:form?undefined:{'Content-Type':'application/json'},body:form?body:JSON.stringify(body)});
 return res.json();
}
export async function kirimTelegram(j:JenisTelegram,d:DataTelegram,channel:string,dummy=false){
 if(!telegramSiap()||channel!==process.env.TELEGRAM_CHAT_ID)throw Error('Channel belum diizinkan di server.');
 const chat=await api('getChat',{chat_id:channel});
 if(!chat.ok||chat.result?.type!=='channel'||chat.result.username||chat.result.active_usernames?.length)throw Error('Periksa channel privat dan akses bot.');
 const origin=process.env.NEXT_PUBLIC_SITE_URL||'https://pmb-xi.vercel.app';
 const keyboard=tombolTelegram(j,d,origin);
 let body:FormData|Record<string,unknown>;
 if(j==='rekap'){
  const form=new FormData();form.set('chat_id',channel);form.set('photo',new Blob([new Uint8Array(await gambarTelegram(d))],{type:'image/png'}),'rekap-pmb.png');
  form.set('reply_markup',JSON.stringify(keyboard));body=form;
 }else body={chat_id:channel,text:(dummy?'[TES DATA DUMMY]\n':'')+pesanTelegram(j,d),parse_mode:'HTML',reply_markup:keyboard};
 try{
  const result=await api(j==='rekap'?'sendPhoto':'sendMessage',body);
  if(result.ok&&result.result?.message_id)return {status:'terkirim',pesan_id:result.result.message_id};
  if(result.error_code===429)return {status:'menunggu',delay:Math.max(30,result.parameters?.retry_after??60),catatan:'Batas pengiriman Telegram'};
  return {status:result.error_code&&result.error_code<500?'gagal':'tidak_pasti',catatan:'Respons Telegram '+(result.error_code??'tidak diketahui')};
 }catch{return {status:'tidak_pasti',catatan:'Tidak memperoleh konfirmasi Telegram'};}
}
export async function jalankanTelegram(){
 if(!telegramSiap())return;
 const db=adminDb();
 for(let i=0;i<5;i++){
  const {data:cfg,error}=await db.from('pengaturan_telegram_pmb').select('*').eq('id',1).single<Config>();
  if(error||!cfg?.aktif||cfg.channel!==process.env.TELEGRAM_CHAT_ID)return;
  const {data, error:claim}=await db.rpc('klaim_telegram_pmb');if(claim)throw Error('Antrean belum dapat dibaca.');
  const job=data?.[0];if(!job)return;
  const j:JenisTelegram=job.jenis;
  let hasil;
  try{
   hasil=cfg[j]&&job.data.channel===cfg.channel?await kirimTelegram(j,job.data,cfg.channel):{status:'dibatalkan'};
  }catch{hasil={status:'menunggu',delay:60,catatan:'Gagal sebelum pengiriman'};}
  if(hasil.status==='menunggu'&&job.percobaan>=5)hasil={status:'gagal',catatan:'Batas percobaan tercapai'};
  const {error:simpan}=await db.from('antrean_telegram_pmb').update({status:hasil.status,pesan_id:hasil.pesan_id??null,catatan:hasil.catatan??null,
   coba_pada:new Date(Date.now()+(hasil.delay??0)*1000).toISOString()}).eq('kunci',job.kunci).eq('status','mengirim');
  if(simpan)throw Error('Status pengiriman belum dapat dicatat.');
 }
}
