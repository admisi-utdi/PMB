import 'server-only';
import {adminDb,session} from './pmb-auth';

export const idPendaftaranValid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function adminPendaftaran(request:Request){
 const s=await session(request);
 if(!s)return null;
 const {data}=await s.db.from('pengguna').select('peran,aktif').eq('id',s.user.id).maybeSingle();
 return data?.peran==='admin'&&data.aktif?s:null;
}

export async function calonPendaftaranAdmin(db:ReturnType<typeof adminDb>,id:string){
 if(!idPendaftaranValid.test(id))return null;
 const {data}=await db.from('pengguna')
  .select('id,nama,email_pendaftaran,whatsapp,jenis_kelamin')
  .eq('id',id).eq('peran','calon').eq('aktif',true).maybeSingle();
 if(!data)return null;
 const {data:auth,error}=await db.auth.admin.getUserById(id);
 const user=auth?.user;
 if(error||!user?.email||user.email.toLowerCase()!==data.email_pendaftaran)return null;
 const perluAturSandi=!user.email_confirmed_at;
 if(perluAturSandi&&user.app_metadata?.pmb_dibuat_admin!==true)return null;
 return {id,nama:data.nama,email:user.email.toLowerCase(),whatsapp:data.whatsapp,jenisKelamin:data.jenis_kelamin,perluAturSandi};
}
