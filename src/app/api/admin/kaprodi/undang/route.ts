import {adminDb,session} from '@/lib/server/pmb-auth';
import {bacaJson} from '@/lib/server/request-security';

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
 const db=adminDb();
 const {data,error}=await db.auth.admin.inviteUserByEmail(email,{
  data:{full_name:nama,sumber_akun:'undangan-kaprodi'},
  redirectTo:new URL('/atur-ulang-sandi',process.env.NEXT_PUBLIC_SITE_URL??new URL(request.url).origin).toString(),
 });
 if(error||!data.user)return Response.json({pesan:/already|registered/i.test(error?.message??'')?
  'Email sudah terdaftar. Cari akun tersebut pada penugasan Kaprodi.':'Undangan belum dapat dikirim. Periksa pengiriman email Supabase.'},
  {status:/already|registered/i.test(error?.message??'')?409:502});
 return Response.json({pesan:'Undangan dikirim. Pilih akun pada penugasan Kaprodi setelah halaman dimuat ulang.'});
}

