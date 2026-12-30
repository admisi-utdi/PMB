'use client';

import {createContext,useCallback,useContext,useEffect,useRef,useState,useSyncExternalStore,type ReactNode} from 'react';
import {CircleAlert,CircleCheck,Info,X} from 'lucide-react';
import styles from './Toast.module.css';

const ikon={sukses:CircleCheck,galat:CircleAlert,info:Info};
type Jenis=keyof typeof ikon;
type Pesan={id:number;jenis:Jenis;pesan:string};
type Tampilkan=(jenis:Jenis,pesan:string)=>void;

// Formulir bersama juga digunakan di halaman publik tanpa penyedia toast.
const ToastContext=createContext<Tampilkan>(()=>{});
export function useToast(){return useContext(ToastContext)}

// Beberapa panel tetap ada di DOM saat ditutup. Orbit Dot dan menu bisa
// dirender di luar PortalShell sehingga kita memeriksa seluruh dokumen.
const penghalang=[
 'dialog[open]',
 ':is([aria-modal="true"],[role="dialog"],[role="alertdialog"],[role="menu"]):not(dialog):not([hidden]):not([aria-hidden="true"])',
 '.orbit-dot-backdrop','.app-scrim',
].join(',');
function tertutup(){
 return document.hidden||document.querySelector(penghalang)!==null;
}
function pantauLapisan(periksa:()=>void){
 const observer=new MutationObserver(periksa);
 observer.observe(document.body,{
  subtree:true,childList:true,attributeFilter:['open','role','aria-modal','hidden','aria-hidden'],
 });
 document.addEventListener('visibilitychange',periksa);
 return ()=>{
  observer.disconnect();
  document.removeEventListener('visibilitychange',periksa);
 };
}

export function ToastProvider({children}:{children:ReactNode}){
 const [antrean,setAntrean]=useState<Pesan[]>([]);
 const urutan=useRef(0);
 const tampilkan=useCallback<Tampilkan>((jenis,pesan)=>{
  if(!pesan.trim())return;
  const baru={id:++urutan.current,jenis,pesan};
  setAntrean(daftar=>{
   const akhir=daftar.at(-1);
   if(akhir?.jenis===jenis&&akhir.pesan===pesan)return daftar;
   return [...daftar,baru];
  });
 },[]);
 const tutup=useCallback((id:number)=>{
  setAntrean(daftar=>daftar[0]?.id===id?daftar.slice(1):daftar);
 },[]);
 const aktif=antrean[0];
 return <ToastContext.Provider value={tampilkan}>
  {children}
  <div className={styles.lokasi} aria-live="polite" aria-atomic="true">
   {aktif&&<GiliranToast key={aktif.id} item={aktif} tutup={tutup}/>}
  </div>
 </ToastContext.Provider>;
}

function GiliranToast({item,tutup}:{item:Pesan;tutup:(id:number)=>void}){
 // Pantau hanya ketika ada antrean. Jangan tampilkan atau umumkan pesan
 // sampai semua lapisan tertutup. Waktu baca dimulai saat benar-benar terlihat.
 const terhalang=useSyncExternalStore(pantauLapisan,tertutup,()=>true);
 if(terhalang)return null;
 return <Notifikasi item={item} tutup={tutup}/>;
}

function Notifikasi({item,tutup}:{item:Pesan;tutup:(id:number)=>void}){
 const [disorot,setDisorot]=useState(false);
 const [fokus,setFokus]=useState(false);
 useEffect(()=>{
  if(disorot||fokus)return;
  const timer=window.setTimeout(()=>{
   if(!tertutup())tutup(item.id);
  },item.jenis==='galat'?5000:4200);
  return ()=>window.clearTimeout(timer);
 },[item,tutup,disorot,fokus]);
 const Ikon=ikon[item.jenis];
 return <div className={styles.toast} data-jenis={item.jenis}
  onPointerEnter={e=>setDisorot(e.pointerType==='mouse')} onPointerLeave={()=>setDisorot(false)}
  onFocus={()=>setFokus(true)} onBlur={()=>setFokus(false)}>
  <Ikon size={21} aria-hidden/><span>{item.pesan}</span>
  <button type="button" aria-label="Tutup notifikasi" onClick={()=>tutup(item.id)}><X size={18} aria-hidden/></button>
 </div>;
}
