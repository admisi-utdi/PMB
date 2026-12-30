'use client';

import {createContext,useContext,useEffect,useMemo,useState,type ReactNode} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {PERKEMBANGAN_CALON_BERUBAH} from '@/lib/perkembangan-calon';
import styles from './PasFotoCalon.module.css';

type Target={pendaftaranId?:string;penggunaId?:string};
type Foto={kunci:string;pendaftaranId:string;url:string};
const FotoAkun=createContext<{penggunaId?:string;foto?:Foto}>({});

// Satu unduhan privat untuk avatar, beranda, dan akun selama sesi calon.
export function FotoAkunCalon({penggunaId,children}:{penggunaId?:string;children:ReactNode}){
 const foto=useFotoPrivat({penggunaId});
 const nilai=useMemo(()=>({penggunaId,foto}),[penggunaId,foto]);
 return <FotoAkun.Provider value={nilai}>{children}</FotoAkun.Provider>;
}

function useFotoPrivat({pendaftaranId,penggunaId}:Target){
 const db=useMemo(()=>createPmbClient(),[]);
 const [foto,setFoto]=useState<Foto>();
 const kunci=pendaftaranId??penggunaId;
 useEffect(()=>{
  if(!kunci)return;
  let controller:AbortController|undefined;
  let url:string|undefined,lokasi:string|undefined;
  async function muat(signal:AbortSignal,identitas:string){
   let query=db.from('berkas_pendaftaran').select('id,pendaftaran_id,lokasi_berkas,pendaftaran!inner(pengguna_id)')
    .eq('jenis','pas_foto');
   query=pendaftaranId?query.eq('pendaftaran_id',pendaftaranId):query.eq('pendaftaran.pengguna_id',penggunaId);
   const {data,error}=await query.order('diunggah_pada',{ascending:false}).limit(1).abortSignal(signal).maybeSingle();
   if(signal.aborted||error)return;
   if(!data?.lokasi_berkas){
    setFoto(undefined);
    if(url)URL.revokeObjectURL(url);
    url=lokasi=undefined;
    return;
   }
   if(lokasi===data.lokasi_berkas)return;
   if(url)URL.revokeObjectURL(url);
   setFoto(undefined);
   url=lokasi=undefined;
   let file:Blob|null;
   if(data.lokasi_berkas.includes('/drive/')){
    const {data:{session}}=await db.auth.getSession();
    if(!session||signal.aborted)return;
    const response=await fetch('/api/berkas?id='+encodeURIComponent(data.id),{
     headers:{Authorization:'Bearer '+session.access_token},signal,cache:'no-store',
    });
    if(!response.ok)return;
    file=await response.blob();
   }else{
    const hasil=await db.storage.from('berkas-pmb').download(data.lokasi_berkas,{}, {signal,cache:'no-store'});
    file=hasil.data;
   }
   if(!file||!['image/jpeg','image/png'].includes(file.type)||signal.aborted)return;
   url=URL.createObjectURL(file);
   lokasi=data.lokasi_berkas;
   setFoto({kunci:identitas,pendaftaranId:data.pendaftaran_id,url});
  }
  const perbarui=()=>{
   controller?.abort();
   controller=new AbortController();
   void muat(controller.signal,kunci).catch(()=>{});
  };
  perbarui();
  if(penggunaId)window.addEventListener(PERKEMBANGAN_CALON_BERUBAH,perbarui);
  return()=>{
   window.removeEventListener(PERKEMBANGAN_CALON_BERUBAH,perbarui);
   controller?.abort();
   if(url)URL.revokeObjectURL(url);
  };
 },[db,kunci,pendaftaranId,penggunaId]);
 return foto?.kunci===kunci?foto:undefined;
}

export function PasFotoCalon({pendaftaranId,penggunaId,pengganti=null,avatar=false}:Target&{pengganti?:ReactNode;avatar?:boolean}){
 const akun=useContext(FotoAkun);
 const bersama=akun.penggunaId&&(penggunaId===akun.penggunaId||pendaftaranId&&(!akun.foto||akun.foto.pendaftaranId===pendaftaranId));
 const sendiri=useFotoPrivat(bersama?{}:{pendaftaranId,penggunaId});
 const foto=bersama?akun.foto:sendiri;
 const [rusak,setRusak]=useState<string>();
 if(!foto||foto.url===rusak)return pengganti;
 // Blob privat berasal dari sesi calon sehingga tidak masuk cache pengoptimal gambar.
 // eslint-disable-next-line @next/next/no-img-element
 return <img src={foto.url} alt={avatar?'':'Pas foto calon'} width={avatar?36:76} height={avatar?36:96}
  className={avatar?styles.avatar:styles.foto} onError={()=>setRusak(foto.url)}/>;
}
