'use client';

import {useEffect,useMemo,useState} from 'react';
import type {createPmbClient} from '@/lib/supabase';
import {useOrbitBusy} from './OrbitDot';
import {useToast} from './Toast';
import {kolomKosongBulkRekeningKip,xlsxBulkRekeningKip,type PesertaBulkRekeningKip} from '@/lib/xlsx-bulk-rekening-kip';
import styles from './LampiranSkKip.module.css';

type Klien=ReturnType<typeof createPmbClient>;
type Jenis='semua'|'reguler'|'aspirasi';
const perHalaman=15;

export function BulkRekeningKip({db,tahun}:{db:Klien;tahun:number}){
  const toast=useToast();
  const [peserta,setPeserta]=useState<PesertaBulkRekeningKip[]>([]);
  const [jenis,setJenis]=useState<Jenis>('semua');
  const [prodi,setProdi]=useState('semua');
  const [halaman,setHalaman]=useState(0);
  const [versi,setVersi]=useState(0);
  const [nspts,setNspts]=useState('');
  const [nsptsTersimpan,setNsptsTersimpan]=useState('');
  const [memuat,setMemuat]=useState(true);
  const [galat,setGalat]=useState('');
  const [sibuk,setSibuk]=useOrbitBusy('Menyiapkan Bulk Rekening KIP…');

  useEffect(()=>{
    let hidup=true;
    setMemuat(true);setGalat('');
    void db.rpc('bulk_rekening_kip_pmb',{p_tahun:tahun}).then(({data,error})=>{
      if(!hidup)return;
      if(error){setGalat(error.message);setPeserta([]);}
      else{
        const hasil=data as {nspts?:string;peserta?:PesertaBulkRekeningKip[]}|null;
        const kode=hasil?.nspts??'';
        setNspts(kode);setNsptsTersimpan(kode);
        setPeserta(Array.isArray(hasil?.peserta)?hasil.peserta:[]);
      }
      setMemuat(false);
    });
    return()=>{hidup=false};
  },[db,tahun,versi]);

  const prodiTersedia=useMemo(()=>Array.from(new Map(peserta.map(p=>[p.kode_prodi,p.prodi])).entries())
    .sort((a,b)=>a[1].localeCompare(b[1],'id')),[peserta]);
  const tampil=useMemo(()=>peserta.filter(p=>(jenis==='semua'||p.jenis_kip===jenis)&&
    (prodi==='semua'||p.kode_prodi===prodi)).sort((a,b)=>a.nama.localeCompare(b.nama,'id')||a.nim.localeCompare(b.nim,'id')),
    [peserta,jenis,prodi]);
  const halamanMaks=Math.max(1,Math.ceil(tampil.length/perHalaman));
  const halamanAman=Math.min(halaman,halamanMaks-1);
  const potongan=tampil.slice(halamanAman*perHalaman,(halamanAman+1)*perHalaman);
  const tidakLengkap=tampil.filter(p=>kolomKosongBulkRekeningKip({...p,nspts:nsptsTersimpan}).length>0);

  async function simpanNspts(){
    if(sibuk||memuat)return;
    setSibuk(true);setGalat('');
    try{
      const {error}=await db.rpc('simpan_nspts_bulk_rekening_kip_pmb',{p_nspts:nspts.trim()});
      if(error)throw error;
      setNsptsTersimpan(nspts.trim());setVersi(v=>v+1);
      toast('sukses','NSPTS kampus tersimpan.');
    }catch(error){setGalat(error instanceof Error?error.message:'NSPTS belum dapat disimpan.');}
    finally{setSibuk(false);}
  }

  async function unduh(){
    if(sibuk||memuat||!tampil.length||tidakLengkap.length||nspts!==nsptsTersimpan)return;
    setSibuk(true);setGalat('');
    try{
      const isi=xlsxBulkRekeningKip(tampil.map(p=>({...p,nspts:nsptsTersimpan})));
      const url=URL.createObjectURL(new Blob([new Uint8Array(isi)],
        {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      const a=document.createElement('a');
      a.href=url;a.download=`Bulk_Rekening_KIP_${tahun}-${tahun+1}_${jenis}_${prodi}.xlsx`;
      document.body.append(a);a.click();a.remove();
      window.setTimeout(()=>URL.revokeObjectURL(url),60_000);
      toast('sukses',tampil.length+' data Bulk Rekening diunduh.');
    }catch(error){setGalat(error instanceof Error?error.message:'Bulk Rekening belum dapat diunduh.');}
    finally{setSibuk(false);}
  }

  return <section className={'v2-panel '+styles.panel} aria-label="Bulk Rekening KIP">
    <div className={styles.kepala}>
      <div><h2>Bulk Rekening</h2><p>Data peserta KIP yang telah ditetapkan, diterima di PMB, dan memiliki NIM berlaku.</p></div>
      <button type="button" onClick={()=>setVersi(v=>v+1)} disabled={memuat}>Muat ulang</button>
    </div>
    <div className={styles.filter}>
      <label>Jenis KIP<select value={jenis} onChange={e=>{setJenis(e.target.value as Jenis);setHalaman(0)}}>
        <option value="semua">Semua jenis KIP</option><option value="reguler">Reguler</option><option value="aspirasi">Aspirasi</option>
      </select></label>
      <label>Program studi<select value={prodi} onChange={e=>{setProdi(e.target.value);setHalaman(0)}}>
        <option value="semua">Semua prodi</option>{prodiTersedia.map(([kode,nama])=><option key={kode} value={kode}>{nama}</option>)}
      </select></label>
      <button type="button" className="v2-primary" onClick={()=>void unduh()}
        disabled={memuat||sibuk||!tampil.length||tidakLengkap.length>0||nspts!==nsptsTersimpan}>Unduh Excel</button>
    </div>
    <div className={styles.filter}>
      <label>NSPTS UTDI<input value={nspts} maxLength={30} onChange={e=>setNspts(e.target.value)} placeholder="Isi kode NSPTS resmi"/></label>
      <button type="button" onClick={()=>void simpanNspts()} disabled={memuat||sibuk||nspts===nsptsTersimpan}>Simpan NSPTS</button>
    </div>
    <p className="v2-note">Nama PTS: Universitas Teknologi Digital Indonesia · Alamat: Jl. Raya Janti No. 143, Banguntapan, Bantul, DI Yogyakarta 55198 · Kode pos: 55198.</p>
    {galat&&<p className="v2-error" role="alert">{galat}</p>}
    {memuat?<p role="status">Memuat Bulk Rekening…</p>:<>
      <p className="v2-note">{tampil.length} calon dari total {peserta.length} · TA {tahun}/{tahun+1}. File Excel mengikuti filter yang dipilih.</p>
      {tidakLengkap.length>0&&<p className="v2-error" role="alert">{tidakLengkap.length} calon masih memiliki kolom kosong pada filter ini. Lengkapi data sebelum mengunduh. {tidakLengkap.slice(0,3).map(p=>`${p.nama}: ${kolomKosongBulkRekeningKip({...p,nspts:nsptsTersimpan}).join(', ')}`).join(' · ')}</p>}
      {tampil.length===0?<p>Belum ada peserta yang memenuhi syarat Bulk Rekening pada filter ini.</p>:<>
        <table className={styles.tabel}><thead><tr>{['No','Nama Mahasiswa','NIM','Jenis KIP','Kelengkapan'].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
          <tbody>{potongan.map((p,i)=>{const kosong=kolomKosongBulkRekeningKip({...p,nspts:nsptsTersimpan});return <tr key={p.id}>
            <td data-label="No">{halamanAman*perHalaman+i+1}</td><td data-label="Nama Mahasiswa">{p.nama}</td>
            <td data-label="NIM">{p.nim}</td><td data-label="Jenis KIP">{p.jenis_kip==='reguler'?'Reguler':'Aspirasi'}</td>
            <td data-label="Kelengkapan">{kosong.length?`Kurang: ${kosong.join(', ')}`:'Lengkap'}</td>
          </tr>})}</tbody></table>
        {halamanMaks>1&&<div className={styles.navigasi}><span>Halaman {halamanAman+1} dari {halamanMaks}</span>
          <button type="button" disabled={halamanAman===0} onClick={()=>setHalaman(halamanAman-1)}>Sebelumnya</button>
          <button type="button" disabled={halamanAman>=halamanMaks-1} onClick={()=>setHalaman(halamanAman+1)}>Berikutnya</button>
        </div>}
      </>}
    </>}
  </section>;
}

