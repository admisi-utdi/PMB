'use client';

import {usePembaruanCalon} from '../usePembaruanCalon';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {label} from './RplWorkspace';
import kip from '../KipSummaryCards.module.css';
import styles from './RplAdminOverview.module.css';

type Baris={id:string;nomor:string;nama:string;kode_prodi:string;nama_prodi:string;institusi_asal:string|null;
 status:string;biodata_terisi:number;unggah:number;sesuai:number;perbaiki:number;menunggu:number;
 wajib_total:number;wajib_unggah:number;wajib_sesuai:number;versi_terakhir:number|null};
const kelompok = [
 {judul:'Seluruh pengajuan', tahap:[]},
 {judul:'Menunggu calon', tahap:['menunggu_berkas','revisi_berkas','menunggu_tanggapan']},
 {judul:'Perlu tindakan Admin', tahap:['verifikasi_berkas','hasil_admisi','peninjauan','disetujui']},
 {judul:'Pengelola / Kaprodi', tahap:['menunggu_pengelola','asesmen','hasil_kaprodi']},
];
const perHalaman=10;
export function RplAdminOverview({buka}:{buka:(id:string)=>void}){
 const db=useMemo(createPmbClient,[]);
 const [data,setData]=useState<Baris[]>([]),[muat,setMuat]=useState(true),[galat,setGalat]=useState('');
 const [cari,setCari]=useState(''),[status,setStatus]=useState(''),[prodi,setProdi]=useState(''),[halaman,setHalaman]=useState(0);
 const baca=useCallback(async(senyap=false)=>{if(!senyap)setMuat(true);setGalat('');
  const hasil=await db.rpc('rpl_rekap_admin');
  if(hasil.error)setGalat('Rekap pengajuan RPL belum dapat dimuat.');
  else setData(Array.isArray(hasil.data)?hasil.data as Baris[]:[]);
  setMuat(false);
 },[db]);
 const versiPmb=usePembaruanCalon();
 useEffect(()=>{void baca(versiPmb>0)},[baca,versiPmb]);
 const daftarProdi=Array.from(new Map(data.map(r=>[r.kode_prodi,r.nama_prodi])).entries());
 const [kartu,setKartu]=useState(0);
 const cocok=(r:Baris,i:number)=>!i||kelompok[i].tahap.includes(r.status);
 const hasil=data.filter(r=>cocok(r,kartu)).filter(r=>(!status||r.status===status)&&(!prodi||r.kode_prodi===prodi)&&
  `${r.nomor} ${r.nama} ${r.institusi_asal??''}`.toLocaleLowerCase('id').includes(cari.trim().toLocaleLowerCase('id')));
 const totalHalaman=Math.max(1,Math.ceil(hasil.length/perHalaman)),aktif=Math.min(halaman,totalHalaman-1);
 const rows=hasil.slice(aktif*perHalaman,(aktif+1)*perHalaman);
 const [pindah,setPindah]=useState(false),[pesanDrive,setPesanDrive]=useState('');
 const [adaBerkasLama,setAdaBerkasLama]=useState(false);
 useEffect(()=>{
  const ctrl=new AbortController();
  async function cek(){
   const {data:{session}}=await db.auth.getSession();
   if(!session)return;
   const r=await fetch('/api/admin/rpl-drive',{signal:ctrl.signal,cache:'no-store',headers:{Authorization:'Bearer '+session.access_token}});
   if(!r.ok)throw Error();
   const hasil=await r.json();
   if(!ctrl.signal.aborted)setAdaBerkasLama(hasil.ada===true);
  }
  void cek().catch(()=>{if(!ctrl.signal.aborted)setPesanDrive('Status penyimpanan berkas lama belum dapat diperiksa.')});
  return ()=>ctrl.abort();
 },[db]);
 async function pindahDrive(){
  setPindah(true);setPesanDrive('Memeriksa berkas lama…');
  try{
   const {data:{session}}=await db.auth.getSession();
   for(;;){
    const r=await fetch('/api/admin/rpl-drive',{method:'POST',headers:{Authorization:'Bearer '+session?.access_token}});
    if(!r.ok)throw Error();
    if((await r.json()).selesai)break;
   }
   setAdaBerkasLama(false);setPesanDrive('Semua berkas RPL tersimpan di Drive.');
  }catch{setPesanDrive('Pemindahan belum selesai. Silakan coba lagi.')}finally{setPindah(false)}
 }
 return <main className="v2-main"><h1>Kelola RPL</h1>
  <p>Pantau seluruh pengajuan yang sudah disahkan di PMB. Klik baris untuk membuka pemeriksaan calon.</p>
  <section className="v2-panel">
   <div className={`${kip.grid} ${styles.ringkas}`}>
    {kelompok.map(({judul},i)=>{
      const jumlah=data.filter(r=>cocok(r,i)).length;
      return <div key={judul} data-dipilih={kartu===i&&i!==0}>
        <strong>{jumlah}</strong><span>{judul}</span>
        <button type="button" aria-label={`${judul}: ${jumlah} pengajuan`} aria-pressed={kartu===i}
          onClick={()=>{setKartu(i);setStatus('');setCari('');setProdi('');setHalaman(0)}}/>
      </div>
    })}
   </div>
   <div className={styles.toolbar}>
    <label>Cari calon<input type="search" placeholder="Nama, nomor PMB, atau kampus asal" value={cari} onChange={e=>{setCari(e.target.value);setHalaman(0)}}/></label>
    <label>Tahap proses<select value={status} onChange={e=>{setKartu(0);setStatus(e.target.value);setHalaman(0)}}><option value="">Semua tahap</option>
      {Array.from(new Set(data.map(r=>r.status))).map(s=><option key={s} value={s}>{label[s]??s}</option>)}</select></label>
    <label>Program studi<select value={prodi} onChange={e=>{setProdi(e.target.value);setHalaman(0)}}><option value="">Semua prodi</option>
      {daftarProdi.map(([kode,nama])=><option key={kode} value={kode}>{nama}</option>)}</select></label>
    <button type="button" disabled={muat} onClick={()=>void baca()}>Muat ulang</button>
   </div>
   {galat&&<p role="alert" className="v2-error">{galat}</p>}
   {muat?<p role="status">Memuat rekap pengajuan…</p>:<>
    <div className="v2-scroll"><table className={styles.table} aria-label="Seluruh pengajuan RPL"><colgroup>
      {[4,8,17,12,8,11,17,15,8].map((w,i)=><col key={i} style={{width:`${w}%`}}/>)}</colgroup><thead><tr>
      {['No.','No. PMB','Nama calon','Program studi','Biodata','Berkas diunggah','Pemeriksaan berkas','Tahap proses','Hasil'].map(h=><th scope="col" key={h}>{h}</th>)}
    </tr></thead><tbody>{rows.map((r,i)=><tr key={r.id} onClick={()=>buka(r.id)}>
      <td>{aktif*perHalaman+i+1}</td><td>{r.nomor}</td><th scope="row"><button type="button" className={styles.nama}
        onClick={e=>{e.stopPropagation();buka(r.id)}}>{r.nama}</button><small>{r.institusi_asal??'Kampus asal belum diisi'}</small></th>
      <td>{r.nama_prodi}</td><td><span className={styles.badge} data-tone={r.biodata_terisi===5?'siap':''}>{r.biodata_terisi}/5 terisi</span></td>
      <td>{r.unggah} berkas<small>{r.wajib_unggah}/{r.wajib_total} wajib diunggah</small></td>
      <td><span className={styles.badge} data-tone={r.perbaiki?'revisi':r.wajib_total>0&&r.wajib_sesuai===r.wajib_total?'siap':''}>
        {r.sesuai} sesuai · {r.menunggu} menunggu · {r.perbaiki} revisi</span><small>{r.wajib_sesuai}/{r.wajib_total} wajib sesuai</small></td>
      <td>{label[r.status]??r.status}</td><td>{r.versi_terakhir?`Versi ${r.versi_terakhir}`:'Belum terbit'}</td>
    </tr>)}</tbody></table></div>
    {!rows.length&&<p>Belum ada pengajuan sesuai pencarian.</p>}
    <div className={styles.halaman}><span>{hasil.length} pengajuan · Halaman {aktif+1} dari {totalHalaman}</span>
      <button type="button" disabled={aktif===0} onClick={()=>setHalaman(aktif-1)}>Sebelumnya</button>
      <button type="button" disabled={aktif===totalHalaman-1} onClick={()=>setHalaman(aktif+1)}>Berikutnya</button></div>
   </>}
   <p className={styles.legenda}>Biodata: riwayat pendidikan, status perkawinan, kebangsaan, pendidikan terakhir, dan kampus asal.
    Jumlah berkas memakai versi terbaru. Syarat wajib mengikuti riwayat pendidikan dan aturan RPL; kelengkapan dapat berubah setelah calon mengisi biodata.</p>
  </section>
 {adaBerkasLama&&<details><summary>Penyimpanan berkas RPL</summary><button type="button" disabled={pindah} onClick={()=>void pindahDrive()}>Pindahkan berkas lama ke Drive</button></details>}{pesanDrive&&<p role="status">{pesanDrive}</p>}
 </main>;
}
