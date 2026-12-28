import {bacaJson} from '@/lib/server/request-security';
import {adminDb} from '@/lib/server/pmb-auth';
import {adminPendaftaran,calonPendaftaranAdmin} from '@/lib/server/pendaftaran-admin';

export const runtime='nodejs';

export async function POST(request:Request){
 const headers={'Cache-Control':'no-store'};
 const reply=(status:number,pesan:string)=>Response.json({pesan},{status,headers});
 if(!await adminPendaftaran(request))return reply(403,'Hanya Admin aktif yang dapat menambah pendaftar.');
 const input=await bacaJson(request).catch(()=>null);
 if(!input||typeof input.email!=='string'||typeof input.nama!=='string'||typeof input.whatsapp!=='string')return reply(400,'Isi nama, email, dan nomor WhatsApp calon.');
 const email=input.email.trim().toLowerCase(),nama=input.nama.trim(),whatsapp=input.whatsapp.trim();
 const jenisKelamin=input.jenisKelamin;
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)||email.length>254||nama.length<3||nama.length>150||
    !/^\+[1-9][0-9]{7,14}$/.test(whatsapp)||!['L','P'].includes(jenisKelamin)||input.setuju!==true){
  return reply(400,'Periksa data calon dan pastikan persetujuan telah diperoleh.');
 }
 try{
  const db=adminDb();
  const {data:lama,error}=await db.from('pengguna').select('id').eq('email_pendaftaran',email).maybeSingle();
  if(error)return reply(503,'Akun calon belum dapat diperiksa. Coba lagi.');
  let id=lama?.id;
  if(!id){
   const dibuat=await db.auth.admin.createUser({
    email,
    email_confirm:false,
    app_metadata:{pmb_dibuat_admin:true},
    user_metadata:{full_name:nama,whatsapp,jenis_kelamin:jenisKelamin},
   });
   if(dibuat.error)return reply(dibuat.error.status===422?409:503,'Akun calon belum dapat disiapkan. Periksa email atau coba lagi.');
   id=dibuat.data.user?.id;
  }
  const calon=typeof id==='string'?await calonPendaftaranAdmin(db,id):null;
  if(!calon)return reply(409,'Email ini belum dapat dipakai. Periksa peran, akses, dan konfirmasi email pemilik akun.');
  if(calon.whatsapp&&calon.whatsapp!==whatsapp)return reply(409,'Nomor WhatsApp berbeda dari akun yang tercatat. Konfirmasi identitas calon dahulu.');
  return Response.json({calon:{...calon,nama:calon.nama||nama,whatsapp:calon.whatsapp||whatsapp,jenisKelamin:calon.jenisKelamin??jenisKelamin}},{headers});
 }catch{
  return reply(503,'Akun calon belum dapat disiapkan. Coba lagi.');
 }
}
