'use client';

import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {formatTanggalWaktuId} from '@/lib/format-tanggal-id';
import {ConfirmDialog} from './ConfirmDialog';
import {useOrbitBusy} from './OrbitDot';
import {useToast} from './Toast';
import styles from './PengaturanWhatsApp.module.css';

type Pengaturan={aktif:boolean;revisi:string;diubah_pada:string};
const kolom='aktif,revisi,diubah_pada';

export function PengaturanWhatsApp(){
 const toast=useToast();
 const db=useMemo(()=>createPmbClient(),[]);
 const [data,setData]=useState<Pengaturan|null>(null);
 const [galat,setGalat]=useState('');
 const [konfirmasi,setKonfirmasi]=useState(false);
 const [sibuk,setSibuk]=useOrbitBusy('Menyimpan pengaturan WhatsApp…');
 const giliran=useRef(0);

 const baca=useCallback(async()=>{
  const id=++giliran.current;
  const {data,error}=await db.from('pengaturan_whatsapp_pmb').select(kolom).eq('id',1).maybeSingle();
  if(id!==giliran.current)return;
  setData(error?null:data);
  setGalat(error||!data?'Status WhatsApp belum dapat dimuat.':'');
 },[db]);
 useEffect(()=>{void baca()},[baca]);
 useEffect(()=>{
  if(konfirmasi||sibuk)return;
  const muat=()=>void baca();
  window.addEventListener('focus',muat);
  window.addEventListener('pmb:muat-halaman',muat);
  return ()=>{
   giliran.current++;
   window.removeEventListener('focus',muat);
   window.removeEventListener('pmb:muat-halaman',muat);
  };
 },[baca,konfirmasi,sibuk]);

 async function simpan(aktif:boolean){
  if(!data||sibuk)return;
  setSibuk(true);
  setGalat('');
  try{
   const hasil=await db.from('pengaturan_whatsapp_pmb').update({aktif})
    .eq('id',1).eq('revisi',data.revisi).select(kolom).maybeSingle();
   if(hasil.error||!hasil.data){
    setData(null);
    setGalat(hasil.error?'Perubahan belum dapat dikonfirmasi.':'Pengaturan telah berubah. Periksa status terbaru.');
    toast('galat','Periksa kembali status WhatsApp otomatis.');
   }else{
    setData(hasil.data);
    toast('sukses',hasil.data.aktif?'WhatsApp otomatis diaktifkan.':'WhatsApp otomatis dinonaktifkan.');
   }
  }catch{
   setData(null);setGalat('Perubahan belum dapat dikonfirmasi.');
   toast('galat','Periksa kembali status WhatsApp otomatis.');
  }finally{setKonfirmasi(false);setSibuk(false)}
 }

 return <section className={`v2-panel ${styles.panel}`} aria-labelledby="judul-pengiriman-wa">
  <div className={styles.baris}>
   <h2 id="judul-pengiriman-wa">WhatsApp otomatis</h2>
   {data&&<button type="button" className={styles.sakelar} role="switch" aria-checked={data.aktif}
    aria-label="Pengiriman WhatsApp otomatis" aria-describedby="info-pengiriman-wa" disabled={sibuk}
    onClick={()=>data.aktif?void simpan(false):setKonfirmasi(true)}>
    <span aria-hidden="true"/>{data.aktif?'ON':'OFF'}
   </button>}
  </div>
  {galat?<div role="alert" className="v2-error">{galat} <button type="button" onClick={()=>void baca()}>Muat ulang</button></div>
   :data?<div role="status">
    <p id="info-pengiriman-wa">{data.aktif
     ?'WhatsApp aktif untuk kode verifikasi akun dan pemberitahuan NIM. Pengiriman dapat dikenai biaya oleh Meta.'
     :'WhatsApp nonaktif. Kode verifikasi dikirim lewat email. NIM dan bukti PDF tetap diterbitkan.'}</p>
    <small>Terakhir diperbarui {formatTanggalWaktuId(data.diubah_pada)} WIB</small>
   </div>:<p role="status">Memuat status WhatsApp…</p>}
  <p className={styles.catatan}>Berlaku untuk semua jalur dan tahun akademik. Chat Admisi dan email tetap tersedia. Pesan lama tidak dikirim otomatis saat WhatsApp diaktifkan kembali.</p>
  <ConfirmDialog open={konfirmasi} title="Aktifkan WhatsApp otomatis?"
   description="Kode verifikasi akun dan pemberitahuan NIM baru akan dikirim melalui WhatsApp. Meta dapat mengenakan biaya untuk setiap pesan."
   confirmLabel="Aktifkan WhatsApp" busy={sibuk} onConfirm={()=>void simpan(true)} onCancel={()=>setKonfirmasi(false)}/>
 </section>;
}
