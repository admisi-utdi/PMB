'use client';
import {namaUnduhan} from '@/lib/nama-unduhan';
import {useEffect,useId,useMemo,useRef,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';

export function SuratPenerimaanButton({pendaftaranId,children,jenis='penerimaan'}:{pendaftaranId:string;children:React.ReactNode;jenis?:'penerimaan'|'nim'}){
 const judul=jenis==='nim'?'Bukti registrasi dan NIM':'Surat penerimaan';
 const db=useMemo(()=>createPmbClient(),[]),dialog=useRef<HTMLDialogElement>(null),title=useId();
 const [namaFile,setNamaFile]=useState('');
 const [open,setOpen]=useState(false),[url,setUrl]=useState(''),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 useEffect(()=>{
  if(!open)return;
  dialog.current?.showModal();
  const controller=new AbortController();let active=true,objectUrl='';
  setUrl('');setError('');
  const timeout=window.setTimeout(()=>controller.abort(),30000);
  void(async()=>{
   const {data:{session}}=await db.auth.getSession();
   if(!active)return;
   if(!session)throw Error('Sesi berakhir. Silakan masuk kembali.');
   const response=await fetch(`/api/${jenis}?pendaftaran_id=${encodeURIComponent(pendaftaranId)}`,{headers:{Authorization:`Bearer ${session.access_token}`},signal:controller.signal});
   if(!response.ok){const data=await response.json().catch(()=>null);throw Error(data?.pesan??judul+' belum dapat dibuka. Silakan coba lagi.')}
   const blob=await response.blob();
   if(!active)return;
   setNamaFile(namaUnduhan(response,judul+'.pdf'));objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);
  })().catch(cause=>{if(active)setError(controller.signal.aborted?'Pemuatan surat terlalu lama. Periksa koneksi lalu coba lagi.':cause instanceof Error?cause.message:judul+' belum dapat dibuka.')}).finally(()=>window.clearTimeout(timeout));
  return()=>{active=false;controller.abort();window.clearTimeout(timeout);if(objectUrl)URL.revokeObjectURL(objectUrl)};
 },[open,attempt,db,pendaftaranId,jenis,judul]);
 return <><button type="button" className="v2-primary" aria-haspopup="dialog" onClick={()=>setOpen(true)}>{children}</button>
 {open&&<dialog ref={dialog} className="pmb-confirm-dialog pmb-pdf-dialog" aria-labelledby={title} onCancel={event=>{event.preventDefault();setOpen(false)}} onClick={event=>{if(event.target===event.currentTarget)setOpen(false)}}>
  <div className="pmb-confirm-content"><h2 id={title}>{judul}</h2>
   {!url&&!error&&<p role="status" aria-live="polite">Memuat PDF…</p>}
   {error&&<p className="v2-error" role="alert">{error}</p>}
   {url&&<><iframe className="pmb-pdf-preview" src={url} title={judul}/><p className="v2-note">Jika pratinjau tidak tampil di perangkat Anda, gunakan Unduh PDF.</p></>}
   <div className="pmb-confirm-actions">{url&&<a className="v2-primary" href={url} download={namaFile||judul+".pdf"}>Unduh PDF</a>}{error&&<button type="button" className="v2-primary" onClick={()=>setAttempt(n=>n+1)}>Coba lagi</button>}<button type="button" autoFocus onClick={()=>setOpen(false)}>Tutup</button></div>
  </div>
 </dialog>}
 </>;
}
