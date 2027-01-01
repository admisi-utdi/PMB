'use client';

import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import type {RplTranscriptData} from '@/lib/rpl/transcript';
import styles from './RplAsesmenKaprodi.module.css';
import kontrol from './RplKontrol.module.css';

const keputusan={transfer:'Transfer SKS',perolehan:'Perolehan SKS'} as const;
const formatIpk=new Intl.NumberFormat('id-ID',{minimumFractionDigits:2,maximumFractionDigits:2});
type HasilBaca=Omit<RplTranscriptData,'diterbitkanPada'>;

export function RplHasilBaca({id,identitas=false}:{id:string;identitas?:boolean}) {
  const db=useMemo(createPmbClient,[]);
  const [data,setData]=useState<HasilBaca|null>(null);
  const [galat,setGalat]=useState('');
  const [cari,setCari]=useState('');
  const [diakuiSaja,setDiakuiSaja]=useState(false);
  const [halaman,setHalaman]=useState(1);
  useEffect(()=>{
    let aktif=true;
    void db.rpc('rpl_data_transkrip',{p_asesmen:id}).then(({data,error})=>{
      if(!aktif)return;
      if(error||!data){setGalat('Hasil belum tersedia untuk akun ini.');return;}
      setData(data as HasilBaca);
    });
    return ()=>{aktif=false};
  },[db,id]);

  if(galat)return <p role="alert" className="v2-error">{galat}</p>;
  if(!data)return <p role="status">Memuat hasil asesmen…</p>;
  const ringkasan=data.mataKuliah.reduce((r,mk)=>{
    if(!mk.jenis)return r;
    r.sks+=mk.sks;
    if(mk.bobot!==null){r.sksBernilai+=mk.sks;r.angka+=Math.round(mk.bobot*100)*mk.sks;}
    return r;
  },{sks:0,sksBernilai:0,angka:0});
  const mkTersaring=data.mataKuliah.filter(mk=>(!diakuiSaja||!!mk.jenis)&&
    (mk.kode+' '+mk.nama+(mk.bukti?' '+mk.bukti:'')).toLowerCase().includes(cari.trim().toLowerCase()));
  const total=Math.max(1,Math.ceil(mkTersaring.length/10)),aktif=Math.min(halaman,total),awal=(aktif-1)*10;
  const status=data.statusHasil==='disetujui'?'Sudah disetujui calon':
    data.statusHasil==='ditinjau_ulang'?'Dalam peninjauan ulang':
    data.statusHasil==='selesai'?'Sementara · belum disampaikan kepada calon':'Sementara · menunggu persetujuan calon';
  return <div className={kontrol.bagian}>
    {identitas&&<p><strong>{data.namaCalon}</strong> · No. PMB {data.nomorPendaftaran} · {data.prodi} · {data.periode}</p>}
    <p><strong>Versi {data.versi}</strong> · {status}</p>
    <dl className={styles.ringkasan}>
      <div><dt>SKS diakui</dt><dd>{ringkasan.sks} SKS</dd></div>
      <div><dt>SKS masih harus diambil</dt><dd>{data.sksDasar-ringkasan.sks} SKS</dd></div>
      <div><dt>IPK konversi</dt><dd>{ringkasan.sksBernilai?formatIpk.format(Math.round(ringkasan.angka/ringkasan.sksBernilai)/100):'—'}</dd></div>
    </dl>
    <div className={kontrol.formSatuBaris}>
      <label>Cari mata kuliah <input type="search" value={cari} onChange={e=>{setCari(e.target.value);setHalaman(1)}}/></label>
      <button type="button" aria-pressed={diakuiSaja}
        onClick={()=>{setDiakuiSaja(!diakuiSaja);setHalaman(1)}}>{diakuiSaja?'Tampilkan semua MK':'Tampilkan MK diakui'}</button>
    </div>
    <div className="v2-scroll"><table className={`portal-responsive-table ${kontrol.tabel} ${styles.hasilBaca}`}>
      <thead><tr><th scope="col">No.</th><th scope="col">Mata kuliah tujuan</th><th scope="col" className={styles.sksBaca}>SKS</th>
        <th scope="col">Mata kuliah asal / bukti</th><th scope="col">Keputusan</th><th scope="col" className={styles.nilaiBaca}>Nilai</th><th scope="col">Catatan</th></tr></thead>
      <tbody>{!mkTersaring.length&&<tr><td colSpan={7}>Mata kuliah tidak ditemukan.</td></tr>}
        {mkTersaring.slice(awal,awal+10).map((mk,i)=><tr key={mk.kode}>
          <td data-label="No.">{awal+i+1}</td>
          <th scope="row" data-label="Mata kuliah tujuan"><small className={styles.kode}>{mk.kode}</small>{mk.nama}</th>
          <td data-label="SKS">{mk.sks}</td>
          <td data-label="Mata kuliah asal / bukti">{mk.bukti||'—'}{mk.sksLama!=null&&<small className={styles.kode}>{mk.sksLama} SKS asal</small>}</td>
          <td data-label="Keputusan">{mk.jenis?keputusan[mk.jenis]:'Tidak tersetarakan'}</td>
          <td data-label="Nilai">{mk.nilai||'—'}</td><td data-label="Catatan">{mk.catatan||'—'}</td>
        </tr>)}</tbody>
    </table></div>
    {total>1&&<div className={kontrol.navigasi}>
      <span>{mkTersaring.length} mata kuliah · Halaman {aktif} dari {total}</span>
      <div className={kontrol.aksi}><button type="button" disabled={aktif<=1} onClick={()=>setHalaman(aktif-1)}>Sebelumnya</button>
        <button type="button" disabled={aktif>=total} onClick={()=>setHalaman(aktif+1)}>Berikutnya</button></div>
    </div>}
  </div>;
}
