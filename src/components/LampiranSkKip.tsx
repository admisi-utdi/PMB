'use client';

import {useEffect,useMemo,useState} from 'react';
import type {createPmbClient} from '@/lib/supabase';
import {useOrbitBusy} from './OrbitDot';
import {useToast} from './Toast';
import {labelAkreditasi,xlsxLampiranSkKip,type PesertaSkKip} from '@/lib/xlsx-lampiran-sk-kip';
import styles from './LampiranSkKip.module.css';

type Klien=ReturnType<typeof createPmbClient>;
type Jenis='semua'|'reguler'|'aspirasi';
type Urutan='nama'|'nim'|'prodi';
const perHalaman=15;

export function LampiranSkKip({db,tahun}:{db:Klien;tahun:number}){
  const toast=useToast();
  const [peserta,setPeserta]=useState<PesertaSkKip[]>([]);
  const [jenis,setJenis]=useState<Jenis>('semua');
  const [prodi,setProdi]=useState('semua');
  const [urutan,setUrutan]=useState<Urutan>('nama');
  const [halaman,setHalaman]=useState(0);
  const [versi,setVersi]=useState(0);
  const [memuat,setMemuat]=useState(true);
  const [galat,setGalat]=useState('');
  const [sibuk,setSibuk]=useOrbitBusy('Menyiapkan Lampiran SK KIP…');

  useEffect(()=>{
    let hidup=true;
    setMemuat(true);setGalat('');
    void db.rpc('lampiran_sk_kip_pmb',{p_tahun:tahun}).then(({data,error})=>{
      if(!hidup)return;
      if(error){setGalat(error.message);setPeserta([]);}
      else setPeserta(Array.isArray(data)?data as PesertaSkKip[]:[]);
      setMemuat(false);
    });
    return()=>{hidup=false};
  },[db,tahun,versi]);

  const daftarProdi=useMemo(()=>Array.from(new Map(peserta.map(p=>[p.kode_prodi,p.prodi])).entries())
    .sort((a,b)=>a[1].localeCompare(b[1],'id')),[peserta]);
  const tampil=useMemo(()=>peserta.filter(p=>(jenis==='semua'||p.jenis_kip===jenis)&&
    (prodi==='semua'||p.kode_prodi===prodi)).sort((a,b)=>{
      const kiri=urutan==='nim'?a.nim:urutan==='prodi'?a.prodi:a.nama;
      const kanan=urutan==='nim'?b.nim:urutan==='prodi'?b.prodi:b.nama;
      return kiri.localeCompare(kanan,'id',{numeric:urutan==='nim'})||a.nama.localeCompare(b.nama,'id')||a.nim.localeCompare(b.nim,'id');
    }),[peserta,jenis,prodi,urutan]);
  const jumlahHalaman=Math.max(1,Math.ceil(tampil.length/perHalaman));
  const halamanAman=Math.min(halaman,jumlahHalaman-1);
  const potongan=tampil.slice(halamanAman*perHalaman,(halamanAman+1)*perHalaman);
  const tanpaAkreditasi=tampil.filter(p=>!p.akreditasi).length;

  async function unduh(){
    if(sibuk||memuat||!tampil.length||tanpaAkreditasi)return;
    setSibuk(true);setGalat('');
    try{
      const isi=xlsxLampiranSkKip(tampil,tahun);
      const url=URL.createObjectURL(new Blob([new Uint8Array(isi)],
        {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
      const a=document.createElement('a');
      a.href=url;a.download=`Lampiran_SK_KIP_${tahun}-${tahun+1}_${jenis}_${prodi}.xlsx`;
      document.body.append(a);a.click();a.remove();
      window.setTimeout(()=>URL.revokeObjectURL(url),60_000);
      toast('sukses',tampil.length+' peserta Lampiran SK diunduh.');
    }catch(error){setGalat(error instanceof Error?error.message:'Lampiran SK belum dapat diunduh.');}
    finally{setSibuk(false);}
  }

  return <section className={'v2-panel '+styles.panel} aria-label="Lampiran SK KIP">
    <div className={styles.kepala}>
      <div><h2>Lampiran SK</h2><p>Peserta KIP yang sudah ditetapkan, diterima di PMB, dan memiliki NIM terbit yang masih berlaku.</p></div>
      <button type="button" onClick={()=>setVersi(v=>v+1)} disabled={memuat}>Muat ulang</button>
    </div>
    <div className={styles.filter}>
      <label>Jenis KIP<select value={jenis} onChange={e=>{setJenis(e.target.value as Jenis);setHalaman(0)}}>
        <option value="semua">Semua jenis KIP</option><option value="reguler">Reguler</option><option value="aspirasi">Aspirasi</option>
      </select></label>
      <label>Program studi<select value={prodi} onChange={e=>{setProdi(e.target.value);setHalaman(0)}}>
        <option value="semua">Semua prodi</option>{daftarProdi.map(([kode,nama])=><option value={kode} key={kode}>{nama}</option>)}
      </select></label>
      <label>Urutkan<select value={urutan} onChange={e=>{setUrutan(e.target.value as Urutan);setHalaman(0)}}>
        <option value="nama">Nama</option><option value="nim">NIM</option><option value="prodi">Program studi</option>
      </select></label>
      <button type="button" className="v2-primary" onClick={()=>void unduh()}
        disabled={memuat||sibuk||!tampil.length||tanpaAkreditasi>0}>Unduh Excel</button>
    </div>
    {galat&&<p className="v2-error" role="alert">{galat}</p>}
    {memuat?<p role="status">Memuat Lampiran SK…</p>:<>
      <p className="v2-note">{tampil.length} calon dari total {peserta.length} · TA {tahun}/{tahun+1}. Unduhan mengikuti filter yang dipilih.</p>
      {tanpaAkreditasi>0&&<p className="v2-note">{tanpaAkreditasi} peserta belum memiliki akreditasi prodi. Isi melalui Berita Acara Verval → Pengaturan akreditasi prodi sebelum mengunduh Lampiran SK.</p>}
      {tampil.length===0?<p>Belum ada peserta yang memenuhi syarat Lampiran SK pada filter ini.</p>:<>
        <table className={styles.tabel}><colgroup>{[5,24,13,9,23,26].map((w,i)=><col key={i} style={{width:w+'%'}}/>)}</colgroup><thead><tr>{['No','Nama','NIM','Jenjang','Program Studi','Akreditasi Prodi'].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
          <tbody>{potongan.map((p,i)=><tr key={p.id}>
            <td data-label="No">{halamanAman*perHalaman+i+1}</td>
            <td data-label="Nama">{p.nama}</td><td data-label="NIM">{p.nim}</td><td data-label="Jenjang">{p.jenjang}</td>
            <td data-label="Program Studi">{p.prodi}</td><td data-label="Akreditasi Prodi">{labelAkreditasi(p.akreditasi)}</td>
          </tr>)}</tbody></table>
        {jumlahHalaman>1&&<div className={styles.navigasi}><span>Halaman {halamanAman+1} dari {jumlahHalaman}</span>
          <button type="button" disabled={halamanAman===0} onClick={()=>setHalaman(halamanAman-1)}>Sebelumnya</button>
          <button type="button" disabled={halamanAman>=jumlahHalaman-1} onClick={()=>setHalaman(halamanAman+1)}>Berikutnya</button>
        </div>}
      </>}
    </>}
  </section>;
}
