'use client';

import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {kemungkinanMatriks,labelMatriks,type BarisMatriks,type ProdiMatriks} from '@/lib/matriks-pilihan';
import styles from './PaketBelumTarif.module.css';

type Gelombang={id:string;nama:string;kombinasi_diminta:string[];kombinasi_tutup:string[]};
type BelumTarif={gelombang:Gelombang;prodi:ProdiMatriks;baris:BarisMatriks;dipilih:boolean};

export default function PaketBelumTarif({id,prodi}:{id:string;prodi:ProdiMatriks[]}){
 const db=useMemo(()=>createPmbClient(),[]);
 const [data,setData]=useState<BelumTarif[]>([]);
 const [waves,setWaves]=useState<Gelombang[]>([]);
 const [wave,setWave]=useState(''),[kode,setKode]=useState(''),[cakupan,setCakupan]=useState('dipilih');
 const [loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{
  let live=true;
  setLoading(true);setError('');
  async function baca(){
   const g=await db.from('gelombang_pmb').select('id,nama,kombinasi_diminta,kombinasi_tutup').eq('konfigurasi_id',id).order('mulai');
   if(g.error)throw Error(g.error.message);
   const gelombang:Gelombang[]=g.data??[];
   const hasil=await Promise.all(gelombang.map(async w=>{
    const m=await db.rpc('matriks_pilihan_pmb',{p_gelombang:w.id});
    if(m.error)throw Error(m.error.message);
    const tarif:BarisMatriks[]=m.data??[];
    const tersedia=new Set(tarif.map(r=>r.kunci));
    return prodi.flatMap(p=>kemungkinanMatriks(p,tarif.filter(r=>r.kode===p.kode))
     .filter(r=>!tersedia.has(r.kunci)).map(baris=>({
      gelombang:w,prodi:p,baris,dipilih:(w.kombinasi_diminta??[]).includes(baris.kunci)&&!(w.kombinasi_tutup??[]).includes(baris.kunci)
     })));
   }));
   if(live){setWaves(gelombang);setData(hasil.flat())}
  }
  void baca().catch(e=>{if(live)setError(e.message)}).finally(()=>{if(live)setLoading(false)});
  return()=>{live=false};
 },[id,db,prodi]);
 const hasil=data.filter(r=>(!wave||r.gelombang.id===wave)&&(!kode||r.prodi.kode===kode)&&(cakupan==='semua'||r.dipilih));
 return <section className={styles.section} aria-label="Kombinasi belum ada tarif">
  <h3>Kombinasi belum ada tarif</h3>
  <p>Daftar mengikuti Matriks yang sudah disimpan pada periode ini. Tarif dasar atau paket aktif harus cocok dengan seluruh pilihan dan gelombangnya.</p>
  <div className={styles.filters}>
   <label>Gelombang<select value={wave} onChange={e=>setWave(e.target.value)}><option value="">Semua gelombang</option>{waves.map(w=><option key={w.id} value={w.id}>{w.nama}</option>)}</select></label>
   <label>Program studi<select value={kode} onChange={e=>setKode(e.target.value)}><option value="">Semua prodi</option>{prodi.map(p=><option key={p.kode} value={p.kode}>{p.jenjang} {p.nama}</option>)}</select></label>
   <label>Pilihan Matriks<select value={cakupan} onChange={e=>setCakupan(e.target.value)}><option value="dipilih">Sudah dicentang</option><option value="semua">Semua kombinasi</option></select></label>
  </div>
  {loading?<p role="status">Memeriksa ketersediaan tarif…</p>:error?<p className="v2-error" role="alert">{error}</p>:<>
   <p role="status">{hasil.length} kombinasi belum memiliki tarif aktif.</p>
   <div className={styles.list}>{hasil.map(({baris:r,prodi:p,gelombang:g,dipilih})=><article key={g.id+r.kunci} className={styles.row}>
    <div><strong>{p.jenjang} {p.nama}</strong><small>{g.nama}</small></div>
    <dl>{([['Jalur masuk',labelMatriks[r.jalur]+(r.asal==='-'?'':' · '+labelMatriks[r.asal])],['Kelas',labelMatriks[r.kelas]],['Pembiayaan',labelMatriks[r.dana]],['Skema bayar',labelMatriks[r.bayar]]] as const).map(([judul,nilai])=><div key={judul}><dt>{judul}</dt><dd>{nilai}</dd></div>)}</dl>
    <small>{dipilih?'Dicentang di Matriks':'Belum dicentang'} · Menunggu tarif aktif</small>
   </article>)}</div>
   {!hasil.length&&<p>{cakupan==='dipilih'?'Tidak ada kombinasi yang sudah dicentang dan masih menunggu tarif pada filter ini.':'Tidak ada kombinasi yang menunggu tarif pada filter ini.'}</p>}
  </>}
 </section>;
}
