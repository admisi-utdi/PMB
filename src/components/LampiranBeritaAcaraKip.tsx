'use client';

import {useEffect,useMemo,useState} from 'react';
import type {createPmbClient} from '@/lib/supabase';
import {useOrbitBusy} from './OrbitDot';
import {useToast} from './Toast';
import {xlsxLampiranKip,type LampiranVervalKip} from '@/lib/xlsx-lampiran-kip';
import styles from './BeritaAcaraVervalKip.module.css';

type Klien=ReturnType<typeof createPmbClient>;
type Jenis='reguler'|'aspirasi';
type Akreditasi={kode_prodi:string;nama:string;kategori:'A'|'B'|'C'|'';revisi:string|null};

export function LampiranBeritaAcaraKip({db,tahun,jenis,onAkreditasiTersimpan}:{db:Klien;tahun:number;jenis:Jenis;onAkreditasiTersimpan:()=>void}){
  const toast=useToast();
  const [daftar,setDaftar]=useState<Akreditasi[]>([]);
  const [tersimpan,setTersimpan]=useState<Akreditasi[]>([]);
  const [memuat,setMemuat]=useState(true);
  const [sibuk,setSibuk]=useOrbitBusy('Menyiapkan lampiran Berita Acara Verval…');
  const [galat,setGalat]=useState('');
  const [pesan,setPesan]=useState('');
  const perubahan=useMemo(()=>daftar.filter((item,i)=>item.kategori!==tersimpan[i]?.kategori),[daftar,tersimpan]);

  async function baca(){
    const [prodi,akreditasi]=await Promise.all([
      db.from('program_studi').select('kode,nama').eq('jenjang','S1').order('nama'),
      db.from('akreditasi_prodi_kip_pmb').select('kode_prodi,kategori,revisi').eq('tahun',tahun),
    ]);
    if(prodi.error||akreditasi.error)throw Error(prodi.error?.message||akreditasi.error?.message);
    const peta=new Map((akreditasi.data??[]).map(item=>[item.kode_prodi,item]));
    const baru:Akreditasi[]=(prodi.data??[]).map(p=>({kode_prodi:p.kode,nama:p.nama,
      kategori:(peta.get(p.kode)?.kategori??'') as Akreditasi['kategori'],revisi:peta.get(p.kode)?.revisi??null}));
    setDaftar(baru);setTersimpan(baru);
  }
  useEffect(()=>{
    let hidup=true;
    setMemuat(true);setGalat('');
    void Promise.all([
      db.from('program_studi').select('kode,nama').eq('jenjang','S1').order('nama'),
      db.from('akreditasi_prodi_kip_pmb').select('kode_prodi,kategori,revisi').eq('tahun',tahun),
    ]).then(([prodi,akreditasi])=>{
      if(!hidup)return;
      if(prodi.error||akreditasi.error)throw Error(prodi.error?.message||akreditasi.error?.message);
      const peta=new Map((akreditasi.data??[]).map(item=>[item.kode_prodi,item]));
      const baru:Akreditasi[]=(prodi.data??[]).map(p=>({kode_prodi:p.kode,nama:p.nama,
        kategori:(peta.get(p.kode)?.kategori??'') as Akreditasi['kategori'],revisi:peta.get(p.kode)?.revisi??null}));
      setDaftar(baru);setTersimpan(baru);
    }).catch(error=>{if(hidup)setGalat(error instanceof Error?error.message:'Akreditasi belum dapat dimuat.');})
      .finally(()=>{if(hidup)setMemuat(false)});
    return()=>{hidup=false};
  },[db,tahun]);

  async function simpan(){
    if(sibuk||!perubahan.length||perubahan.some(item=>!item.kategori))return;
    setSibuk(true);setGalat('');setPesan('');
    try{
      const {error}=await db.rpc('simpan_akreditasi_prodi_kip_pmb',{p_tahun:tahun,
        p_data:perubahan.map(({kode_prodi,kategori,revisi})=>({kode_prodi,kategori,revisi}))});
      if(error)throw Error(error.message);
      await baca();
      onAkreditasiTersimpan();
      setPesan('Akreditasi prodi tersimpan untuk TA '+tahun+'/'+(tahun+1)+'.');
      toast('sukses','Akreditasi prodi tersimpan.');
    }catch(error){setGalat(error instanceof Error?error.message:'Akreditasi belum tersimpan.');}
    finally{setSibuk(false);}
  }

  async function unduh(){
    if(sibuk||perubahan.length)return;
    setSibuk(true);setGalat('');setPesan('');
    try{
      const {data,error}=await db.rpc('lampiran_ba_verval_kip_pmb',{p_tahun:tahun,p_jenis:jenis});
      if(error)throw Error(error.message);
      const peserta=(data??[]) as LampiranVervalKip[];
      const tanpaAkreditasi=Array.from(new Set(peserta.filter(c=>c.status==='Ya'&&!c.akreditasi).map(c=>c.prodi||'Prodi belum diketahui')));
      if(tanpaAkreditasi.length)throw Error('Atur akreditasi untuk '+tanpaAkreditasi.join(', ')+' sebelum mengunduh lampiran.');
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
    finally{setSibuk(false);}
  }

  return <section className={styles.bagian} aria-labelledby="judul-lampiran-ba">
    <div className={styles.kepala}>
      <div><h3 id="judul-lampiran-ba">Lampiran peserta</h3>
        <p>Diambil dari semua peserta impor Web KIP berjenis {jenis}, termasuk yang belum mendaftar PMB UTDI. Status “Ya” hanya untuk yang sudah ditetapkan.</p></div>
      <button type="button" className="v2-primary" disabled={sibuk||memuat||perubahan.length>0} onClick={()=>void unduh()}>Unduh lampiran Excel</button>
    </div>
    <details className="v2-prodi"><summary>Pengaturan akreditasi prodi · TA {tahun}/{tahun+1}</summary>
      <p>Isi sekali per prodi. Kategori ini digunakan otomatis pada rekap dan lampiran tahun akademik tersebut.</p>
      {memuat?<p role="status">Memuat akreditasi…</p>:<div className={styles.akreditasiProdi}>
        {daftar.map((item,i)=><label key={item.kode_prodi}>{item.nama}
          <select value={item.kategori} disabled={sibuk} onChange={event=>setDaftar(lama=>lama.map((row,n)=>n===i?
            {...row,kategori:event.target.value as Akreditasi['kategori']}:row))}>
            <option value="" disabled={!!item.revisi}>Belum diatur</option>
            <option value="A">A / Unggul / Internasional</option>
            <option value="B">B / Baik Sekali</option>
            <option value="C">C / Baik</option>
          </select>
        </label>)}
      </div>}
      <div className={styles.aksi}>
        <button type="button" disabled={sibuk||!perubahan.length} onClick={()=>setDaftar(tersimpan)}>Batalkan perubahan</button>
        <button type="button" className="v2-primary" disabled={sibuk||!perubahan.length||perubahan.some(item=>!item.kategori)}
          onClick={()=>void simpan()}>{sibuk?'Menyimpan…':'Simpan akreditasi'}</button>
      </div>
    </details>
    {pesan&&<p className="v2-success" role="status">{pesan}</p>}
    {galat&&<p className="v2-error" role="alert">{galat}</p>}
  </section>;
}

