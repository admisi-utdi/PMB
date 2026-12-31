'use client';
import {useEffect,useMemo,useState} from 'react';
import type {createPmbClient} from '@/lib/supabase';
import type {BukaDetailCalon} from './ModalDetailCalon';
import {useOrbitBusy} from './OrbitDot';
import styles from './PeringkatTpaKip.module.css';

type Klien=ReturnType<typeof createPmbClient>;
type Baris={id:string|null;nomor:string|null;nama:string;nik:string|null;prodi:string;nim:string|null;
 nilai_tpa:number|null;hasil_wawancara:string;tahap:string;cocok_web_kip:boolean;
 peringkat_jenis:number|null;peringkat_prodi:number|null};
const perHalaman=15;
const wawancara:Record<string,string>={belum:'Belum',pending:'Ulang',lulus:'Layak',tidak_lulus:'Tidak layak'};

export function PeringkatTpaKip({db,tahun,bukaDetail}:{db:Klien;tahun:number;bukaDetail:BukaDetailCalon}){
 const [jenis,setJenis]=useState<'reguler'|'aspirasi'>('reguler'),[data,setData]=useState<Baris[]>([]);
 const [prodi,setProdi]=useState(''),[cari,setCari]=useState(''),[halaman,setHalaman]=useState(0);
 const [versi,setVersi]=useState(0),[muat,setMuat]=useState(true),[galat,setGalat]=useState('');
 const [sibuk,setSibuk]=useOrbitBusy('Memuat peringkat TPA…');
 useEffect(()=>{let hidup=true;setMuat(true);setSibuk(true);setGalat('');
  void db.rpc('peringkat_tpa_kip_pmb',{p_tahun:tahun,p_jenis:jenis}).then(({data:hasil,error})=>{
   if(!hidup)return;if(error)setGalat(error.message);else setData(Array.isArray(hasil)?hasil as Baris[]:[]);
   setMuat(false);setSibuk(false);
  });return()=>{hidup=false;setSibuk(false)};
 },[db,tahun,jenis,versi,setSibuk]);
 const opsiProdi=useMemo(()=>Array.from(new Set(data.map(c=>c.prodi))).sort((a,b)=>a.localeCompare(b,'id')),[data]);
 const tampil=useMemo(()=>data.filter(c=>(!prodi||c.prodi===prodi)&&
  (c.nama+' '+(c.nomor??'')+' '+(c.nik??'')).toLocaleLowerCase('id').includes(cari.trim().toLocaleLowerCase('id'))),[data,prodi,cari]);
 const bernilai=data.filter(c=>c.nilai_tpa!==null).length;
 const pages=Math.max(1,Math.ceil(tampil.length/perHalaman)),safe=Math.min(halaman,pages-1);
 const rows=tampil.slice(safe*perHalaman,(safe+1)*perHalaman);
 return <section className={'v2-panel '+styles.panel} aria-label="Peringkat TPA KIP">
  <div className={styles.kepala}><div><h2>Peringkat TPA KIP</h2><p>Diurutkan dari nilai TPA tertinggi. Nilai sama mendapat peringkat sama. Peringkat ini bukan keputusan penerimaan KIP.</p></div>
   <button type="button" disabled={muat||sibuk} onClick={()=>setVersi(v=>v+1)}>Muat ulang</button></div>
  <div className={styles.filter}>
   <label>Jenis KIP<select value={jenis} onChange={e=>{setJenis(e.target.value as typeof jenis);setProdi('');setHalaman(0)}}>
    <option value="reguler">Reguler</option><option value="aspirasi">Aspirasi</option></select></label>
   <label>Program studi<select value={prodi} onChange={e=>{setProdi(e.target.value);setHalaman(0)}}><option value="">Semua prodi</option>
    {opsiProdi.map(p=><option value={p} key={p}>{p}</option>)}</select></label>
   <label>Cari nama / nomor / NIK<input type="search" value={cari} onChange={e=>{setCari(e.target.value);setHalaman(0)}} placeholder="Cari peserta"/></label>
  </div>
  {galat&&<p role="alert" className="v2-error">{galat}</p>}
  {muat?<p role="status">Memuat peringkat…</p>:<>
   <div className={styles.angka}><span><strong>{data.length}</strong> peserta {jenis}</span><span><strong>{bernilai}</strong> sudah ada nilai TPA</span>
    <span><strong>{data.length-bernilai}</strong> belum ada nilai</span></div>
   <p className="v2-note">{prodi?'Peringkat dihitung dalam prodi '+prodi+'.':'Peringkat dihitung untuk seluruh prodi dalam jenis KIP '+jenis+'.'} Peserta yang belum PMB tetap ditampilkan bila ada nilai TPA.</p>
   {!tampil.length?<p>Belum ada peserta pada filter ini.</p>:<><table className={styles.tabel}><thead><tr>{['Peringkat','Nama peserta','No. PMB','Nilai TPA','Program studi','Wawancara','Tahap'].map(k=><th key={k} scope="col">{k}</th>)}</tr></thead>
    <tbody>{rows.map((c,i)=><tr key={c.id??c.nik??i}>
     <td data-label="Peringkat" className={styles.nilai}>{c.nilai_tpa===null?'—':prodi?c.peringkat_prodi:c.peringkat_jenis}</td>
     <td data-label="Nama peserta">{c.id?<button type="button" className="v2-link-button" onClick={()=>bukaDetail({id:c.id,nama:c.nama,nomor:c.nomor})}>{c.nama}</button>:<strong>{c.nama}</strong>}
      {!c.cocok_web_kip&&<small className={styles.sub}>{c.id?'Belum cocok Web KIP':'Belum PMB UTDI'}</small>}</td>
     <td data-label="No. PMB">{c.nomor||'—'}</td><td data-label="Nilai TPA" className={styles.nilai}>{c.nilai_tpa??'Belum diisi'}</td>
     <td data-label="Program studi">{c.prodi}</td><td data-label="Wawancara">{wawancara[c.hasil_wawancara]??c.hasil_wawancara}</td>
     <td data-label="Tahap">{c.tahap}</td></tr>)}</tbody></table>
    {pages>1&&<div className={styles.navigasi}><span>Halaman {safe+1} dari {pages} · {tampil.length} peserta sesuai filter</span>
     <button type="button" disabled={safe===0} onClick={()=>setHalaman(safe-1)}>Sebelumnya</button>
     <button type="button" disabled={safe>=pages-1} onClick={()=>setHalaman(safe+1)}>Berikutnya</button></div>}</>}
  </>}
 </section>
}
