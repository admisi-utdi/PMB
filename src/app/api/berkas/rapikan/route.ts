import {after} from 'next/server';
import {bacaJson} from '@/lib/server/request-security';
import {NextResponse} from 'next/server';
import {session} from '@/lib/server/pmb-auth';
import {jalankanAntreanDrive} from '@/lib/server/antrean-drive';

export const runtime='nodejs';
export const maxDuration=300;
export async function POST(request:Request){
 const s=await session(request);if(!s)return NextResponse.json({pesan:'Silakan masuk kembali.'},{status:401});
 const body=await bacaJson(request).catch(()=>null);
 const id=body?.pendaftaran_id;
 if(typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id))return NextResponse.json({pesan:'Pendaftaran tidak valid.'},{status:400});
 const {data:p}=await s.db.from('pendaftaran').select('id').eq('id',id).maybeSingle();
 if(!p)return NextResponse.json({pesan:'Pendaftaran tidak ditemukan.'},{status:404});
 after(()=>jalankanAntreanDrive(id));
 return NextResponse.json({diterima:true},{status:202,headers:{'Cache-Control':'no-store'}});
}
