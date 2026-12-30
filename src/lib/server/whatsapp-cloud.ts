import 'server-only';
import {adminDb} from './pmb-auth';

type Parameter={type:'text';text:string};
type Component={type:'body'|'button';sub_type?:'url'|'quick_reply';index?:string;parameters:Parameter[]};
type PesanTemplate={nomor:string;namaTemplate:string;bahasa:string;komponen?:Component[]};

const nomorInternasional=/^\+[1-9][0-9]{7,14}$/;
const namaValid=/^[a-z0-9_]{1,512}$/;
const bahasaValid=/^[a-z]{2}(?:_[A-Z]{2})?$/;

export function konfigurasiWhatsapp(){
 const {PMB_WA_ACCESS_TOKEN:token,PMB_WA_PHONE_NUMBER_ID:phoneId,PMB_WA_GRAPH_VERSION:version='v21.0'}=process.env;
 return {siap:Boolean(token&&phoneId&&/^\d{8,25}$/.test(phoneId)&&/^v\d+\.\d+$/.test(version)),phoneId:phoneId??'',version};
}

type IzinWhatsapp={revisi:string;diubah_pada:string};

// Tanpa izin yang bisa diverifikasi, jangan pernah menghubungi Meta.
export async function izinWhatsapp():Promise<IzinWhatsapp|null>{
 try{
  const {data,error}=await adminDb().from('pengaturan_whatsapp_pmb')
   .select('aktif,revisi,diubah_pada').eq('id',1).abortSignal(AbortSignal.timeout(3000)).maybeSingle();
  if(error||data?.aktif!==true||!data.revisi||!Number.isFinite(Date.parse(data.diubah_pada)))return null;
  return {revisi:data.revisi,diubah_pada:data.diubah_pada};
 }catch{return null}
}

async function kirimTemplateWhatsapp(input:PesanTemplate,izin:IzinWhatsapp|null){
 // Baca ulang sesaat sebelum pesan keluar jika Admin menonaktifkan WA saat data disiapkan.
 if(!izin||(await izinWhatsapp())?.revisi!==izin.revisi)return null;
 const {PMB_WA_ACCESS_TOKEN:token,PMB_WA_PHONE_NUMBER_ID:phoneId,PMB_WA_GRAPH_VERSION:version='v21.0'}=process.env;
 if(!token||!phoneId||!/^\d{8,25}$/.test(phoneId)||!/^v\d+\.\d+$/.test(version))throw Error('Konfigurasi WhatsApp Cloud API belum lengkap.');
 if(!nomorInternasional.test(input.nomor)||!namaValid.test(input.namaTemplate)||!bahasaValid.test(input.bahasa))throw Error('Nomor atau templat WhatsApp tidak valid.');
 const payload={messaging_product:'whatsapp',to:input.nomor.slice(1),type:'template',template:{name:input.namaTemplate,language:{code:input.bahasa},...(input.komponen?.length?{components:input.komponen}:{})}};
 const response=await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`,{
  method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},
  body:JSON.stringify(payload),cache:'no-store',signal:AbortSignal.timeout(15_000)
 });
 const result=await response.json().catch(()=>null);
 if(!response.ok||!result?.messages?.[0]?.id){
  const code=result?.error?.code;
  const subcode=result?.error?.error_subcode;
  const rincian=[code,subcode].filter((nilai):nilai is number=>typeof nilai==='number'&&Number.isInteger(nilai)).join('/');
  throw Error(`WhatsApp Cloud API menolak pesan${rincian?` (kode ${rincian})`:''}. Periksa templat, nomor, dan izin token di log Meta.`);
 }
 return result.messages[0].id as string;
}

// Kode harus berasal dari Supabase Auth yang sama dengan kode pada email.
// Jangan membuat OTP kedua untuk kanal WhatsApp.
export async function kirimOtpPendaftaranWhatsapp(nomor:string,kode:string,izin:IzinWhatsapp|null){
 if(!/^[0-9]{8}$/.test(kode))throw Error('Kode aktivasi Supabase tidak valid.');
 const kontakAdmisi='6281575521046';
 return kirimTemplateWhatsapp({
  nomor,
  namaTemplate:'pendaftaran_pmb_26',
  bahasa:'id',
  komponen:[
   {type:'body',parameters:[
    {type:'text',text:kode},
    {type:'text',text:'akun PMB UTDI'},
    {type:'text',text:'10 menit'},
    {type:'text',text:kontakAdmisi},
    {type:'text',text:kontakAdmisi},
   ]},
   {type:'button',sub_type:'url',index:'0',parameters:[{type:'text',text:kode}]},
  ],
 },izin);
}

export async function kirimInfoNimWhatsapp(input:{nomor:string;nama:string;tahunAkademik:string;nomorPendaftaran:string;nim:string;prodi:string;email:string},izin:IzinWhatsapp){
 return kirimTemplateWhatsapp({nomor:input.nomor,namaTemplate:'info_nim_mahasiswa_baru',bahasa:'id',komponen:[
  {type:'body',parameters:[input.nama,input.tahunAkademik,input.nomorPendaftaran,input.nim,input.prodi,input.email].map(text=>({type:'text' as const,text}))},
 ]},izin);
}
