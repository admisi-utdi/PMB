import {adminDb} from '@/lib/server/pmb-auth';
import {adminPendaftaran,idPendaftaranValid} from '@/lib/server/pendaftaran-admin';
import {bacaJson} from '@/lib/server/request-security';
import {kirimEmailResetSandi,smtpResetSiap} from '@/lib/server/email-reset-sandi';

export const runtime='nodejs';
const headers={'Cache-Control':'no-store','Pragma':'no-cache','Referrer-Policy':'no-referrer'};
const reply=(status:number,pesan:string)=>Response.json({pesan},{status,headers});
export async function POST(request:Request){
 const admin=await adminPendaftaran(request);
 if(!admin)return reply(403,'Hanya Admin aktif yang dapat membantu reset sandi calon.');
 const origin=request.headers.get('origin');
 if(origin&&origin!==new URL(request.url).origin)return reply(403,'Asal permintaan tidak diizinkan.');
 const input=await bacaJson(request).catch(()=>null);
 if(!input||typeof input.id!=='string'||!idPendaftaranValid.test(input.id)||!['email','tautan'].includes(input.metode)||
  typeof input.alasan!=='string'||input.alasan.trim().length<5||input.alasan.trim().length>500||input.konfirmasi!==true)return reply(400,'Pilih calon, isi alasan, dan konfirmasikan pemeriksaan identitas.');
 if(input.metode==='email'&&!smtpResetSiap())return reply(503,'Pengiriman email belum tersedia.');
 let jurnal:string|undefined;
 const db=adminDb();
 try{
  const situs=new URL(process.env.NEXT_PUBLIC_SITE_URL??'');
  if(situs.protocol!=='https:'&&process.env.NODE_ENV==='production')return reply(503,'Alamat aplikasi belum siap untuk pemulihan akun.');
  const {data:profil,error:profilError}=await db.from('pengguna').select('id,nama,peran,aktif').eq('id',input.id).maybeSingle();
  if(profilError)return reply(503,'Data calon belum dapat diperiksa.');
  if(!profil||profil.peran!=='calon'||!profil.aktif)return reply(409,'Reset hanya tersedia untuk akun calon yang aktif.');
  const {data:akun,error:akunError}=await db.auth.admin.getUserById(profil.id);
  if(akunError||!akun.user?.email||!akun.user.email_confirmed_at)return reply(409,'Akun atau konfirmasi email calon belum tersedia.');
  const {data:id,error:kuotaError}=await db.rpc('mulai_reset_sandi_admin_pmb',{p_admin:admin.user.id,p_pengguna:profil.id,p_metode:input.metode,p_alasan:input.alasan.trim()});
  if(kuotaError)return reply(/^(Tunggu 60 detik|Batas 10 permintaan)/.test(kuotaError.message)?429:409,/^(Tunggu 60 detik|Batas 10 permintaan)/.test(kuotaError.message)?kuotaError.message:'Permintaan belum dapat dicatat.');
  jurnal=id;
  const {data:link,error:linkError}=await db.auth.admin.generateLink({type:'recovery',email:akun.user.email});
  if(linkError||link.user?.id!==profil.id||!link.properties?.hashed_token)throw Error('Tautan belum tersedia');
  // Fragment tidak dikirim ke server saat tautan dibuka, sehingga token tidak masuk access log.
  const tujuan=new URL('/atur-ulang-sandi',situs.origin);
  tujuan.hash=new URLSearchParams({token_hash:link.properties.hashed_token,type:'recovery'}).toString();
  if(input.metode==='email')await kirimEmailResetSandi({email:akun.user.email,nama:profil.nama||'Calon mahasiswa',url:tujuan.toString()});
  const {error:catatError}=await db.from('riwayat_reset_sandi_pmb').update({status:input.metode==='email'?'terkirim':'dibuat'}).eq('id',jurnal);
  if(catatError)throw Error('Riwayat belum tersimpan');
  return Response.json({pesan:input.metode==='email'?'Email reset sandi telah dikirim ke alamat akun calon.':'Tautan reset siap disalin. Kirim hanya kepada pemilik akun.',...(input.metode==='tautan'?{tautan:tujuan.toString()}:{})},{headers});
 }catch{
  if(jurnal)await db.from('riwayat_reset_sandi_pmb').update({status:'gagal'}).eq('id',jurnal);
  return reply(503,'Pemulihan akun belum berhasil. Coba lagi nanti.');
 }
}
