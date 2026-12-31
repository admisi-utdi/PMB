'use client';

import {useEffect,useMemo,useState} from 'react';
import type {createPmbClient} from '@/lib/supabase';
import {useOrbitBusy} from './OrbitDot';
import {useToast} from './Toast';
import type {CalonTidakMundurKip} from '@/lib/pdf-tidak-mundur-kip';
import styles from './LampiranSkKip.module.css';

type Klien=ReturnType<typeof createPmbClient>;
type Jenis='semua'|'reguler'|'aspirasi';
const perHalaman=15;

export function SuratTidakMundurKip({db,tahun}:{db:Klien;tahun:number}){
  const toast=useToast();
  const [daftar,setDaftar]=useState<CalonTidakMundurKip[]>([]);
  const [jenis,setJenis]=useState<Jenis>('semua');
  const [cari,setCari]=useState('');
  const [halaman,setHalaman]=useState(0);
  const [pilihan,setPilihan]=useState<Set<string>>(()=>new Set());
  const [versi,setVersi]=useState(0);
  const [memuat,setMemuat]=useState(true);
  const [galat,setGalat]=useState('');
  const [sibuk,setSibuk]=useOrbitBusy('Membuat Surat Tidak Mundur KIP…');

  useEffect(()=>{
    let hidup=true;setMemuat(true);setGalat('');
    void db.rpc('daftar_surat_tidak_mundur_kip_pmb',{p_tahun:tahun}).then(({data,error})=>{
      if(!hidup)return;
      if(error){setGalat(error.message);setDaftar([]);}
      else{
        const hasil=Array.isArray(data)?data as CalonTidakMundurKip[]:[];
        setDaftar(hasil);setPilihan(lama=>new Set([...lama].filter(id=>hasil.some(p=>p.id===id))));
      }
      setMemuat(false);
    });
    return()=>{hidup=false};
  },[db,tahun,versi]);
  const tampil=useMemo(()=>daftar.filter(p=>(jenis==='semua'||p.jenis_kip===jenis)&&
    (p.nama+' '+p.nomor+' '+p.prodi).toLocaleLowerCase('id').includes(cari.trim().toLocaleLowerCase('id'))),[daftar,jenis,cari]);
  const jumlahHalaman=Math.max(1,Math.ceil(tampil.length/perHalaman));
  const halamanAman=Math.min(halaman,jumlahHalaman-1);
  const potongan=tampil.slice(halamanAman*perHalaman,(halamanAman+1)*perHalaman);
  const terpilih=daftar.filter(p=>pilihan.has(p.id));
  function pilih(id:string,aktif:boolean){setPilihan(lama=>{const baru=new Set(lama);if(aktif)baru.add(id);else baru.delete(id);return baru});}
  function pilihSemua(){setPilihan(lama=>{const baru=new Set(lama);tampil.forEach(p=>baru.add(p.id));return baru});}

  async function unduh(){
    if(sibuk||memuat||!terpilih.length)return;
    setSibuk(true);setGalat('');
    try{
      const {pdfTidakMundurKip}=await import('@/lib/pdf-tidak-mundur-kip');
      const bytes=await pdfTidakMundurKip(terpilih,tahun);
      const url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/pdf'}));
      const nama=terpilih.length===1?terpilih[0].nomor:`${terpilih.length}_calon`;
      const a=document.createElement('a');
      a.href=url;a.download=`Surat_Tidak_Mundur_KIP_${tahun}-${tahun+1}_${nama}.pdf`;
      document.body.append(a);a.click();a.remove();
      window.setTimeout(()=>URL.revokeObjectURL(url),60_000);
      toast('sukses',`${terpilih.length} surat digabung dalam satu PDF.`);
    }catch(error){setGalat(error instanceof Error?error.message:'PDF belum dapat dibuat.');}
    finally{setSibuk(false);}
  }

  return <section className={'v2-panel '+styles.panel} aria-label="Surat Tidak Mundur KIP">
    <div className={styles.kepala}>
      <div><h2>Surat Tidak Mundur</h2><p>Pilih calon yang sudah dicalonkan dan belum mundur. Setiap calon mendapat dua halaman dalam satu PDF gabungan.</p></div>
      <button type="button" onClick={()=>setVersi(v=>v+1)} disabled={memuat}>Muat ulang</button>
    </div>
    <div className={styles.filter}>
      <label>Jenis KIP<select value={jenis} onChange={e=>{setJenis(e.target.value as Jenis);setHalaman(0)}}>
        <option value="semua">Semua jenis KIP</option><option value="reguler">Reguler</option><option value="aspirasi">Aspirasi</option>
      </select></label>
      <label>Cari calon<input type="search" value={cari} onChange={e=>{setCari(e.target.value);setHalaman(0)}} placeholder="Nama, No. PMB, atau prodi"/></label>
    </div>
    <div className={styles.filter}>
      <button type="button" disabled={memuat||!tampil.length} onClick={pilihSemua}>Pilih semua sesuai filter ({tampil.length})</button>
      <button type="button" disabled={!pilihan.size} onClick={()=>setPilihan(new Set())}>Kosongkan pilihan</button>
      <button type="button" className="v2-primary" disabled={memuat||sibuk||!terpilih.length} onClick={()=>void unduh()}>
        Unduh PDF terpilih ({terpilih.length})
      </button>
    </div>
    {galat&&<p className="v2-error" role="alert">{galat}</p>}
    {memuat?<p role="status">Memuat calon KIP…</p>:<>
      <p className="v2-note">{tampil.length} calon sesuai filter · {terpilih.length} dipilih · TA {tahun}/{tahun+1}. NIM dan data orang tua/wali yang belum tersedia disediakan untuk diisi manual setelah dicetak. Surat belum ditandatangani.</p>
      {tampil.length===0?<p>Belum ada calon yang memenuhi syarat surat pada filter ini.</p>:<>
        <table className={styles.tabel}><thead><tr>{['Pilih','No. PMB','Nama calon','Jenis KIP','Prodi pencalonan','NIM'].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
          <tbody>{potongan.map(p=><tr key={p.id}>
            <td data-label="Pilih"><input type="checkbox" aria-label={`Pilih ${p.nama} ${p.nomor}`} checked={pilihan.has(p.id)} onChange={e=>pilih(p.id,e.target.checked)}/></td>
            <td data-label="No. PMB">{p.nomor}</td><td data-label="Nama calon">{p.nama}</td>
            <td data-label="Jenis KIP">{p.jenis_kip==='reguler'?'Reguler':'Aspirasi'}</td>
            <td data-label="Prodi pencalonan">{p.prodi}</td><td data-label="NIM">{p.nim||'Belum terbit'}</td>
          </tr>)}</tbody></table>
        {jumlahHalaman>1&&<div className={styles.navigasi}><span>Halaman {halamanAman+1} dari {jumlahHalaman}</span>
          <button type="button" disabled={halamanAman===0} onClick={()=>setHalaman(halamanAman-1)}>Sebelumnya</button>
          <button type="button" disabled={halamanAman>=jumlahHalaman-1} onClick={()=>setHalaman(halamanAman+1)}>Berikutnya</button>
        </div>}
      </>}
    </>}
  </section>;
}
