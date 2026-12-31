'use client';

import {useState} from 'react';
import Link from 'next/link';
import type {createPmbClient} from '@/lib/supabase';
import {useOrbitBusy} from './OrbitDot';
import {useToast} from './Toast';
import {xlsxLampiranKip,type LampiranVervalKip} from '@/lib/xlsx-lampiran-kip';
import styles from './BeritaAcaraVervalKip.module.css';

type Klien=ReturnType<typeof createPmbClient>;
type Jenis='reguler'|'aspirasi';

export function LampiranBeritaAcaraKip({db,tahun,jenis}:{db:Klien;tahun:number;jenis:Jenis}){
 const toast=useToast();
 const [sibuk,setSibuk]=useOrbitBusy('Menyiapkan lampiran Berita Acara Verval…');
 const [galat,setGalat]=useState(''),[pesan,setPesan]=useState('');

 async function unduh(){
  if(sibuk)return;
  setSibuk(true);setGalat('');setPesan('');
  try{
   const {data,error}=await db.rpc('lampiran_ba_verval_kip_pmb',{p_tahun:tahun,p_jenis:jenis});
   if(error)throw Error(error.message);
   const peserta=(data??[]) as LampiranVervalKip[];
   const tanpaAkreditasi=Array.from(new Set(peserta.filter(c=>c.status==='Ya'&&!c.akreditasi).map(c=>c.prodi||'Prodi belum diketahui')));
   if(tanpaAkreditasi.length)throw Error('Atur akreditasi untuk '+tanpaAkreditasi.join(', ')+' di Pengaturan PMB → Data Prodi KIP sebelum mengunduh lampiran.');
   const isi=xlsxLampiranKip(peserta,tahun,jenis);
   const url=URL.createObjectURL(new Blob([new Uint8Array(isi)],
    {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
   const a=document.createElement('a');
   a.href=url;a.download=`Lampiran_BA_Verval_KIP_${jenis==='reguler'?'Reguler':'Aspirasi'}_${tahun}-${tahun+1}.xlsx`;
   document.body.append(a);a.click();a.remove();
   window.setTimeout(()=>URL.revokeObjectURL(url),60_000);
   setPesan(peserta.length+' baris lampiran KIP '+jenis+' diunduh.');
   toast('sukses','Lampiran Excel berhasil diunduh.');
  }catch(error){setGalat(error instanceof Error?error.message:'Lampiran belum dapat diunduh.');}
  finally{setSibuk(false)}
 }
 return <section className={styles.bagian} aria-labelledby="judul-lampiran-ba">
  <div className={styles.kepala}>
   <div><h3 id="judul-lampiran-ba">Lampiran peserta</h3>
    <p>Diambil dari semua peserta impor Web KIP berjenis {jenis}, termasuk yang belum mendaftar PMB UTDI. Status “Ya” hanya untuk yang sudah ditetapkan.</p></div>
   <button type="button" className="v2-primary" disabled={sibuk} onClick={()=>void unduh()}>Unduh lampiran Excel</button>
  </div>
  <p className="v2-note">Kode prodi, nama prodi, akreditasi, dan usulan UKT/SPP diatur pada <Link href="/admin?tab=prodi_kip">Pengaturan PMB → Data Prodi KIP</Link>.</p>
  {pesan&&<p className="v2-success" role="status">{pesan}</p>}
  {galat&&<p className="v2-error" role="alert">{galat}</p>}
 </section>;
}
