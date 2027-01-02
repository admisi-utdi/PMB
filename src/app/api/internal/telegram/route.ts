import {after} from 'next/server';
import {adminDb} from '@/lib/server/pmb-auth';
import {jalankanTelegram} from '@/lib/server/telegram';

export const runtime='nodejs';
export const maxDuration=300;
export async function POST(req:Request){
 const token=req.headers.get('authorization')?.replace(/^Bearer\s+/i,'')??'';
 if(!/^[a-f0-9]{64}$/.test(token))return new Response(null,{status:401});
 const {data}=await adminDb().rpc('otorisasi_pekerja_drive_pmb',{p_token:token});
 if(data!==true)return new Response(null,{status:401});
 after(jalankanTelegram);
 return Response.json({diterima:true},{status:202});
}
