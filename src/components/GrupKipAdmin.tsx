'use client';

import {useEffect,useState} from 'react';
import type {createPmbClient} from '@/lib/supabase';
import {tautanGrupKip} from '@/lib/panduan-kip';
import {useOrbitBusy} from './OrbitDot';
import {useToast} from './Toast';
import styles from './PanduanKip.module.css';

export function GrupKipAdmin({db,tahun}:{db:ReturnType<typeof createPmbClient>;tahun:string}){
 const toast=useToast();
 const [awal,setAwal]=useState<string|null>(null),[isi,setIsi]=useState('');
 const [galat,setGalat]=useState(''),[muat,setMuat]=useState(0);
 const [sibuk,setSibuk]=useOrbitBusy('Menyimpan tautan grup KIP…');
 useEffect(()=>{
  let aktif=true;
  void db.from('grup_kip_pmb').select('tautan').eq('tahun',Number(tahun)).maybeSingle().then(({data,error})=>{
   if(!aktif)return;
   if(error){setGalat('Tautan belum dapat dimuat.');return}
   setAwal(data?.tautan??'');setIsi(data?.tautan??'');setGalat('');
  });
  return()=>{aktif=false};
 },[db,tahun,muat]);
 async function simpan(){
  if(sibuk||awal===null)return;
  setGalat('');
  const tautan=isi.trim();
  if(tautan&&!tautanGrupKip(tautan)){
   setGalat('Gunakan tautan undangan grup yang diawali https://chat.whatsapp.com/');return;
  }
  setSibuk(true);
  try{
   const {error}=await db.from('grup_kip_pmb').upsert({tahun:Number(tahun),tautan},{onConflict:'tahun'}).select('tautan').single();
   if(error)throw error;
   setAwal(tautan);setIsi(tautan);
   toast('sukses',tautan?'Tautan grup KIP tersimpan.':'Tautan grup KIP dinonaktifkan.');
  }catch{
   setGalat('Tautan belum tersimpan. Periksa akses Admin dan coba lagi.');
   toast('galat','Pengaturan grup KIP belum tersimpan.');
  }
  finally{setSibuk(false)}
 }
 return <details className="v2-prodi">
  <summary>Grup WhatsApp KIP · {awal===null?'Pengaturan':awal?'Aktif':'Belum diatur'}</summary>
  <p>Tautan tampil di Beranda pendaftar KIP dan email pendaftaran baru untuk tahun akademik ini. Kosongkan untuk menonaktifkan.</p>
  <form className={styles.form} onSubmit={e=>{e.preventDefault();void simpan()}}>
   <label>Tautan undangan grup KIP<input type="url" autoComplete="off" placeholder="https://chat.whatsapp.com/…" disabled={sibuk||awal===null} value={isi}
    onChange={e=>{setIsi(e.target.value);setGalat('')}}/></label>
   <button type="submit" className="v2-primary" disabled={sibuk||awal===null||isi.trim()===awal}>Simpan tautan</button>
  </form>
  {galat&&<p className="v2-error" role="alert">{galat} {awal===null&&<button type="button" onClick={()=>setMuat(n=>n+1)}>Coba lagi</button>}</p>}
 </details>;
}
