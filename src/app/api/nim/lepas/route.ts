import {galatPublik} from '@/lib/server/request-security';
import {bacaJson} from '@/lib/server/request-security';
import {NextResponse} from 'next/server';
import {adminDb,session} from '@/lib/server/pmb-auth';

export const runtime='nodejs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request:Request){
 const s=await session(request);
 if(!s)return NextResponse.json({pesan:'Silakan masuk kembali.'},{status:401});
 const {data:akun}=await s.db.from('pengguna').select('peran,aktif').eq('id',s.user.id).single();
 if(!akun?.aktif||akun.peran!=='admin')return NextResponse.json({pesan:'Hanya admin yang dapat melepas NIM.'},{status:403});
 const body=await bacaJson(request).catch(()=>null);
 const id=body?.pendaftaran_id,alasan=String(body?.alasan??'').trim();
 if(typeof id!=='string'||!uuid.test(id)||alasan.length<10||body?.konfirmasi!==true)
  return NextResponse.json({pesan:'Isi alasan minimal 10 karakter dan konfirmasi pelepasan.'},{status:400});
 const {data,error}=await adminDb().rpc('lepas_nim_pmb',{p_pendaftaran:id,p_petugas:s.user.id,p_alasan:alasan});
 return error?NextResponse.json({pesan:error.code==='P0001'?error.message:galatPublik('nim_release_failed')},{status:409}):NextResponse.json({nim:data,pesan:'NIM dilepas. Nomor kini tersedia untuk pendaftar lain; bukti lama tidak sah.'});
}
