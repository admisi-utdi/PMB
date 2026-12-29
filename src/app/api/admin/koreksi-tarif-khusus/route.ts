import {session} from '@/lib/server/pmb-auth';
import {bacaTeks} from '@/lib/server/request-security';
import {periksaBerkas} from '@/lib/server/validasi-berkas';

export const runtime='nodejs';
export async function POST(request:Request){
 const headers={'Cache-Control':'no-store'};
 const reply=(status:number,pesan:string)=>Response.json({pesan},{status,headers});
 const s=await session(request);if(!s)return reply(401,'Silakan masuk kembali.');
 const {data:admin,error:aksesError}=await s.db.rpc('admin_pmb');if(aksesError||admin!==true)return reply(403,'Koreksi tarif khusus hanya untuk Admin aktif.');
 try{
  const body=JSON.parse(await bacaTeks(request,3*1024*1024));
  if(!body?.data||typeof body.memo!=='string'||typeof body.pratinjau!=='boolean'||body.memo.length>2796204||body.memo.replace(/\s/g,'').length%4!==0||!/^[A-Za-z0-9+/=\s]+$/.test(body.memo))return reply(400,'Isi data koreksi dan memo PDF maksimal 2 MB.');
  await periksaBerkas(Buffer.from(body.memo,'base64'),'application/pdf');
  const {data,error}=await s.db.rpc('koreksi_tarif_khusus_pmb',{p_data:body.data,p_memo:body.memo,p_pratinjau:body.pratinjau,p_sidik:body.sidik??null});
  if(error)return reply(409,error.code==='P0001'?error.message:'Koreksi belum dapat diproses. Periksa data dan muat ulang pratinjau.');
  return Response.json({hasil:data},{headers});
 }catch{return reply(400,'Periksa data koreksi dan memo PDF yang lengkap, maksimal 2 MB.')}
}
