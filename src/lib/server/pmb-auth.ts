import 'server-only';
import {createClient} from '@supabase/supabase-js';

const url=()=>process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publicKey=()=>process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

export function adminDb(){
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!key||!url())throw Error('Kunci server Supabase belum dikonfigurasi.');
 return createClient(url(),key,{auth:{persistSession:false,autoRefreshToken:false}});
}

export async function session(request:Request){
 const token=request.headers.get('authorization')?.replace(/^Bearer\s+/i,'');
 if(!token||!url()||!publicKey())return null;
 const db=createClient(url(),publicKey(),{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:`Bearer ${token}`}}});
 const {data:{user},error}=await db.auth.getUser(token);
 if(error||!user)return null;
 const {data:profile,error:profileError}=await db.from('pengguna').select('peran,aktif').eq('id',user.id).maybeSingle();
 if(profileError||!profile?.aktif){console.warn('PMB_SECURITY',JSON.stringify({kategori:'inactive_or_missing_profile',actor:user.id}));return null;}
 if(['admin','operator'].includes(profile.peran)){
  const {data:allowed,error:mfaError}=await db.rpc('sesi_petugas_aman_pmb');
  if(mfaError||allowed!==true){console.warn('PMB_SECURITY',JSON.stringify({kategori:'mfa_required',actor:user.id}));return null;}
 }
 return {user,db};
}

export async function petugas(request:Request){
 const s=await session(request);if(!s)return null;
 const {data}=await s.db.from('pengguna').select('peran,aktif').eq('id',s.user.id).single();
 return data?.aktif&&['admin','operator'].includes(data.peran)?s:null;
}
