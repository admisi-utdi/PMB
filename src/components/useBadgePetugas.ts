'use client';
import {useCallback,useEffect,useRef,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
type Jenis='pendaftar'|'pembayaran';
function jenisMenu(url:string):Jenis|null{return /\/(tagihan)$/.test(url)?'pembayaran':url==='/admin/proses'||url==='/operator'||url.endsWith('/pendaftaran')?'pendaftar':null}
export function useBadgePetugas(db:ReturnType<typeof createPmbClient>,aktif:boolean,path:string){
 const [jumlah,setJumlah]=useState({pendaftar:0,pembayaran:0,nim:0}),urutan=useRef(0);
 const baca=useCallback(async(url?:string)=>{
  if(!aktif)return;
  const giliran=++urutan.current;
  const {data,error}=await db.rpc('badge_menu_petugas_pmb',{p_baca:url?jenisMenu(url):null});
  if(!error&&giliran===urutan.current)setJumlah({pendaftar:Number(data?.pendaftar??0),pembayaran:Number(data?.pembayaran??0),nim:Number(data?.nim??0)});
 },[db,aktif]);
 useEffect(()=>{
  if(!aktif){setJumlah({pendaftar:0,pembayaran:0,nim:0});return}
  void baca(path);
  const perbarui=()=>{if(document.visibilityState==='visible')void baca()};
  const interval=window.setInterval(perbarui,30000);
  window.addEventListener('focus',perbarui);document.addEventListener('visibilitychange',perbarui);window.addEventListener('pmb:aktivitas-petugas',perbarui);
  return()=>{urutan.current++;clearInterval(interval);window.removeEventListener('focus',perbarui);document.removeEventListener('visibilitychange',perbarui);window.removeEventListener('pmb:aktivitas-petugas',perbarui)};
 },[aktif,path,baca]);
 return {jumlah,baca};
}
