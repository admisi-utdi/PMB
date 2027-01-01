'use client';
import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import styles from './KipSummaryCards.module.css';
type Rekap={total:number;seleksi:number;dicalonkan:number;ditetapkan:number;tidak_lolos:number;mundur:number};
const kartu:[keyof Rekap,string][]=[['total','Pendaftar KIP PMB'],['seleksi','Menunggu seleksi'],['dicalonkan','Dicalonkan'],
 ['ditetapkan','Ditetapkan'],['tidak_lolos','Tidak lolos'],['mundur','Mundur']];
export function KipSummaryCards({tahun,versi}:{tahun:string;versi:number}){
 const db=useMemo(createPmbClient,[]);
 const [rekap,setRekap]=useState<Rekap|null>(null),[galat,setGalat]=useState('');
 useEffect(()=>{let hidup=true;const baca=()=>{void db.rpc('kip_kartu_rekap',{p_tahun:Number(tahun)}).then(({data,error})=>{
   if(!hidup)return;if(error)setGalat('Rekap KIP belum dapat diperbarui.');else{setRekap(data as Rekap);setGalat('')}
  });};baca();const timer=window.setInterval(baca,30000);window.addEventListener('focus',baca);
  return()=>{hidup=false;window.clearInterval(timer);window.removeEventListener('focus',baca)};
 },[db,tahun,versi]);
 return <section className={styles.root} aria-label={`Rekap KIP tahun ${tahun}`}>
  <div className={styles.grid}>{kartu.map(([key,label])=><div key={key}><strong>{rekap?rekap[key]:'—'}</strong><span>{label}</span></div>)}</div>
  <p>{galat||`Seluruh pendaftar KIP PMB TA ${tahun}/${Number(tahun)+1}; setiap calon dihitung sekali sesuai status terakhir. Data Kementerian yang belum memiliki pendaftaran PMB tidak dihitung.`}</p>
 </section>;
}

