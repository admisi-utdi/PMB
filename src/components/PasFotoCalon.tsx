'use client';

import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import styles from './PasFotoCalon.module.css';

export function PasFotoCalon({pendaftaranId,penggunaId}:{pendaftaranId?:string;penggunaId?:string}){
 const db=useMemo(()=>createPmbClient(),[]);
 const [foto,setFoto]=useState<{kunci:string;url:string}>();
 const kunci=pendaftaranId??penggunaId;
 useEffect(()=>{
  const identitas=kunci;
  if(!identitas)return;
  const controller=new AbortController();
  let url:string|undefined;
  async function muat(){
   let query=db.from('berkas_pendaftaran').select('id,lokasi_berkas,pendaftaran!inner(pengguna_id)')
    .eq('jenis','pas_foto');
   query=pendaftaranId?query.eq('pendaftaran_id',pendaftaranId):query.eq('pendaftaran.pengguna_id',penggunaId);
   const {data}=await query.order('diunggah_pada',{ascending:false}).limit(1).maybeSingle();
   if(!data||controller.signal.aborted)return;
   let file:Blob|null;
   if(data.lokasi_berkas.includes('/drive/')){
    const {data:{session}}=await db.auth.getSession();
    if(!session)return;
    const response=await fetch('/api/berkas?id='+encodeURIComponent(data.id),{
     headers:{Authorization:'Bearer '+session.access_token},signal:controller.signal,
    });
    if(!response.ok)return;
    file=await response.blob();
   }else{
    const hasil=await db.storage.from('berkas-pmb').download(data.lokasi_berkas);
    file=hasil.data;
   }
   if(!file||!['image/jpeg','image/png'].includes(file.type)||controller.signal.aborted)return;
   url=URL.createObjectURL(file);
   setFoto({kunci:identitas!,url});
  }
  void muat().catch(()=>{});
  return()=>{controller.abort();if(url)URL.revokeObjectURL(url)};
 },[db,kunci,pendaftaranId,penggunaId]);
 if(!foto||foto.kunci!==kunci)return null;
 // Blob privat berasal dari sesi calon sehingga tidak masuk cache pengoptimal gambar.
 // eslint-disable-next-line @next/next/no-img-element
 return <img src={foto.url} alt="Pas foto calon" width={76} height={96} className={styles.foto}/>;
}
