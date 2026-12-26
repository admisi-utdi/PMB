import {createHmac} from 'node:crypto';
import nodemailer from 'nodemailer';
import {adminDb} from '@/lib/server/pmb-auth';
import {konfigurasiWhatsapp,kirimOtpPendaftaranWhatsapp} from '@/lib/server/whatsapp-cloud';

export const runtime='nodejs';
const headers={'Cache-Control':'no-store'};
const emailValid=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const waValid=/^\+[1-9][0-9]{7,14}$/;
const sandiValid=/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
const escape=(nilai:string)=>nilai.replace(/[&<>"']/g,karakter=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[karakter]!));

function aktif(){
 const env=process.env;
 return env.PMB_WA_SIGNUP_ENABLED==='true'&&konfigurasiWhatsapp().siap&&Boolean(
  env.SUPABASE_SERVICE_ROLE_KEY&&env.PMB_SMTP_HOST&&env.PMB_SMTP_PORT&&env.PMB_SMTP_USER&&env.PMB_SMTP_APP_PASSWORD
 );
}

export async function GET(){return Response.json({tersedia:aktif()},{headers});}

export async function POST(request:Request){
 if(!aktif())return Response.json({pesan:'Pendaftaran melalui WhatsApp belum aktif.'},{status:503,headers});
 const asal=request.headers.get('origin');
 if(!asal||asal!==new URL(request.url).origin)return Response.json({pesan:'Asal permintaan tidak valid.'},{status:403,headers});
 if(Number(request.headers.get('content-length')??0)>5000)return Response.json({pesan:'Data terlalu besar.'},{status:413,headers});
 let input:Record<string,unknown>;
 try{
  const mentah=await request.text();
  if(mentah.length>5000)return Response.json({pesan:'Data terlalu besar.'},{status:413,headers});
  const data:unknown=JSON.parse(mentah);
  if(!data||typeof data!=='object'||Array.isArray(data))throw Error('Invalid payload');
  input=data as Record<string,unknown>;
 }catch{return Response.json({pesan:'Data tidak valid.'},{status:400,headers});}
 const nama=String(input.nama??'').trim(),email=String(input.email??'').trim().toLowerCase();
 const whatsapp=String(input.whatsapp??'').trim(),jenisKelamin=String(input.jenisKelamin??'');
 const sandi=String(input.sandi??''),tantanganId=String(input.tantanganId??'');
 const jawaban=Number(input.jawaban);
 if(nama.length<3||nama.length>150||!emailValid.test(email)||email.length>254||!waValid.test(whatsapp)
    ||!['L','P'].includes(jenisKelamin)||!sandiValid.test(sandi)||sandi.length>128
    ||!/^[0-9a-f-]{36}$/i.test(tantanganId)||!Number.isInteger(jawaban)||input.setuju!==true){
  return Response.json({pesan:'Periksa kembali data wajib pembuatan akun.'},{status:400,headers});
 }
 const db=adminDb();
 const cek=await db.rpc('jawab_tantangan_akun_pmb',{p_id:tantanganId,p_jawaban:jawaban});
 if(cek.error||cek.data!==true)return Response.json({pesan:'Jawaban penjumlahan belum benar atau sudah kedaluwarsa. Coba soal baru.'},{status:400,headers});
 const penggunaLama=await db.from('pengguna').select('id').eq('email_pendaftaran',email).maybeSingle();
 if(penggunaLama.error)return Response.json({pesan:'Akun belum dapat diperiksa. Coba lagi.'},{status:503,headers});
 if(penggunaLama.data)return Response.json({pesan:'Email ini sudah pernah digunakan. Masuk ke akun atau atur ulang kata sandi.'},{status:409,headers});
 const rahasia=process.env.SUPABASE_SERVICE_ROLE_KEY!;
 const hash=(nilai:string)=>createHmac('sha256',rahasia).update(nilai).digest('hex');
 const ip=request.headers.get('x-real-ip')??request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()??'unknown';
 for(const [kunci,batas,detik] of [
  [`semua:${new Date().toISOString().slice(0,10)}`,100,86400],
  [`ip:${hash(ip)}`,15,3600],
  [`email:${hash(email)}`,3,86400],
  [`wa:${hash(whatsapp)}`,3,86400],
 ] as const){
  const kuota=await db.rpc('ambil_kuota_otp_pmb',{p_kunci:kunci,p_batas:batas,p_detik:detik});
  if(kuota.error)return Response.json({pesan:'Pembatasan permintaan belum siap. Coba lagi nanti.'},{status:503,headers});
  if(!kuota.data)return Response.json({pesan:'Batas permintaan kode tercapai. Coba lagi nanti.'},{status:429,headers});
 }
 const hasil=await db.auth.admin.generateLink({type:'signup',email,password:sandi,options:{data:{
  full_name:nama,jenis_kelamin:jenisKelamin,whatsapp,persetujuan_data:true,
  sumber_akun:'pmb-web',tantangan_akun_id:tantanganId,
 }}});
 if(hasil.error){
  const sudahAda=/already|registered|exists|duplicate/i.test(hasil.error.message);
  return Response.json({pesan:sudahAda?'Email ini sudah pernah digunakan. Masuk ke akun atau atur ulang kata sandi.':'Akun belum dapat dibuat. Coba lagi.'},{status:sudahAda?409:500,headers});
 }
 const kode=hasil.data.properties.email_otp;
 if(!/^[0-9]{8}$/.test(kode))return Response.json({pesan:'Akun dibuat, tetapi panjang kode verifikasi belum sesuai. Hubungi admisi.'},{status:500,headers});
 const {PMB_SMTP_HOST:host,PMB_SMTP_PORT:port,PMB_SMTP_USER:user,PMB_SMTP_APP_PASSWORD:pass}=process.env;
 const transport=nodemailer.createTransport({host,port:Number(port),secure:Number(port)===465,auth:{user,pass},connectionTimeout:8000});
 const situs=(process.env.NEXT_PUBLIC_SITE_URL??new URL(request.url).origin).replace(/\/$/,'');
 const html=`<!doctype html><html lang="id"><head><meta charset="utf-8"></head><body style="margin:0;background:#f3f6fa;font-family:Arial,sans-serif;color:#14253d"><table role="presentation" style="width:100%;max-width:560px;margin:24px auto;border-spacing:0;background:#fff;border-radius:14px;overflow:hidden"><tr><td style="padding:22px 28px;background:#142b49;color:#fff;font-size:17px;font-weight:bold"><img src="${escape(situs)}/logo-utdi.png" alt="Logo UTDI" width="48" height="48" style="display:block;margin-bottom:12px">Universitas Teknologi Digital Indonesia<br><span style="font-size:11px;font-weight:normal">PENERIMAAN MAHASISWA BARU</span></td></tr><tr><td style="padding:28px"><h1 style="font-size:24px;color:#142b49">Konfirmasi akun PMB-mu</h1><p>Masukkan kode berikut pada halaman verifikasi akun PMB UTDI.</p><p style="padding:18px;background:#f4f7fc;border:1px solid #cbd9eb;border-radius:10px;text-align:center;font:bold 30px monospace;letter-spacing:.12em">${escape(kode)}</p><p>Kode berlaku 10 menit. Jangan berikan kepada siapa pun.</p><p><a href="${escape(situs)}/verifikasi-akun" style="display:inline-block;padding:12px 18px;background:#1d4aa7;color:#fff;text-decoration:none;border-radius:7px">Buka halaman verifikasi</a></p></td></tr><tr><td style="padding:18px 28px;background:#f7f9fc;font-size:12px">UTDI · Jl. Raya Janti No. 143, Banguntapan, Bantul, DI Yogyakarta 55198<br>admisi@utdi.ac.id</td></tr></table></body></html>`;
 const [emailHasil,waHasil]=await Promise.allSettled([
  transport.sendMail({from:'"PMB UTDI" <admisi@utdi.ac.id>',to:email,subject:'Kode verifikasi akun PMB UTDI',text:`Kode verifikasi akun PMB UTDI: ${kode}. Berlaku 10 menit. Jangan bagikan kode ini.`,html}),
  kirimOtpPendaftaranWhatsapp(whatsapp,kode),
 ]);
 if(emailHasil.status==='rejected')console.error('Email aktivasi PMB gagal dikirim.');
 if(waHasil.status==='rejected')console.error('WhatsApp aktivasi PMB gagal dikirim:',waHasil.reason instanceof Error?waHasil.reason.message:'Kesalahan tak dikenal.');
 return Response.json({akunDibuat:true,emailDikirim:emailHasil.status==='fulfilled',waDikirim:waHasil.status==='fulfilled'},{headers});
}
