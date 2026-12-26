'use client';
import {createContext,useCallback,useContext,useEffect,useId,useMemo,useState,type ReactNode} from 'react';

type BusyContextValue={setTask:(id:string,label:string|null)=>void};
const BusyContext=createContext<BusyContextValue|null>(null);

/** Indikator tunggu bersama untuk proses simpan/kirim. Semua warna berasal dari tema aktif. */
export function OrbitDotProvider({children}:{children:ReactNode}){
 const [tasks,setTasks]=useState<Record<string,string>>({});
 const [visible,setVisible]=useState(false);
 const setTask=useCallback((id:string,label:string|null)=>setTasks(previous=>{
  const next={...previous};
  if(label)next[id]=label;else delete next[id];
  return next;
 }),[]);
 const context=useMemo(()=>({setTask}),[setTask]);
 const labels=Object.values(tasks);
 const active=labels.length>0;
 useEffect(()=>{if(!active){setVisible(false);return}const timer=window.setTimeout(()=>setVisible(true),180);return()=>window.clearTimeout(timer)},[active]);
 return <BusyContext.Provider value={context}>{children}{visible&&active&&<div className="orbit-dot-backdrop" role="status" aria-live="polite" aria-label={labels.at(-1)??'Memproses permintaan'}>
  <div className="orbit-dot-card"><div className="orbit-dot-graphic" aria-hidden="true"><span className="orbit-dot-ring"/><span className="orbit-dot-core"/><span className="orbit-dot-satellite"/></div><strong>{labels.at(-1)}</strong><span>Mohon tunggu sebentar…</span></div>
 </div>}</BusyContext.Provider>;
}

/** Pengganti useState(false) untuk operasi asinkron yang menunggu penyimpanan. */
export function useOrbitBusy(label='Memproses data…'){
 const [busy,setBusy]=useState(false);
 const id=useId();
 const context=useContext(BusyContext);
 useEffect(()=>{if(!busy)return;context?.setTask(id,label);return()=>context?.setTask(id,null)},[busy,context,id,label]);
 return [busy,setBusy] as const;
}

