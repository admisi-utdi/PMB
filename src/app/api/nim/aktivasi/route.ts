import {galatPublik} from '@/lib/server/request-security';
import {bacaJson} from '@/lib/server/request-security';
import {NextResponse} from 'next/server';
import nodemailer from 'nodemailer';
import {buatPesanNimAktif} from '@/lib/server/email-notifikasi';
import {adminDb,session} from '@/lib/server/pmb-auth';

export const runtime='nodejs';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request:Request){
 const akun=await session(request);
 if(!akun)return NextResponse.json({pesan:'Silakan masuk kembali.'},{status:401});
 const id=(await bacaJson(request).catch(()=>null))?.pendaftaran_id;
 if(typeof id!=='string'||!uuid.test(id))return NextResponse.json({pesan:'Pendaftaran tidak valid.'},{status:400});
 const {data:milikAkun}=await akun.db.from('pendaftaran').select('id')
  .eq('id',id).eq('pengguna_id',akun.user.id).eq('status','diterima').is('mundur_pada',null).maybeSingle();
 if(!milikAkun)return NextResponse.json({pesan:'Pendaftaran tidak tersedia.'},{status:403});
 const status=await akun.db.rpc('status_nim_pmb',{p_pendaftaran:id});
 if(status.error)return NextResponse.json({pesan:'Pendaftaran tidak tersedia.'},{status:403});
 if(!status.data?.[0]?.aktif){
  const aktivasi=await akun.db.rpc('aktivasi_nim_pmb',{p_pendaftaran:id});
  if(aktivasi.error)return NextResponse.json({pesan:aktivasi.error.code==='P0001'?aktivasi.error.message:galatPublik('nim_activation_failed')},{status:409});
 }
 // Read through the signed-in session before using the server role to claim delivery.
 const {data:nim}=await akun.db.from('penerbitan_nim_pmb')
  .select('nim,email_aktivasi_status,email_aktivasi_dicoba_pada').eq('pendaftaran_id',id).eq('status_nim','berlaku').maybeSingle();
 if(!nim)return NextResponse.json({aktif:true,email:'gagal'});
 if(nim.email_aktivasi_status==='terkirim'||nim.email_aktivasi_status==='mengirim'&&Date.now()-new Date(nim.email_aktivasi_dicoba_pada??0).getTime()<300000){
  return NextResponse.json({aktif:true,email:nim.email_aktivasi_status});
 }
 const {PMB_SMTP_HOST:host,PMB_SMTP_PORT:port,PMB_SMTP_USER:user,PMB_SMTP_APP_PASSWORD:pass}=process.env;
 if(!host||!port||!user||!pass)return NextResponse.json({aktif:true,email:'gagal'});
 const db=adminDb();
 const claim=await db.from('penerbitan_nim_pmb').update({email_aktivasi_status:'mengirim',email_aktivasi_dicoba_pada:new Date().toISOString()})
  .eq('pendaftaran_id',id).eq('status_nim','berlaku').not('diaktivasi_pada','is',null)
  .or(`email_aktivasi_status.in.(belum_dikirim,gagal),and(email_aktivasi_status.eq.mengirim,email_aktivasi_dicoba_pada.lt.${new Date(Date.now()-300000).toISOString()}),and(email_aktivasi_status.eq.mengirim,email_aktivasi_dicoba_pada.is.null)`).select('pendaftaran_id').maybeSingle();
 if(claim.error)return NextResponse.json({aktif:true,email:'gagal'});
 if(!claim.data)return NextResponse.json({aktif:true,email:'mengirim'});
 try{
  const {data:pendaftaran,error}=await akun.db.from('data_awal_pendaftaran').select('email').eq('pendaftaran_id',id).single();
  if(error||!pendaftaran?.email)throw Error('Email pendaftaran tidak tersedia.');
  const smtp=nodemailer.createTransport({host,port:Number(port),secure:Number(port)===465,auth:{user,pass},connectionTimeout:8000,greetingTimeout:8000,socketTimeout:12000});
  await smtp.sendMail({from:'"PMB UTDI" <admisi@utdi.ac.id>',to:{address:pendaftaran.email,name:''},...buatPesanNimAktif()});
 }catch{
  await db.from('penerbitan_nim_pmb').update({email_aktivasi_status:'gagal'}).eq('pendaftaran_id',id).eq('email_aktivasi_status','mengirim');
  return NextResponse.json({aktif:true,email:'gagal'});
 }
 const hasil=await db.from('penerbitan_nim_pmb')
  .update({email_aktivasi_status:'terkirim',email_aktivasi_terkirim_pada:new Date().toISOString()})
  .eq('pendaftaran_id',id).eq('email_aktivasi_status','mengirim');
 return NextResponse.json({aktif:true,email:hasil.error?'mengirim':'terkirim'});
}
