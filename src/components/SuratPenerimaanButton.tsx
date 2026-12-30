'use client';
import {namaUnduhan} from '@/lib/nama-unduhan';
import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {useOrbitBusy} from './OrbitDot';
import {useToastCalon} from './ToastCalon';

export function SuratPenerimaanButton({pendaftaranId,children,jenis='penerimaan'}:{pendaftaranId:string;children:ReactNode;jenis?:'penerimaan'|'nim'}){
 const judul=jenis==='nim'?'Bukti registrasi dan NIM':'Surat penerimaan';
 const toast=useToastCalon();
 const db=useMemo(()=>createPmbClient(),[]);
 const permintaan=useRef<AbortController|null>(null);
 const [sibuk,setSibuk]=useOrbitBusy('Menyiapkan PDF…'),[galat,setGalat]=useState('');

 useEffect(()=>()=>{
  permintaan.current?.abort();
  permintaan.current=null;
 },[]);

 async function unduh(){
  if(permintaan.current)return;
  const controller=new AbortController();
  permintaan.current=controller;
  setSibuk(true);
  setGalat('');
  const timeout=window.setTimeout(()=>controller.abort(),30000);
  try{
   const {data:{session}}=await db.auth.getSession();
   if(!session)throw Error('Sesi berakhir. Silakan masuk kembali.');
   const response=await fetch(`/api/${jenis}?pendaftaran_id=${encodeURIComponent(pendaftaranId)}`,{
    headers:{Authorization:`Bearer ${session.access_token}`},signal:controller.signal,
   });
   if(!response.ok){
    const data=await response.json().catch(()=>null);
    throw Error(data?.pesan??`${judul} belum dapat diunduh. Silakan coba lagi.`);
   }
   const blob=await response.blob();
   if(permintaan.current!==controller)return;
   const url=URL.createObjectURL(blob);
   const tautan=document.createElement('a');
   tautan.href=url;
   tautan.download=namaUnduhan(response,`${judul}.pdf`);
   document.body.append(tautan);
   try{tautan.click();toast('sukses','Unduhan PDF dimulai.')}
   finally{
    tautan.remove();
    window.setTimeout(()=>URL.revokeObjectURL(url),30000);
   }
  }catch(cause){
   if(permintaan.current===controller){
    toast('galat','PDF belum dapat diunduh. Coba lagi.');
    setGalat(controller.signal.aborted?'Unduhan PDF terlalu lama. Periksa koneksi lalu coba lagi.':cause instanceof Error?cause.message:`${judul} belum dapat diunduh.`);
   }
  }finally{
   window.clearTimeout(timeout);
   if(permintaan.current===controller){permintaan.current=null;setSibuk(false)}
  }
 }

 return <>
  <button type="button" className="v2-primary" disabled={sibuk} aria-busy={sibuk} onClick={()=>void unduh()}>{sibuk?'Menyiapkan PDF…':children}</button>
  {galat&&<p className="v2-error" role="alert">{galat}</p>}
 </>;
}
