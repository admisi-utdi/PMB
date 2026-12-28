'use client';
import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import styles from './MatriksPendaftaran.module.css';

export type BarisMatriks={kode:string;jalur:string;kelas:string;dana:string;asal:string;bayar:string;paket_id:string|null;kunci:string;buka:boolean};
type Gelombang={id:string;nama:string};
type Prodi={kode:string;nama:string;jenjang:string};
const label:Record<string,string>={non_rpl:'Non-RPL',rpl:'RPL',reguler:'Pagi',karyawan:'Malam (Karyawan)',mandiri:'Mandiri',kip:'KIP Kuliah',kerjasama:'Beasiswa Subsidi',internal:'UTDI',eksternal:'Non-UTDI',bulanan:'Bulanan',semesteran:'Semesteran',lunas:'Sekaligus',hasil:'Sesuai hasil KIP',tahunan:'Tahunan','-':'—'};
const metode:Record<string,string>={rapor:'Rapor',utbk:'UTBK',tka:'TKA',prestasi:'Prestasi'};

function kemungkinan(prodi:Prodi,tersedia:BarisMatriks[]){
 const map=new Map<string,BarisMatriks>();
 for(const jalur of ['non_rpl','rpl'])
  for(const kelas of prodi.jenjang==='S2'?['-']:['reguler','karyawan'])
   for(const dana of prodi.jenjang==='S2'?['mandiri']:['mandiri','kip','kerjasama'])
    for(const asal of jalur==='rpl'?['internal','eksternal']:['-'])
     for(const bayar of dana==='kip'?['hasil']:['bulanan','semesteran','lunas']){
      const kode=prodi.kode,kunci=[kode,jalur,kelas,dana,asal,bayar].join('|');
      map.set(kunci,{kode,jalur,kelas,dana,asal,bayar,paket_id:null,kunci,buka:false});
     }
 for(const row of tersedia)map.set(row.kunci,row);
 return [...map.values()];
}

export default function MatriksPendaftaran({id,prodi}:{id:string;prodi:Prodi[]}){
 const db=useMemo(()=>createPmbClient(),[]);
 const [waves,setWaves]=useState<Gelombang[]>([]),[wave,setWave]=useState(''),[kode,setKode]=useState('');
 const [rows,setRows]=useState<BarisMatriks[]>([]),[blocked,setBlocked]=useState<string[]>([]);
 const [requested,setRequested]=useState<string[]>([]);
 const [all,setAll]=useState(false),[loaded,setLoaded]=useState(''),[saving,setSaving]=useState(false);
 const [error,setError]=useState(''),[status,setStatus]=useState('');
 useEffect(()=>{
  let live=true;
  Promise.all([db.from('gelombang_pmb').select('id,nama').eq('konfigurasi_id',id).order('mulai'),db.rpc('gelombang_aktif_pmb',{p_konfigurasi:id})]).then(([g,active])=>{
   if(!live)return;
   if(g.error){setError('Gelombang belum dapat dimuat.');return}
   const list=g.data??[];
   setWaves(list);setWave(list.find(x=>x.id===active.data)?.id??list[0]?.id??'');
  });
  return()=>{live=false};
 },[id,db]);
 useEffect(()=>{
  if(!wave)return;
  let live=true;
  setLoaded('');setError('');setStatus('');
  Promise.all([db.rpc('matriks_pilihan_pmb',{p_gelombang:wave}),db.from('gelombang_pmb').select('seleksi_tutup,kombinasi_diminta').eq('id',wave).single()]).then(([m,g])=>{
   if(!live)return;
   if(m.error||g.error){setError('Matriks belum dapat dimuat.');return}
   setRows(m.data??[]);setBlocked(g.data.seleksi_tutup);setRequested(g.data.kombinasi_diminta??[]);setLoaded(wave);
  });
  return()=>{live=false};
 },[wave,db]);
 const program=prodi.find(p=>p.kode===kode)??prodi[0];
 const available=rows.filter(r=>r.kode===program?.kode);
 const keys=new Set(available.map(r=>r.kunci));
 const visible=program?kemungkinan(program,available).filter(r=>all||keys.has(r.kunci)||requested.includes(r.kunci)):[];
 async function update(key:string,open:boolean,isMethod=false){
  if(saving||loaded!==wave)return;
  setSaving(true);setError('');setStatus('');
  try{
   const {error}=await db.rpc('atur_matriks_pmb',{p_gelombang:wave,p_kunci:key,p_buka:open,p_metode:isMethod});
   if(error)throw Error(error.message);
   if(isMethod)setBlocked(old=>open?old.filter(v=>v!==key):[...old,key]);
   else {setRequested(old=>open?[...new Set([...old,key])]:old.filter(k=>k!==key));setRows(old=>old.map(r=>r.kunci===key?{...r,buka:open}:r))}
   setStatus('Perubahan tersimpan.');
  }catch(e){setError(e instanceof Error?e.message:'Perubahan gagal disimpan.')}
  finally{setSaving(false)}
 }
 return <div className={styles.matrix}>
  <h2>Matriks pilihan pendaftaran</h2>
  <div className={styles.filters}><label>Gelombang<select value={wave} disabled={saving} onChange={e=>setWave(e.target.value)}>{waves.map(g=><option key={g.id} value={g.id}>{g.nama}</option>)}</select></label>
  <label>Program studi<select value={program?.kode??''} disabled={saving} onChange={e=>setKode(e.target.value)}>{prodi.map(p=><option key={p.kode} value={p.kode}>{p.jenjang} {p.nama}</option>)}</select></label></div>
  {error&&<p role="alert" className="v2-error">{error}</p>}
  {loaded===wave&&wave?<><fieldset><legend>Metode seleksi bersama</legend>
   <p>Berlaku untuk semua paket S1 Non-RPL pada gelombang ini, sesuai metode yang tersedia di prodi.</p>
   {Object.entries(metode).map(([key,title])=><label key={key}><input type="checkbox" disabled={saving} checked={!blocked.includes(key)} onChange={e=>void update(key,e.target.checked,true)}/>{title}</label>)}
   <span>Tes Seleksi · Belum dibuka</span></fieldset>
   <label className={styles.check}><input type="checkbox" checked={all} onChange={e=>setAll(e.target.checked)}/>Tampilkan juga kombinasi tanpa tarif aktif</label>
   <div className={styles.list}><div aria-hidden="true" className={styles.header}><b>Jalur dan kelas</b><b>Pembiayaan</b><b>Skema bayar</b><b>Status</b></div>
    {visible.map(r=>{const ready=keys.has(r.kunci),open=ready?r.buka:requested.includes(r.kunci);return <div className={styles.row} key={r.kunci}>
     <div><strong>{label[r.jalur]}</strong><small>{[r.kelas,r.asal].filter(x=>x!=='-').map(x=>label[x]).join(' · ')}</small></div>
     <span>{label[r.dana]}</span><span>{label[r.bayar]}</span>
     <div className={styles.action}><button type="button" disabled={saving} aria-pressed={open} aria-label={`${open?'Tutup':'Buka'} ${[r.jalur,r.kelas,r.asal,r.dana,r.bayar].filter(x=>x!=='-').map(x=>label[x]).join(' · ')}`} onClick={()=>void update(r.kunci,!open)}>{open?'Buka':'Tutup'}</button>{!ready&&<small>{open?'Menunggu tarif aktif':'Belum ada tarif aktif'}</small>}</div>
    </div>})}
   </div>{!visible.length&&<p>Belum ada tarif aktif untuk prodi ini pada gelombang yang dipilih.</p>}
  </>:!error&&<p>{wave?'Memuat matriks…':'Pilih atau siapkan gelombang di Periode & Gelombang.'}</p>}
  <span role="status">{status}</span>
 </div>
}

