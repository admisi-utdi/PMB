'use client';

import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {kemungkinanMatriks,labelMatriks,type BarisMatriks,type ProdiMatriks} from '@/lib/matriks-pilihan';
import type {Paket} from './PengaturanPaket';
import styles from './PaketBelumTarif.module.css';
import {Eye,Pencil} from 'lucide-react';
import {MenuAksi} from './MenuAksi';

const filterKolom=[
 {key:'jalur',label:'Jalur masuk',opsi:['non_rpl','rpl']},
 {key:'kelas',label:'Kelas',opsi:['reguler','karyawan','-']},
 {key:'dana',label:'Pembiayaan',opsi:['mandiri','kip','kerjasama']},
 {key:'bayar',label:'Skema bayar',opsi:['bulanan','semesteran','lunas','hasil','tahunan']}
] as const;
type FilterKolom=typeof filterKolom[number]['key'];
const filterKosong:Record<FilterKolom,string>={jalur:'',kelas:'',dana:'',bayar:''};

export type GelombangPaket={id:string;nama:string;kombinasi_diminta:string[];kombinasi_tutup:string[]};
export function kunciPaket(p:Paket,jenjang:string){
 return [p.kode_prodi,p.jalur,jenjang==='S2'?'-':p.kelas,p.kelompok==='kip'?'kip':p.kelompok==='kerjasama'?'kerjasama':'mandiri',p.kategori_rpl??'-',p.kelompok==='kip'?'hasil':({bulan:'bulanan',semester:'semesteran',sekali:'lunas',tahun:'tahunan'} as const)[p.satuan_berkala]].join('|');
}
export type PilihanBiayaMatriks={baris:BarisMatriks;gelombang:GelombangPaket;paket?:Paket;dasar:boolean};
export default function PaketMatriks({id,prodi,paket,pilih,bukaKip,terkunci,rancangan}:{id:string;prodi:ProdiMatriks[];paket:Paket[];pilih:(r:PilihanBiayaMatriks)=>void;bukaKip:(waves:GelombangPaket[])=>void;terkunci:boolean;rancangan:boolean}){
 const db=useMemo(()=>createPmbClient(),[]);
 const [waves,setWaves]=useState<GelombangPaket[]>([]),[matrix,setMatrix]=useState<Record<string,BarisMatriks[]>>({});
 const [wave,setWave]=useState(''),[kode,setKode]=useState(''),[status,setStatus]=useState('dibuka');
 const [filter,setFilter]=useState(filterKosong),[biaya,setBiaya]=useState('');
 const [loading,setLoading]=useState(true),[error,setError]=useState(''),[page,setPage]=useState(1);
 useEffect(()=>{
  let live=true;setLoading(true);setError('');
  void (async()=>{
   const g=await db.from('gelombang_pmb').select('id,nama,kombinasi_diminta,kombinasi_tutup').eq('konfigurasi_id',id).order('mulai');
   if(g.error)throw Error(g.error.message);
   const rows:GelombangPaket[]=g.data??[];
   const m=await Promise.all(rows.map(async w=>{
    const r=await db.rpc('matriks_pilihan_pmb',{p_gelombang:w.id});if(r.error)throw Error(r.error.message);
    return [w.id,r.data??[]] as const;
   }));
   if(live){setWaves(rows);setMatrix(Object.fromEntries(m));setWave(v=>v==='semua'||rows.some(w=>w.id===v)?v:rows[0]?.id??'')}
  })().catch(e=>{if(live)setError(e.message)}).finally(()=>{if(live)setLoading(false)});
  return()=>{live=false};
 },[id,db,paket]);
 const hasil=useMemo(()=>{
  return waves.filter(w=>wave==='semua'||w.id===wave).flatMap(g=>{
  const tarif=matrix[g.id]??[];
  return prodi.filter(p=>!kode||p.kode===kode).flatMap(p=>
   kemungkinanMatriks(p,tarif.filter(r=>r.kode===p.kode)).flatMap(baris=>{
    if(filterKolom.some(f=>filter[f.key]&&baris[f.key]!==filter[f.key]))return [];
    const cocok=paket.filter(s=>s.kode_prodi===p.kode&&(s.gelombang_id===null||s.gelombang_id===g.id)&&
     (s.kelompok==='kip'?s.hasil==='menunggu':s.hasil==='langsung')&&kunciPaket(s,p.jenjang)===baris.kunci)
     .sort((a,b)=>Number(b.aktif)-Number(a.aktif)||Number(!!b.gelombang_id)-Number(!!a.gelombang_id));
    const sumber=tarif.filter(r=>r.kunci===baris.kunci);
    const dasar=sumber.some(r=>!r.paket_id);
    const punyaBiaya=dasar||cocok.length>0;
    if(biaya==='sudah'&&!punyaBiaya||biaya==='belum'&&punyaBiaya)return [];
    const dipilih=!(g.kombinasi_tutup??[]).includes(baris.kunci)&&((g.kombinasi_diminta??[]).includes(baris.kunci)||sumber.some(r=>r.buka));
    if(!dipilih&&!sumber.length&&!cocok.length)return [];
    const siap=sumber.length>0;
    if(status==='dibuka'&&!dipilih||status==='belum'&&(!dipilih||siap)||status==='ditutup'&&dipilih)return [];
    return [{baris,gelombang:g,paket:cocok[0],dasar,prodi:p,dipilih,siap}];
   }));
  });
 },[waves,wave,matrix,prodi,paket,kode,status,filter,biaya]);
 useEffect(()=>setPage(1),[wave,kode,status,filter,biaya]);
 const jumlahFilter=Object.values(filter).filter(Boolean).length+Number(!!biaya);
 const total=Math.max(1,Math.ceil(hasil.length/10)),halaman=Math.min(page,total);
 return <section className={styles.section} aria-label="Paket dari Matriks">
  <div className={styles.kipShortcut}>
   <div><strong>KIP Kuliah dan subsidi KIP tidak lolos</strong><small>Atur biaya pendaftaran dan tagihan pertama untuk satu atau semua prodi S1 di seluruh gelombang.</small></div>
   <button type="button" className="v2-primary" disabled={terkunci||loading||!!error||!waves.length} onClick={()=>bukaKip(waves)}>{rancangan?'Atur tarif KIP':'Lihat tarif KIP'}</button>
  </div>
  <p>Pilih kombinasi dari Matriks untuk memeriksa atau mengubah biaya per paket.</p>
  <div className={styles.filters}>
   <label>Gelombang<select aria-label="Gelombang paket" value={wave} onChange={e=>setWave(e.target.value)}><option value="semua">Semua gelombang</option>{waves.map(w=><option key={w.id} value={w.id}>{w.nama}</option>)}</select></label>
   <label>Program studi<select aria-label="Program studi paket" value={kode} onChange={e=>setKode(e.target.value)}><option value="">Semua prodi</option>{prodi.map(p=><option key={p.kode} value={p.kode}>{p.jenjang} {p.nama}</option>)}</select></label>
   <label>Status biaya<select aria-label="Status biaya paket" value={status} onChange={e=>setStatus(e.target.value)}><option value="dibuka">Dicentang di Matriks</option><option value="belum">Dicentang · belum ada tarif aktif</option><option value="ditutup">Ditutup di Matriks</option><option value="semua">Semua yang sudah diatur</option></select></label>
  </div>
  {loading?<p role="status">Memuat kombinasi Matriks…</p>:error?<p className="v2-error" role="alert">{error}</p>:<>
   <div className={styles.summary}>
    <p role="status">{hasil.length} kombinasi · Halaman {halaman} dari {total}</p>
    {jumlahFilter>0&&<button type="button" onClick={()=>{setFilter(filterKosong);setBiaya('')}}>Reset filter ({jumlahFilter})</button>}
   </div>
   <div className={styles.tableScroll} role="region" aria-label="Daftar biaya kombinasi" tabIndex={0}>
    <table className={styles.table}>
     <thead><tr>{['Program studi','Jalur masuk','Kelas','Pembiayaan','Skema bayar','Status biaya','Aksi'].map(j=><th key={j} scope="col" className={j==='Aksi'?'portal-aksi-ringkas':undefined}>{j}{filterKolom.filter(f=>f.label===j).map(f=><select key={f.key} aria-label={`Filter ${f.label.toLowerCase()} paket`} value={filter[f.key]} onChange={e=>setFilter(v=>({...v,[f.key]:e.target.value}))}>
      <option value="">Semua</option>{f.opsi.map(v=><option key={v} value={v}>{v==='-'?'Tidak dibedakan (S2)':labelMatriks[v]}</option>)}
     </select>)}{j==='Status biaya'&&<select aria-label="Filter ketersediaan biaya paket" value={biaya} onChange={e=>setBiaya(e.target.value)}>
      <option value="">Semua biaya</option><option value="sudah">Sudah punya biaya</option><option value="belum">Belum punya biaya</option>
     </select>}</th>)}</tr></thead>
     <tbody>{hasil.slice((halaman-1)*10,halaman*10).map(r=><tr key={r.gelombang.id+r.baris.kunci}>
      <th scope="row">{r.prodi.jenjang} {r.prodi.nama}{wave==='semua'&&<small>{r.gelombang.nama}</small>}</th>
      <td>{labelMatriks[r.baris.jalur]}{r.baris.asal!=='-'&&<small>{labelMatriks[r.baris.asal]}</small>}</td>
      <td>{labelMatriks[r.baris.kelas]}</td>
      <td>{labelMatriks[r.baris.dana]}</td>
      <td>{labelMatriks[r.baris.bayar]}</td>
      <td>{r.dasar?'Tarif Prodi':r.siap?'Biaya aktif':r.paket?'Biaya belum aktif':'Belum diisi'}<small>{r.dipilih?'Dicentang':'Ditutup'}</small></td>
      <td><MenuAksi label={'Aksi biaya '+r.prodi.nama} items={[{
       label:r.dasar||r.paket?'Lihat biaya':'Isi biaya',icon:r.dasar||r.paket?Eye:Pencil,
       disabled:terkunci||!r.dipilih&&!r.paket&&!r.dasar,onSelect:()=>pilih(r),
      }]}/></td>
     </tr>)}</tbody>
    </table>
   </div>
   {!hasil.length&&<p>Tidak ada kombinasi yang sesuai filter. Ubah filter atau periksa pilihan yang sudah disimpan di Matriks.</p>}
   {total>1&&<div className={styles.pagination}><button disabled={halaman===1} onClick={()=>setPage(halaman-1)}>Sebelumnya</button><button disabled={halaman===total} onClick={()=>setPage(halaman+1)}>Berikutnya</button></div>}
  </>}
 </section>;
}

