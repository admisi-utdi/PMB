'use client';

import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import styles from './RplAsesmenKaprodi.module.css';

type Dokumen={id:string;nama:string;label:string;grup:string;url:string};
export function RplDokumenKaprodi({id}:{id:string}){
 const db=useMemo(createPmbClient,[]);
 const [daftar,setDaftar]=useState<Dokumen[]>([]),[pilih,setPilih]=useState('');
 const [preview,setPreview]=useState<{src:string;mime:string}|null>(null);
 const [pesan,setPesan]=useState('Memuat dokumen…'),[ulang,setUlang]=useState(0);
 const aktif=daftar.find(d=>d.id===pilih);
 useEffect(()=>{
  const ctrl=new AbortController();
  async function baca(){
   const {data:{session}}=await db.auth.getSession();
   const r=await fetch('/api/rpl/dokumen-kaprodi?pengajuan='+id,{signal:ctrl.signal,headers:{Authorization:'Bearer '+session?.access_token}});
   if(!r.ok)throw Error();
   const items:Dokumen[]=await r.json();
   if(ctrl.signal.aborted)return;
   setDaftar(items);
   setPilih(old=>items.some(d=>d.id===old)?old:(items.find(d=>d.grup==='Bukti sanggahan')??items.find(d=>/transkrip/i.test(d.label))??items[0])?.id??'');
   setPesan(items.length?'':'Belum ada dokumen.');
  }
  void baca().catch(()=>{if(!ctrl.signal.aborted)setPesan('Daftar dokumen gagal dimuat.')});
  return ()=>ctrl.abort();
 },[db,id,ulang]);
 useEffect(()=>{
  if(!aktif)return;
  const ctrl=new AbortController();let src='';
  setPreview(null);setPesan('Membuka dokumen…');
  async function buka(d:Dokumen){
   const {data:{session}}=await db.auth.getSession();
   const r=await fetch(d.url,{signal:ctrl.signal,headers:{Authorization:'Bearer '+session?.access_token}});
   if(!r.ok)throw Error();
   const b=await r.blob();
   if(ctrl.signal.aborted)return;
   src=URL.createObjectURL(b);setPreview({src,mime:b.type});setPesan('');
  }
  void buka(aktif).catch(()=>{if(!ctrl.signal.aborted)setPesan('Dokumen gagal dibuka.')});
  return ()=>{ctrl.abort();if(src)URL.revokeObjectURL(src)};
 },[aktif,db,ulang]);
 return <aside className={styles.dokumen}><h3>Dokumen sumber</h3>
  {daftar.length>0&&<label>Pilih dokumen<select value={pilih} onChange={e=>setPilih(e.target.value)}>
   {['Bukti sanggahan','Berkas RPL','Berkas pendaftaran'].map(grup=><optgroup key={grup} label={grup}>
    {daftar.filter(d=>d.grup===grup).map(d=><option key={d.id} value={d.id}>{d.label} · {d.nama}</option>)}</optgroup>)}
  </select></label>}
  {pesan&&<p role="status">{pesan}</p>}
  {pesan.includes('gagal')&&<button type="button" onClick={()=>setUlang(x=>x+1)}>Coba lagi</button>}
  {preview&&aktif&&<>{preview.mime==='application/pdf'?<iframe title={aktif.nama} src={preview.src+'#view=FitH'}/>:
    ['image/jpeg','image/png'].includes(preview.mime)?<img alt={aktif.nama} src={preview.src}/>:<p>Unduh untuk melihat format dokumen ini.</p>}
    <div>{['application/pdf','image/jpeg','image/png'].includes(preview.mime)&&<><a href={preview.src} target="_blank" rel="noopener noreferrer">Perbesar</a> · </>}<a href={preview.src} download={aktif.nama}>Unduh dokumen</a></div></>}
 </aside>
}
