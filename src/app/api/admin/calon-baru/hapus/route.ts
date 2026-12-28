import {galatPublik} from '@/lib/server/request-security';
import {bacaJson} from '@/lib/server/request-security';
import {NextResponse} from 'next/server';
import {adminDb,session} from '@/lib/server/pmb-auth';

export const runtime='nodejs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request:Request){
 const s=await session(request);
 if(!s)return NextResponse.json({pesan:'Silakan masuk kembali.'},{status:401});
 const {data:petugas,error:petugasError}=await s.db.from('pengguna').select('peran,aktif').eq('id',s.user.id).single();
 if(petugasError||!petugas?.aktif||petugas.peran!=='admin')return NextResponse.json({pesan:'Hanya admin yang dapat menghapus akun calon.'},{status:403});
 const origin=request.headers.get('origin');
 if(origin&&origin!==new URL(request.url).origin)return NextResponse.json({pesan:'Permintaan tidak valid.'},{status:403});
 const body=await bacaJson(request).catch(()=>null);
 const id=body?.id, email=body?.email;
 if(typeof id!=='string'||!uuid.test(id)||typeof email!=='string'||email.length>320)return NextResponse.json({pesan:'Data akun tidak valid.'},{status:400});
 if(id===s.user.id)return NextResponse.json({pesan:'Akun sendiri tidak dapat dihapus.'},{status:400});
 try{
  const db=adminDb();
  const {data:calon,error:calonError}=await db.from('pengguna').select('id,nama,email_pendaftaran,peran').eq('id',id).maybeSingle();
  if(calonError)throw Error('Data calon belum dapat diperiksa.');
  if(!calon)return NextResponse.json({pesan:'Akun calon sudah tidak ada. Muat ulang daftar calon.'},{status:404});
  if(calon.peran!=='calon'||calon.email_pendaftaran?.toLowerCase()!==email.trim().toLowerCase())return NextResponse.json({pesan:'Identitas akun berubah. Muat ulang daftar calon.'},{status:409});
  const [pendaftaran,unggahan,sesi,berkas]=await Promise.all([
   db.from('pendaftaran').select('id',{count:'exact',head:true}).eq('pengguna_id',id),
   db.from('unggahan_drive_pmb').select('id',{count:'exact',head:true}).eq('pengguna_id',id),
   db.from('sesi_unggah_drive_pmb').select('id',{count:'exact',head:true}).eq('pengguna_id',id),
   db.storage.from('berkas-pmb').list(id,{limit:1}),
  ]);
  if(pendaftaran.error||unggahan.error||sesi.error||berkas.error)throw Error('Hubungan data calon belum dapat diperiksa.');
  if(pendaftaran.count||unggahan.count||sesi.count||berkas.data?.length)return NextResponse.json({pesan:'Akun ini sudah mempunyai pendaftaran atau berkas. Penghapusan dibatalkan untuk menjaga data PMB.'},{status:409});
  const {error}=await db.auth.admin.deleteUser(id);
  if(error)throw Error(error.message);
  return NextResponse.json({pesan:`Akun ${calon.nama} berhasil dihapus.`});
 }catch(error){return NextResponse.json({pesan:galatPublik('delete_account_failed')},{status:503})}
}

