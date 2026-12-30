'use client';

import {createContext,useContext,useEffect,useState} from 'react';
import type {createPmbClient} from '@/lib/supabase';
import type {SeleksiKipCalon as Seleksi} from '@/lib/progres-kip';
import {formatTanggalWaktuId} from '@/lib/format-tanggal-id';
import {kabarkanPerkembanganCalon} from '@/lib/perkembangan-calon';
import styles from './JadwalKipCalon.module.css';

type StatusSeleksi={seleksi:Seleksi|null;galat:boolean;memuat:boolean};
export const SeleksiBersama=createContext<StatusSeleksi|null>(null);

// Progres, notifikasi dan isi halaman memakai satu pemeriksaan jadwal per akun.
export function useStatusSeleksiKip(db:ReturnType<typeof createPmbClient>,aktif=true){
  const bersama=useContext(SeleksiBersama);
  const [seleksi,setSeleksi]=useState<Seleksi|null>();
  const [galat,setGalat]=useState(false);
  const bacaSendiri=aktif&&!bersama;
  useEffect(()=>{
    if(!bacaSendiri){setSeleksi(undefined);setGalat(false);return}
    let hidup=true,sibuk=false,selesai=false;
    let terakhir:string|undefined;
    async function baca(){
      if(sibuk||document.hidden||selesai)return;
      sibuk=true;
      try{
        const {data,error}=await db.rpc('status_seleksi_kip_calon_pmb');
        if(!hidup)return;
        if(error)throw error;
        setGalat(false);
        // Pencalonan masih bisa berakhir karena mundur atau keputusan tidak lolos.
        selesai=!data||data.ditetapkan||data.mundur;
        const kunci=JSON.stringify(data);
        if(kunci!==terakhir){
          setSeleksi(data);
          if(terakhir!==undefined)kabarkanPerkembanganCalon();
          terakhir=kunci;
        }
      }catch{if(hidup)setGalat(true)}
      finally{sibuk=false}
    }
    void baca();
    const timer=window.setInterval(baca,10000);
    window.addEventListener('focus',baca);
    document.addEventListener('visibilitychange',baca);
    return()=>{
      hidup=false;
      window.clearInterval(timer);
      window.removeEventListener('focus',baca);
      document.removeEventListener('visibilitychange',baca);
    };
  },[db,bacaSendiri]);
  if(aktif&&bersama)return bersama;
  return {seleksi:aktif?seleksi??null:null,galat:aktif&&galat,memuat:aktif&&seleksi===undefined&&!galat};
}

export function agendaKip(s:Seleksi|null){
  if(!s||s.dicalonkan||s.ditetapkan||s.mundur)return [];
  const daftar:{nama:string;waktu:string;ulang:boolean}[]=[];
  if(s.jadwal_tpa&&s.nilai_tpa==null)
    daftar.push({nama:'TPA',waktu:s.jadwal_tpa,ulang:!!s.tpa_ulang});
  if(s.jadwal_wawancara&&(!s.hasil_wawancara||s.hasil_wawancara==='belum'))
    daftar.push({nama:'Wawancara',waktu:s.jadwal_wawancara,ulang:!!s.wawancara_ulang});
  return daftar.sort((a,b)=>Date.parse(a.waktu)-Date.parse(b.waktu));
}

export function JadwalKipCalon({seleksi,galat}:{seleksi:Seleksi|null;galat:boolean}){
  const agenda=agendaKip(seleksi);
  if(galat)return <p className="v2-error" role="status">Jadwal seleksi belum dapat diperbarui. Sistem akan mencoba lagi.</p>;
  if(!agenda.length)return null;
  return <section className={styles.jadwal} aria-label="Jadwal seleksi KIP" aria-live="polite">
    {agenda.map(a=><div key={a.nama}>
      <span>{a.nama}{a.ulang&&<strong>Jadwal ulang</strong>}</span>
      <time dateTime={a.waktu}>{formatTanggalWaktuId(a.waktu)} WIB</time>
    </div>)}
  </section>;
}
