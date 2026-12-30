'use client';

import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {FileSearch} from 'lucide-react';
import {MenuAksi} from './MenuAksi';
import {createPmbClient} from '@/lib/supabase';
import {BerkasTahap3Admin} from './BerkasTahap3';
import styles from './BerkasTahap3.module.css';

type Calon={id:string;nomor:string;nama:string;prodi:string;menunggu:number;perbaiki:number;sesuai:number};
const perHalaman=20;

export function AntreanBerkasTahap3(){
 const db=useMemo(()=>createPmbClient(),[]);
 const [calon,setCalon]=useState<Calon[]>([]);
 const [dipilih,setDipilih]=useState<{id:string;nama?:string}|null>(null);
 const [cari,setCari]=useState(''),[kunciCari,setKunciCari]=useState('');
 const [semua,setSemua]=useState(false),[halaman,setHalaman]=useState(0),[versi,setVersi]=useState(0);
 const [muat,setMuat]=useState(true),[galat,setGalat]=useState('');

 useEffect(()=>{
  const id=new URLSearchParams(window.location.search).get('pendaftaran_id');
  if(id&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))setDipilih({id});
 },[]);
 useEffect(()=>{
  let hidup=true;
  setMuat(true);setGalat('');
  void Promise.resolve(db.rpc('antrean_berkas_tahap3_pmb',{p_cari:kunciCari,p_offset:halaman*perHalaman,p_semua:semua}))
   .then(({data,error})=>{
    if(!hidup)return;
    if(error)throw Error(error.message);
    if(!data?.length&&halaman>0){setHalaman(halaman-1);return}
    setCalon(data??[]);
   })
   .catch(e=>{if(hidup){setCalon([]);setGalat(e.message)}})
   .finally(()=>{if(hidup)setMuat(false)});
  return()=>{hidup=false};
 },[db,kunciCari,halaman,semua,versi]);

 function pilih(c:{id:string;nama?:string}|null){
  const url=new URL(window.location.href);
  if(c)url.searchParams.set('pendaftaran_id',c.id);
  else url.searchParams.delete('pendaftaran_id');
  window.history.replaceState(null,'',url.pathname+url.search);
  setDipilih(c);
 }

 return <main className="v2-main">
  <h1>Pemeriksaan berkas Tahap 3</h1>
  <section className="v2-panel" aria-label="Antrean pemeriksaan">
   <form className="v2-toolbar" onSubmit={e=>{e.preventDefault();setHalaman(0);setKunciCari(cari.trim());setVersi(v=>v+1)}}>
    <label>Cari calon<input value={cari} maxLength={100} onChange={e=>setCari(e.target.value)} placeholder="Nama, nomor daftar, atau kode prodi"/></label>
    <label>Tampilkan<select value={semua?'semua':'menunggu'} onChange={e=>{setSemua(e.target.value==='semua');setHalaman(0)}}>
     <option value="menunggu">Menunggu pemeriksaan</option><option value="semua">Semua pengiriman</option>
    </select></label>
    <button type="submit" disabled={muat}>Cari</button>
    <button type="button" disabled={muat} onClick={()=>setVersi(v=>v+1)}>Muat ulang</button>
   </form>
   {galat&&<p className="v2-error" role="alert">{galat}</p>}
   {muat?<p role="status">Memuat antrean…</p>:!calon.length?<p>Belum ada pengiriman untuk filter ini.</p>:
    <div className="v2-scroll"><table className={`portal-responsive-table ${styles.antrean}`}><thead><tr>
     <th scope="col" className={styles.nomorDaftar}>No. daftar</th><th scope="col" className={styles.namaCalon}>Nama</th><th scope="col">Program studi</th>
     <th scope="col">Menunggu</th><th scope="col">Perlu perbaikan</th><th scope="col">Sesuai</th><th scope="col" className="portal-aksi-ringkas">Aksi</th>
    </tr></thead><tbody>{calon.slice(0,perHalaman).map(c=><tr key={c.id}>
     <th scope="row" data-label="No. daftar" className={styles.nomorDaftar}>{c.nomor}</th><td data-label="Nama" className={styles.namaCalon}>{c.nama}</td><td data-label="Program studi">{c.prodi}</td>
     <td data-label="Menunggu">{c.menunggu}</td><td data-label="Perlu perbaikan">{c.perbaiki}</td><td data-label="Sesuai">{c.sesuai}</td>
     <td className="portal-table-action"><MenuAksi label={'Aksi '+c.nama}
       items={[{label:'Periksa berkas',title:'Periksa berkas '+c.nama,icon:FileSearch,onSelect:()=>pilih(c)}]}/></td>
    </tr>)}</tbody></table></div>}
   {(halaman>0||calon.length>perHalaman)&&<div className="v2-toolbar">
    <span>Halaman {halaman+1}</span>
    <button type="button" disabled={muat||!halaman} onClick={()=>setHalaman(halaman-1)}>Sebelumnya</button>
    <button type="button" disabled={muat||calon.length<=perHalaman} onClick={()=>setHalaman(halaman+1)}>Berikutnya</button>
   </div>}
  </section>
  {dipilih&&<section className="v2-panel" aria-label="Detail pemeriksaan">
   <h2>{dipilih.nama??calon.find(row=>row.id===dipilih.id)?.nama??'Berkas calon'}</h2>
   <div className="v2-toolbar"><Link href={`/admin/pendaftaran?detail=${dipilih.id}`}>Buka detail pendaftaran</Link>
    <button type="button" onClick={()=>pilih(null)}>Tutup pemeriksaan</button>
   </div>
   <BerkasTahap3Admin key={dipilih.id} db={db} id={dipilih.id} onChange={()=>setVersi(v=>v+1)}/>
  </section>}
 </main>;
}
