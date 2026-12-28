import {after} from 'next/server';
import {adminDb} from '@/lib/server/pmb-auth';
import {jalankanAntreanDrive} from '@/lib/server/antrean-drive';

export const runtime='nodejs';
export const maxDuration=300;

export async function POST(request:Request){
 const token=request.headers.get('authorization')?.replace(/^Bearer\s+/i,'')??'';
 if(!/^[a-f0-9]{64}$/.test(token))return Response.json({pesan:'Tidak diizinkan.'},{status:401});
 const {data,error}=await adminDb().rpc('otorisasi_pekerja_drive_pmb',{p_token:token});
 if(error||data!==true)return Response.json({pesan:'Tidak diizinkan.'},{status:401});
 after(()=>jalankanAntreanDrive());
 return Response.json({diterima:true},{status:202,headers:{'Cache-Control':'no-store'}});
}
