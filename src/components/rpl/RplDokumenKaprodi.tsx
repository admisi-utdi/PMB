'use client';

import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {RplTabelBerkas,type FileRpl} from './RplTabelBerkas';

type Dokumen=FileRpl & {kosong?:boolean;id:string;nama:string;label:string;grup:string;url:string};
export function RplDokumenKaprodi({id}:{id:string}){
 const db=useMemo(createPmbClient,[]);
 const [daftar,setDaftar]=useState<Dokumen[]>([]);
 const [pesan,setPesan]=useState('Memuat dokumen…'),[ulang,setUlang]=useState(0);
 useEffect(()=>{
  const ctrl=new AbortController();
  async function baca(){
   const {data:{session}}=await db.auth.getSession();
   const r=await fetch('/api/rpl/dokumen-kaprodi?pengajuan='+id,{signal:ctrl.signal,headers:{Authorization:'Bearer '+session?.access_token}});
   if(!r.ok)throw Error();
   const items:Dokumen[]=await r.json();
   if(ctrl.signal.aborted)return;
   setDaftar(items);
   setPesan(items.length?'':'Belum ada dokumen.');
  }
  void baca().catch(()=>{if(!ctrl.signal.aborted)setPesan('Daftar dokumen gagal dimuat.')});
  return ()=>ctrl.abort();
 },[db,id,ulang]);
 return <>{pesan&&<p role="status">{pesan}</p>}
 {pesan.includes('gagal')&&<button type="button" onClick={()=>setUlang(n=>n+1)}>Muat ulang dokumen</button>}
 {['Berkas pendaftaran','Berkas RPL','Bukti sanggahan'].map(grup=>{
  const rows=daftar.filter(b=>b.grup===grup).sort((a,b)=>a.jenis.localeCompare(b.jenis,'id',{numeric:true})).map(b=>({kode:b.id,nama:b.label,berkas:b.kosong?undefined:b}));
  return rows.length>0&&<section key={grup}><h3>{grup}</h3><RplTabelBerkas baris={rows} tindakan={()=>null}/></section>;
 })}</>
}
