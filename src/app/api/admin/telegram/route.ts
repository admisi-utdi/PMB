import {session} from '@/lib/server/pmb-auth';
import {contohTelegram,pesanTelegram} from '@/lib/server/telegram-pesan';
import {kirimTelegram,telegramSiap} from '@/lib/server/telegram';
export async function POST(req:Request){
 const s=await session(req);
 if(!s)return new Response(null,{status:401});
 const {data:admin}=await s.db.rpc('admin_pmb');
 if(!admin)return new Response(null,{status:403});
 const {data:cfg}=await s.db.from('pengaturan_telegram_pmb').select('channel').eq('id',1).single();
 if(!cfg)return new Response(null,{status:403});
 const d=contohTelegram();
 if(!telegramSiap())return Response.json({pesan:'Simulasi lokal berhasil. Tidak ada pesan dikirim.',contoh:pesanTelegram('akun',d).replace(/<[^>]+>/g,'')});
 try{const r=await kirimTelegram('akun',d,cfg.channel,true);return Response.json({pesan:r.status==='terkirim'?'Pesan dummy terkirim.':'Status tes: '+r.status});}
 catch{return Response.json({pesan:'Tes gagal sebelum pengiriman. Periksa konfigurasi dan privasi channel.'},{status:400});}
}
