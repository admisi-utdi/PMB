import {bacaTeks} from '@/lib/server/request-security';
import {adminDb} from '@/lib/server/pmb-auth';
import {adminPendaftaran,calonPendaftaranAdmin} from '@/lib/server/pendaftaran-admin';
import {after} from 'next/server';
import {jalankanAntreanDrive} from '@/lib/server/antrean-drive';

export const runtime='nodejs';
export const maxDuration=300;

export async function POST(request:Request){
 const headers={'Cache-Control':'no-store'};
 const reply=(status:number,pesan:string)=>Response.json({pesan},{status,headers});
 const admin=await adminPendaftaran(request);
 if(!admin)return reply(403,'Hanya Admin aktif yang dapat menambah pendaftar.');
 const raw=await bacaTeks(request);
 if(raw.length>32000)return reply(413,'Data pendaftaran terlalu besar.');
 let input;
 try{input=JSON.parse(raw)}catch{return reply(400,'Data pendaftaran tidak valid.')}
 if(typeof input?.calonId!=='string'||!input.data||typeof input.data!=='object'||Array.isArray(input.data))return reply(400,'Data pendaftaran tidak valid.');
 try{
  const db=adminDb();
  const calon=await calonPendaftaranAdmin(db,input.calonId);
  if(!calon)return reply(409,'Pendaftaran tidak dapat dikirim untuk akun ini.');
  const {data:id,error}=await db.rpc('kirim_pendaftaran_admin_pmb',{
   p_admin:admin.user.id,p_calon:calon.id,p_data:input.data,p_harga:input.harga,
  });
  if(error||!id){
   const duplikat=error?.code==='23505'||error?.message?.includes('sudah memiliki pendaftaran');
   const pesan=duplikat?'Calon sudah memiliki pendaftaran di periode ini. Buka Ringkasan proses.':error?.code==='P0001'?error.message:'Pendaftaran belum dapat disimpan.';
   return reply(duplikat?409:400,pesan);
  }
  after(()=>jalankanAntreanDrive(id));
  return Response.json({id,pesan:'Pendaftaran berhasil disimpan.'},{headers});
 }catch{
  return reply(503,'Pendaftaran belum dapat disimpan. Periksa Ringkasan proses sebelum mengirim ulang.');
 }
}
