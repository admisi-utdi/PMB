'use client';
import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';

type Dokumen={pendaftaran_id:string;nim:string;id_drive:string|null;nama_berkas:string|null};
export function BuktiNim(){
 const db=useMemo(()=>createPmbClient(),[]);const [data,setData]=useState<Dokumen[]>([]),[galat,setGalat]=useState('');
 useEffect(()=>{let aktif=true;void db.from('penerbitan_nim_pmb').select('pendaftaran_id,nim,id_drive,nama_berkas').then(({data,error})=>{if(!aktif)return;if(error)setGalat(error.message);else setData((data??[]) as Dokumen[])});return()=>{aktif=false}},[db]);
 async function unduh(item:Dokumen){setGalat('');try{const {data:{session}}=await db.auth.getSession();if(!session)throw Error('Silakan masuk kembali.');const res=await fetch(`/api/nim?pendaftaran_id=${encodeURIComponent(item.pendaftaran_id)}`,{headers:{Authorization:`Bearer ${session.access_token}`}});if(!res.ok)throw Error('Bukti NIM belum dapat diunduh.');const url=URL.createObjectURL(await res.blob());const a=document.createElement('a');a.href=url;a.download=item.nama_berkas??'Bukti Registrasi dan NIM.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){setGalat(e instanceof Error?e.message:'Bukti belum tersedia.')}}
 return <main className="v2-main"><h1>Bukti registrasi dan NIM</h1><section className="v2-panel"><p>NIM ditetapkan petugas setelah data dan pembayaran diperiksa.</p>{galat&&<p className="v2-error" role="alert">{galat}</p>}{data.length===0?<p>Belum ada NIM yang diterbitkan untuk akun ini.</p>:data.map(x=><div key={x.pendaftaran_id}><p>NIM: <b>{x.nim}</b></p>{x.id_drive?<button type="button" onClick={()=>void unduh(x)}>Unduh bukti registrasi (PDF)</button>:<p>Bukti PDF sedang disiapkan.</p>}</div>)}</section></main>;
}
