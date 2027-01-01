import {adminDb,session} from '@/lib/server/pmb-auth';
import {bacaJson} from '@/lib/server/request-security';
import {smtpResetSiap} from '@/lib/server/email-reset-sandi';
import {kirimUndanganKaprodi} from '@/lib/server/email-undangan-kaprodi';

export const runtime='nodejs';
const emailValid=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(request:Request){
 const origin=request.headers.get('origin');
 if(origin&&origin!==new URL(request.url).origin)return Response.json({pesan:'Asal permintaan tidak diizinkan.'},{status:403});
 const s=await session(request);
 if(!s)return Response.json({pesan:'Silakan masuk kembali.'},{status:401});
 const {data:admin}=await s.db.rpc('admin_pmb');
 if(admin!==true)return Response.json({pesan:'Hanya Admin PMB yang dapat mengundang Kaprodi.'},{status:403});
 const input=await bacaJson(request).catch(()=>null);
 const nama=typeof input?.nama==='string'?input.nama.trim():'';
 const email=typeof input?.email==='string'?input.email.trim().toLowerCase():'';
 if(nama.length<3||nama.length>150||email.length>254||!emailValid.test(email))
  return Response.json({pesan:'Isi nama dan email Kaprodi yang valid.'},{status:400});
 if(!smtpResetSiap())return Response.json({pesan:'Pengiriman email PMB belum tersedia.'},{status:503});
 const db=adminDb();
 const {data:profil}=await db.from('pengguna').select('id,peran').eq('email_pendaftaran',email).maybeSingle();
 let id=profil?.id;
 if(id){
  const {data:akun}=await db.auth.admin.getUserById(id);
  if(profil?.peran!=='calon'||akun.user?.user_metadata?.sumber_akun!=='undangan-kaprodi')
   return Response.json({pesan:'Email sudah terdaftar. Cari akun tersebut pada penugasan Kaprodi.'},{status:409});
 }else{
  const {data,error}=await db.auth.admin.createUser({email,email_confirm:true,
   password:crypto.randomUUID()+'aA1!',
   app_metadata:{pmb_dibuat_admin:true},
   user_metadata:{full_name:nama,sumber_akun:'undangan-kaprodi'}});
  if(error||!data.user)return Response.json({pesan:'Akun belum dapat dibuat. Periksa alamat email atau coba kembali.'},{status:502});
  id=data.user.id;
 }
 const {data:link,error:linkError}=await db.auth.admin.generateLink({type:'recovery',email});
 if(linkError||link.user?.id!==id||!link.properties?.hashed_token)
  return Response.json({pesan:'Akun dibuat, tetapi tautan belum tersedia. Coba kirim undangan lagi.'},{status:502});
 const tujuan=new URL('/atur-ulang-sandi',process.env.NEXT_PUBLIC_SITE_URL??new URL(request.url).origin);
 tujuan.hash=new URLSearchParams({token_hash:link.properties.hashed_token,type:'recovery'}).toString();
 try{await kirimUndanganKaprodi(email,nama,tujuan.toString());}
 catch{return Response.json({pesan:'Akun dibuat, tetapi email belum terkirim. Coba kirim undangan lagi.'},{status:502});}
 return Response.json({pesan:'Undangan dikirim. Pilih akun pada penugasan Kaprodi setelah halaman dimuat ulang.'});
}

