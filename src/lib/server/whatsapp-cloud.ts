import 'server-only';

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

export async function kirimTemplateWhatsapp(input:PesanTemplate){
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
export async function kirimOtpPendaftaranWhatsapp(nomor:string,kode:string){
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
 });
}

export async function kirimInfoNimWhatsapp(input:{nomor:string;nama:string;tahunAkademik:string;nomorPendaftaran:string;nim:string;prodi:string;email:string}){
 return kirimTemplateWhatsapp({nomor:input.nomor,namaTemplate:'info_nim_mahasiswa_baru',bahasa:'id',komponen:[
  {type:'body',parameters:[input.nama,input.tahunAkademik,input.nomorPendaftaran,input.nim,input.prodi,input.email].map(text=>({type:'text' as const,text}))},
 ]});
}
