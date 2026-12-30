'use client';

import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {CircleAlert,CircleCheck,Info,X} from 'lucide-react';
import styles from './PemberitahuanCalon.module.css';

const ikon={sukses:CircleCheck,galat:CircleAlert,info:Info};
type Jenis=keyof typeof ikon;
type Toast={jenis:Jenis;pesan:string};
type Tampilkan=(jenis:Jenis,pesan:string)=>void;

// Formulir yang sama juga bisa dibuka petugas. Hanya portal calon memasang penyedia ini.
const ToastContext=createContext<Tampilkan>(()=>{});
export function useToastCalon(){return useContext(ToastContext)}

export function ToastCalon({children}:{children:ReactNode}){
 const [toast,setToast]=useState<Toast|null>(null);
 const [jeda,setJeda]=useState(false);
 const terakhir=useRef(0);
 const tampilkan=useCallback<Tampilkan>((jenis,pesan)=>{
  // Pembaruan progres setelah penyimpanan tidak boleh menutupi hasil tindakan calon.
  if(jenis==='info'&&Date.now()-terakhir.current<4500)return;
  if(jenis!=='info')terakhir.current=Date.now();
  setToast({jenis,pesan});
 },[]);
 useEffect(()=>{
  if(!toast||jeda)return;
  const timer=window.setTimeout(()=>setToast(null),toast.jenis==='galat'?5000:4200);
  return ()=>window.clearTimeout(timer);
 },[toast,jeda]);
 const Ikon=toast&&ikon[toast.jenis];
 return <ToastContext.Provider value={tampilkan}>
  {children}
  <div className={styles.lokasi} aria-live="polite" aria-atomic="true">
   {toast&&Ikon&&<div className={styles.toast} data-jenis={toast.jenis}
    onMouseEnter={()=>setJeda(true)} onMouseLeave={()=>setJeda(false)}
    onFocus={()=>setJeda(true)} onBlur={()=>setJeda(false)}>
    <Ikon size={21} aria-hidden/><span>{toast.pesan}</span>
    <button type="button" aria-label="Tutup notifikasi" onClick={()=>{setToast(null);setJeda(false)}}><X size={18} aria-hidden/></button>
   </div>}
  </div>
 </ToastContext.Provider>;
}
