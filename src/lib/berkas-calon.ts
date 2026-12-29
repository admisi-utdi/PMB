import type {createPmbClient} from './supabase';
import {headerCalonPendaftaran} from './pendaftaran-admin';

type Klien = ReturnType<typeof createPmbClient>;
export type UnggahanCalon = {jenis:string;lokasi:string;nama:string};

export type BerkasTahap3 = {
 jenis:string;nama:string;keterangan:string;format_berkas:string[];wajib:boolean;
 berkas_id:string|null;nama_asli:string|null;lokasi_berkas:string|null;
 status:'belum_unggah'|'menunggu'|'sesuai'|'perbaiki';catatan:string;revisi:string|null;
 kategori_kip?:string|null;prioritas_kip?:number|null;
};

export const statusBerkasTahap3:Record<BerkasTahap3['status'],string>={
 belum_unggah:'Belum diunggah',menunggu:'Menunggu pemeriksaan',sesuai:'Sesuai',perbaiki:'Perlu perbaikan',
};

export async function bacaBerkasTahap3(db:Klien,id:string,kip=false):Promise<BerkasTahap3[]>{
 const {data,error}=await db.rpc(kip?'berkas_pencalonan_kip_pmb':'berkas_tahap3_pmb',{p_id:id});
 if(error)throw Error(error.message);
 return data??[];
}
const ekstensi:Record<string,string>={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png'};
const driveAktif=process.env.NEXT_PUBLIC_DRIVE_UPLOAD_ENABLED==='true';

export async function unggahBerkasCalon(db:Klien,file:File,jenis:string,pendaftaranId?:string):Promise<UnggahanCalon>{
 const {data:{session}}=await db.auth.getSession();
 if(!session)throw Error('Sesi berakhir. Silakan masuk kembali.');
 const ext=ekstensi[file.type];
 if(!ext||file.size<1||file.size>6291456)throw Error('Format berkas tidak sesuai atau ukuran melebihi 6 MB.');
 const nama=file.name.slice(0,180);
 if(driveAktif){
  if(file.size>3*1024*1024){
   const aman=file.name===nama?file:new File([file],nama,{type:file.type});
   const data=await unggahDriveBertahap(aman,jenis,session.access_token,undefined,pendaftaranId);
   return {jenis,...data};
  }
  const form=new FormData();
  form.append('berkas',file,nama);
  form.append('jenis',jenis);
  if(pendaftaranId)form.append('pendaftaran_id',pendaftaranId);
  const res=await fetch('/api/berkas',{method:'POST',headers:{Authorization:'Bearer '+session.access_token},body:form});
  const data=await res.json();
  if(!res.ok||typeof data.lokasi!=='string')throw Error(data.pesan??'Berkas belum dapat diunggah.');
  return {jenis,lokasi:data.lokasi,nama};
 }
 const form=new FormData();form.append('berkas',file,nama);form.append('jenis',jenis);
 if(pendaftaranId)form.append('pendaftaran_id',pendaftaranId);
 const res=await fetch('/api/berkas',{method:'POST',headers:{Authorization:'Bearer '+session.access_token},body:form});
 const hasil=await res.json();if(!res.ok||typeof hasil.lokasi!=='string')throw Error(hasil.pesan??'Berkas belum dapat diunggah.');
 return {jenis,lokasi:hasil.lokasi,nama};
}

export async function hapusUnggahanCalon(db:Klien,unggahan:UnggahanCalon[]){
 const {data:{session}}=await db.auth.getSession();
 if(!session)return;
 if(driveAktif){
  await Promise.allSettled(unggahan.map(({lokasi})=>fetch('/api/berkas?lokasi='+encodeURIComponent(lokasi),
   {method:'DELETE',headers:{Authorization:'Bearer '+session.access_token}})));
 }else{
  await db.storage.from('berkas-pmb').remove(unggahan.map(item=>item.lokasi));
 }
}
export async function unggahDriveBertahap(file:File,jenis:string,token:string,calonAdminId?:string,pendaftaranId?:string){
 const headers={Authorization:`Bearer ${token}`,...(calonAdminId?{[headerCalonPendaftaran]:calonAdminId}:{})};
 const start=await fetch('/api/berkas/sesi',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({nama:file.name,jenis,mime:file.type,ukuran:file.size,pendaftaran_id:pendaftaranId})});
 const sesi=await start.json();if(!start.ok)throw Error(sesi.pesan??'Sesi unggah berkas gagal dibuat.');
 let offset=0;
 while(offset<file.size){const part=file.slice(offset,Math.min(offset+sesi.ukuranPotongan,file.size));const res=await fetch(`/api/berkas/sesi?id=${encodeURIComponent(sesi.id)}`,{method:'PUT',headers:{...headers,'Content-Type':'application/octet-stream','X-Upload-Offset':String(offset)},body:part});const result=await res.json();if(!res.ok)throw Error(result.pesan??'Unggah berkas terputus.');if(result.selesai)return {lokasi:result.lokasi,nama:file.name};if(result.berikutnya<=offset)throw Error('Unggah berkas tidak bergerak.');offset=result.berikutnya}
 throw Error('Unggah berkas belum selesai.');
}
