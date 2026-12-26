'use client';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {createPmbClient} from '@/lib/supabase';

type Dokumen={pendaftaran_id:string;nim:string;id_drive:string|null;nama_berkas:string|null};
type Baris={id:string;nomor:string;status:string;mundur_pada:string|null;terbit:boolean;aktif:boolean;dokumen?:Dokumen};
export function BuktiNim(){
 const db=useMemo(()=>createPmbClient(),[]);
 const [data,setData]=useState<Baris[]>([]),[muat,setMuat]=useState(true),[galat,setGalat]=useState('');
 useEffect(()=>{let hidup=true;void (async()=>{
  const {data:pendaftaran,error}=await db.from('pendaftaran').select('id,nomor,status,mundur_pada').order('dikirim_pada',{ascending:false});
  if(error)throw error;
  const rows=await Promise.all((pendaftaran??[]).map(async p=>{
   const [{data:status,error:galatStatus},{data:dokumen,error:galatDokumen}]=await Promise.all([
    db.rpc('status_nim_pmb',{p_pendaftaran:p.id}),
    db.from('penerbitan_nim_pmb').select('pendaftaran_id,nim,id_drive,nama_berkas').eq('pendaftaran_id',p.id).eq('status_nim','berlaku').maybeSingle()
   ]);
   if(galatStatus||galatDokumen)throw galatStatus??galatDokumen;
   return {...p,terbit:!!status?.[0]?.ada_pdf,aktif:!!status?.[0]?.aktif,dokumen:dokumen as Dokumen|undefined};
  }));
  if(hidup)setData(rows);
 })().catch(e=>{if(hidup)setGalat(e instanceof Error?e.message:'Status NIM belum dapat dibaca.')}).finally(()=>{if(hidup)setMuat(false)});return()=>{hidup=false}},[db]);
 async function unduh(item:Dokumen){setGalat('');try{const {data:{session}}=await db.auth.getSession();if(!session)throw Error('Silakan masuk kembali.');const res=await fetch(`/api/nim?pendaftaran_id=${encodeURIComponent(item.pendaftaran_id)}`,{headers:{Authorization:`Bearer ${session.access_token}`}});if(!res.ok)throw Error('Bukti NIM belum dapat diunduh.');const url=URL.createObjectURL(await res.blob());const a=document.createElement('a');a.href=url;a.download=item.nama_berkas??'Bukti Registrasi dan NIM.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){setGalat(e instanceof Error?e.message:'Bukti belum tersedia.')}}
 return <main className="v2-main"><h1>Bukti registrasi dan NIM</h1><section className="v2-panel"><p>NIM diterbitkan petugas setelah pembayaran awal sah. Lengkapi data registrasi dan aktivasi NIM sebelum nomor serta PDF dapat dibuka.</p>{galat&&<p className="v2-error" role="alert">{galat}</p>}{muat?<p>Memuat status…</p>:!data.length?<p>Belum ada pendaftaran. <Link href="/calon/pendaftaran">Mulai pendaftaran</Link>.</p>:data.map(x=><div key={x.id}><h2>{x.nomor}</h2>{x.mundur_pada?<p>Pendaftaran telah ditutup. NIM dan bukti registrasi sebelumnya tidak berlaku.</p>:!x.terbit?<p>{x.status==='diterima'?'Pembayaran atau penerbitan NIM masih diproses.':'NIM tersedia setelah diterima dan pembayaran dikonfirmasi.'}</p>:!x.aktif?<p>NIM sudah diterbitkan. <Link href="/calon/registrasi">Lengkapi data dan aktivasi NIM</Link> untuk membukanya.</p>:<><p>NIM: <b>{x.dokumen?.nim}</b></p>{x.dokumen?.id_drive?<button type="button" onClick={()=>void unduh(x.dokumen!)}>Unduh bukti registrasi (PDF)</button>:<p>Bukti PDF sedang disiapkan.</p>}</>}</div>)}</section></main>;
}
