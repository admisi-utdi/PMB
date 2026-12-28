'use client';
import {type ReactNode,useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import styles from './MatriksPendaftaran.module.css';

export type BarisMatriks={kode:string;jalur:string;kelas:string;dana:string;asal:string;bayar:string;paket_id:string|null;kunci:string;buka:boolean};
type Gelombang={id:string;nama:string};
type Prodi={kode:string;nama:string;jenjang:string};
const label:Record<string,string>={non_rpl:'Non-RPL',rpl:'RPL',reguler:'Pagi',karyawan:'Malam (Karyawan)',mandiri:'Mandiri',kip:'KIP Kuliah',kerjasama:'Beasiswa Subsidi',internal:'UTDI',eksternal:'Non-UTDI',bulanan:'Bulanan',semesteran:'Semesteran',lunas:'Sekaligus',hasil:'Sesuai hasil KIP',tahunan:'Tahunan','-':'—'};
const metode:Record<string,string>={rapor:'Rapor',utbk:'UTBK',tka:'TKA',prestasi:'Prestasi'};

const kolom=[
 ['jalur','Jalur masuk'],['kelas','Kelas'],['dana','Pembiayaan'],['bayar','Skema bayar'],['buka','Buka']
] as const;
const tanpaFilter={jalur:'',kelas:'',dana:'',bayar:'',buka:''};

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

type WaveState={rows:BarisMatriks[];blocked:string[];requested:string[]};

function Check({values,title,disabled,onChange}:{values:boolean[];title:string;disabled:boolean;onChange:(value:boolean)=>void}){
 const checked=values.length>0&&values.every(Boolean);
 return <input type="checkbox" aria-label={title} disabled={disabled} checked={checked}
  ref={input=>{if(input)input.indeterminate=!checked&&values.some(Boolean)}} onChange={e=>onChange(e.target.checked)}/>;
}

type Props={
 id:string;
 prodi:Prodi[];
 aktifEdit:string|null;
 terkunci:boolean;
 tersedia:string;
 pengaturan:(program:Prodi)=>ReactNode;
};

export default function MatriksPendaftaran({id,prodi,aktifEdit,terkunci,tersedia,pengaturan}:Props){
 const db=useMemo(()=>createPmbClient(),[]);
 const [waves,setWaves]=useState<Gelombang[]>([]),[wave,setWave]=useState(''),[kode,setKode]=useState('');
 const [states,setStates]=useState<WaveState[]>([]),[all,setAll]=useState(true);
 const [loaded,setLoaded]=useState(''),[saving,setSaving]=useState(false),[error,setError]=useState(''),[status,setStatus]=useState('');
 useEffect(()=>{
  let live=true;
  Promise.all([db.from('gelombang_pmb').select('id,nama').eq('konfigurasi_id',id).order('mulai'),db.rpc('gelombang_aktif_pmb',{p_konfigurasi:id})]).then(([g,active])=>{
   if(!live)return;
   if(g.error){setError('Gelombang belum dapat dimuat.');return}
   const list=g.data??[];setWaves(list);setWave(list.find(x=>x.id===active.data)?.id??list[0]?.id??'');
  });
  return()=>{live=false};
 },[id,db]);
 useEffect(()=>{
  if(!wave)return;
  let live=true;
  setLoaded('');setError('');setStatus('');
  async function read(g:Gelombang):Promise<WaveState>{
   const [m,s]=await Promise.all([db.rpc('matriks_pilihan_pmb',{p_gelombang:g.id}),db.from('gelombang_pmb').select('seleksi_tutup,kombinasi_diminta').eq('id',g.id).single()]);
   if(m.error||s.error)throw Error('Matriks belum dapat dimuat.');
   return {rows:m.data??[],blocked:s.data.seleksi_tutup??[],requested:s.data.kombinasi_diminta??[]};
  }
  Promise.all(waves.filter(g=>wave==='semua'||g.id===wave).map(read)).then(data=>{
   if(live){setStates(data);setLoaded(wave)}
  }).catch(e=>{if(live)setError(e.message)});
  return()=>{live=false};
 },[wave,waves,db,tersedia]);
 const program=prodi.find(p=>p.kode===(aktifEdit??kode))??prodi[0];
 const available=states.flatMap(s=>s.rows).filter(r=>r.kode===program?.kode);
 const keys=new Set(available.map(r=>r.kunci));
 const visible=program?kemungkinan(program,available).filter(r=>all||keys.has(r.kunci)||states.some(s=>s.requested.includes(r.kunci))):[];
 const [filter,setFilter]=useState(tanpaFilter);
 const jumlahFilter=Object.values(filter).filter(Boolean).length;
 const pilihan=visible.map(row=>{
  const centang=states.map(s=>s.rows.find(x=>x.kunci===row.kunci)?.buka??s.requested.includes(row.kunci));
  const buka=centang.every(Boolean)?'Dicentang':centang.some(Boolean)?'Sebagian':'Tidak dicentang';
  return {row,centang,buka};
 });
 const hasil=pilihan.filter(({row,buka})=>{
  const jalur=filter.jalur;
  if(jalur&&jalur!==row.jalur&&jalur!==row.asal)return false;
  if(filter.buka==='Menunggu tarif' ? keys.has(row.kunci) : filter.buka&&filter.buka!==buka)return false;
  return (!filter.kelas||filter.kelas===row.kelas)
   &&(!filter.dana||filter.dana===row.dana)
   &&(!filter.bayar||filter.bayar===row.bayar);
 });
 function opsiFilter(key:typeof kolom[number][0]){
  if(key==='buka')return ['Dicentang','Tidak dicentang',...(wave==='semua'?['Sebagian']:[]),'Menunggu tarif'];
  if(key==='jalur')return ['non_rpl','rpl','internal','eksternal'];
  return [...new Set(visible.map(r=>r[key]))];
 }
 async function update(key:string,open:boolean,isMethod=false){
  if(terkunci||saving||loaded!==wave)return;
  setSaving(true);setError('');setStatus('');
  try{
   const args={p_kunci:key,p_buka:open,p_metode:isMethod};
   const result=wave==='semua'?await db.rpc('atur_matriks_semua_pmb',{...args,p_konfigurasi:id}):await db.rpc('atur_matriks_pmb',{...args,p_gelombang:wave});
   if(result.error)throw Error(result.error.message);
   setStates(old=>old.map(s=>isMethod?{...s,blocked:open?s.blocked.filter(v=>v!==key):[...s.blocked,key]}:
    {...s,requested:open?[...new Set([...s.requested,key])]:s.requested.filter(v=>v!==key),rows:s.rows.map(r=>r.kunci===key?{...r,buka:open}:r)}));
   setStatus(wave==='semua'?'Tersimpan untuk semua gelombang.':'Perubahan tersimpan.');
  }catch(e){setError(e instanceof Error?e.message:'Perubahan gagal disimpan.')}
  finally{setSaving(false)}
 }
 return <div className={styles.matrix}>
  <h2>Matriks pilihan pendaftaran</h2>
  <div className={styles.filters}><label>Terapkan ke gelombang<select value={wave} disabled={saving} onChange={e=>{setFilter(tanpaFilter);setWave(e.target.value)}}>{waves.map(g=><option key={g.id} value={g.id}>{g.nama}</option>)}{waves.length>0&&<option value="semua">Semua gelombang</option>}</select></label>
  <label>Program studi<select value={program?.kode??''} disabled={saving||!!aktifEdit} onChange={e=>{setFilter(tanpaFilter);setKode(e.target.value)}}>{prodi.map(p=><option key={p.kode} value={p.kode}>{p.jenjang} {p.nama}</option>)}</select></label></div>
  {program&&pengaturan(program)}
  {error&&<p role="alert" className="v2-error">{error}</p>}
  {loaded===wave&&wave?<>
   {terkunci&&<small>Perubahan gelombang terkunci selama penyuntingan atau saat melihat arsip.</small>}
   {program?.jenjang==='S1'&&<fieldset><legend>Seleksi bersama untuk gelombang pilihan</legend>
   <p>Berlaku untuk semua prodi S1 Non-RPL yang menerima metode ini. Centang gelombang langsung tersimpan.</p>
   <div className={styles.methods}>{Object.entries(metode).map(([key,title])=><label key={key}><Check values={states.map(s=>!s.blocked.includes(key))} title={title} disabled={saving||terkunci} onChange={open=>void update(key,open,true)}/>{title}</label>)}
   <label><input type="checkbox" disabled/>Tes Seleksi · Belum dibuka</label></div></fieldset>}
   <label className={styles.check}><input type="checkbox" checked={all} onChange={e=>{setFilter(tanpaFilter);setAll(e.target.checked)}}/>Tampilkan juga kombinasi tanpa tarif aktif</label>
   {all&&<small>Kombinasi yang menunggu tarif baru bisa dipilih calon setelah tarif dasar atau paket yang sesuai aktif.</small>}
   {wave==='semua'&&<small>Tanda minus berarti pilihan hanya dibuka di sebagian gelombang.</small>}
   <div className={styles.summary}>
    <span role="status">{hasil.length} dari {visible.length} kombinasi</span>
    <button type="button" disabled={!jumlahFilter} onClick={()=>setFilter(tanpaFilter)}>Reset filter{jumlahFilter>0&&` (${jumlahFilter})`}</button>
   </div>
   <div className={styles.list}>
    <div className={styles.header}>
     {kolom.map(([key,judul])=><label key={key}>{judul}
      <select aria-label={'Filter '+judul} value={filter[key]} onChange={e=>setFilter({...filter,[key]:e.target.value})}>
       <option value="">Semua</option>
       {opsiFilter(key).map(v=><option key={v} value={v}>
        {key==='jalur'&&['internal','eksternal'].includes(v)?'RPL '+label[v]:label[v]??v}
       </option>)}
      </select>
     </label>)}
    </div>
    {hasil.map(({row:r,centang})=><div className={styles.row} key={r.kunci}>
     <div><strong>{label[r.jalur]}</strong>{r.asal!=='-'&&<small>{label[r.asal]}</small>}</div>
     <span data-label="Kelas">{label[r.kelas]}</span><span data-label="Pembiayaan">{label[r.dana]}</span><span data-label="Skema bayar">{label[r.bayar]}</span>
     <div className={styles.action}><Check title={'Buka '+[r.jalur,r.kelas,r.asal,r.dana,r.bayar].filter(x=>x!=='-').map(x=>label[x]).join(' · ')} disabled={saving||terkunci}
      values={centang} onChange={open=>void update(r.kunci,open)}/>
      {!keys.has(r.kunci)&&<small>Menunggu tarif aktif</small>}</div>
    </div>)}</div>
   {visible.length>0&&!hasil.length&&<p>Tidak ada kombinasi yang cocok dengan filter.</p>}
   {!visible.length&&<p>Belum ada tarif aktif untuk prodi ini pada gelombang pilihan.</p>}
  </>:!error&&<p>{wave?'Memuat matriks…':'Pilih atau siapkan gelombang di Periode & Gelombang.'}</p>}
  <span role="status">{status}</span>
 </div>
}

