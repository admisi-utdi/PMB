'use client';

import {useEffect,useState} from 'react';
import {bacaBerkasTahap3,hapusUnggahanCalon,statusBerkasTahap3,unggahBerkasCalon,type BerkasTahap3 as Berkas,type UnggahanCalon} from '@/lib/berkas-calon';
import type {createPmbClient} from '@/lib/supabase';
import {namaUnduhan} from '@/lib/nama-unduhan';
import styles from './BerkasTahap3.module.css';

type Klien=ReturnType<typeof createPmbClient>;

export function StatusBerkasTahap3({berkas}:{berkas:Berkas}){
 return <>
  <span className={styles.status} data-status={berkas.status}>{statusBerkasTahap3[berkas.status]}</span>
  {berkas.catatan&&<p className={styles.catatan}>{berkas.status==='menunggu'?'Catatan sebelumnya: ':'Catatan Admin: '}{berkas.catatan}</p>}
 </>;
}

async function unduh(db:Klien,berkas:Berkas){
 if(!berkas.berkas_id||!berkas.lokasi_berkas)return;
 let blob:Blob;
 let nama=berkas.nama_asli??berkas.nama;
 if(berkas.lokasi_berkas.includes('/drive/')){
  const {data:{session}}=await db.auth.getSession();
  if(!session)throw Error('Silakan masuk kembali.');
  const response=await fetch(`/api/berkas?id=${encodeURIComponent(berkas.berkas_id)}`,{headers:{Authorization:`Bearer ${session.access_token}`}});
  if(!response.ok)throw Error('Berkas belum dapat diunduh.');
  blob=await response.blob();
  nama=namaUnduhan(response,nama);
 }else{
  const hasil=await db.storage.from('berkas-pmb').download(berkas.lokasi_berkas);
  if(hasil.error)throw Error(hasil.error.message);
  blob=hasil.data;
 }
 const url=URL.createObjectURL(blob);
 const link=document.createElement('a');
 link.href=url;
 link.download=nama;
 link.click();
 setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export function BerkasTahap3Calon({db,id,data,ubahData}:{db:Klien;id:string;data:Berkas[];ubahData:(data:Berkas[])=>void}){
 const [file,setFile]=useState<Record<string,File|undefined>>({});
 const [sibuk,setSibuk]=useState(false),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 if(!data.length)return null;

 async function kirim(berkas:Berkas){
  const terpilih=file[berkas.jenis];
  if(!terpilih||sibuk)return;
  setGalat('');setPesan('');setSibuk(true);
  let unggahan:UnggahanCalon|undefined;
  let tersimpan=false;
  try{
   if(!berkas.format_berkas.includes(terpilih.type))throw Error('Format berkas tidak sesuai.');
   unggahan=await unggahBerkasCalon(db,terpilih,berkas.jenis,id);
   const {error}=await db.rpc('kirim_perbaikan_tahap3_pmb',{p_id:id,p_dokumen:[unggahan]});
   if(error)throw Error(error.message);
   tersimpan=true;
   setFile(sebelum=>({...sebelum,[berkas.jenis]:undefined}));
   ubahData(await bacaBerkasTahap3(db,id));
   setPesan('Berkas dikirim. Admin akan memeriksanya.');
  }catch(e){
   if(!tersimpan&&unggahan)await hapusUnggahanCalon(db,[unggahan]).catch(()=>{});
   setGalat(tersimpan?'Berkas tersimpan. Muat ulang halaman untuk melihat status terbaru.':e instanceof Error?e.message:'Berkas belum dapat dikirim.');
  }finally{setSibuk(false)}
 }

 return <section className={styles.panel} id="berkas-tahap3" aria-label="Pemeriksaan berkas Tahap 3">
  <h2>Pemeriksaan berkas Tahap 3</h2>
  {galat&&<p className="v2-error" role="alert">{galat}</p>}
  {pesan&&<p className="v2-success" role="status">{pesan}</p>}
  <div className={styles.grid}>{data.map(berkas=>{
   const dapatUnggah=berkas.status==='perbaiki'||berkas.status==='belum_unggah';
   return <article className={styles.item} key={berkas.jenis}>
    <h3>{berkas.nama}</h3>
    <StatusBerkasTahap3 berkas={berkas}/>
    {dapatUnggah&&<div className={styles.isian}>
     <label>{berkas.status==='perbaiki'?'Berkas pengganti':'Unggah berkas'} · {berkas.nama}
      <input key={berkas.revisi??berkas.jenis} type="file" accept={berkas.format_berkas.join(',')} disabled={sibuk}
       onChange={e=>setFile(sebelum=>({...sebelum,[berkas.jenis]:e.target.files?.[0]}))}/>
     </label>
     <small>{berkas.keterangan} Maksimal 6 MB.</small>
     <button type="button" disabled={sibuk||!file[berkas.jenis]} onClick={()=>void kirim(berkas)}>
      {berkas.status==='perbaiki'?'Kirim perbaikan':'Kirim berkas'}
     </button>
    </div>}
   </article>;
  })}</div>
 </section>;
}

export function BerkasTahap3Admin({db,id,onChange}:{db:Klien;id:string;onChange:()=>void}){
 const [data,setData]=useState<Berkas[]>([]);
 const [catatan,setCatatan]=useState<Record<string,string>>({});
 const [sibuk,setSibuk]=useState(false),[muat,setMuat]=useState(true),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 useEffect(()=>{
  let hidup=true;
  void bacaBerkasTahap3(db,id).then(rows=>{if(hidup)setData(rows)})
   .catch(e=>{if(hidup)setGalat(e.message)})
   .finally(()=>{if(hidup)setMuat(false)});
  return()=>{hidup=false};
 },[db,id]);

 async function aksi(fn:()=>Promise<void>){
  setSibuk(true);setGalat('');setPesan('');
  try{await fn()}
  catch(e){setGalat(e instanceof Error?e.message:'Tindakan belum berhasil.')}
  finally{setSibuk(false)}
 }
 async function periksa(berkas:Berkas,status:'sesuai'|'perbaiki'){
  await aksi(async()=>{
   const {error}=await db.rpc('periksa_berkas_tahap3_pmb',{
    p_id:id,p_berkas:berkas.berkas_id,p_revisi:berkas.revisi,p_status:status,
    p_catatan:catatan[berkas.jenis]?.trim()??'',
   });
   if(error){
    if(error.message.includes('Berkas sudah berubah'))setData(await bacaBerkasTahap3(db,id));
    throw Error(error.message);
   }
   onChange();
   setData(await bacaBerkasTahap3(db,id));
   setCatatan(sebelum=>({...sebelum,[berkas.jenis]:''}));
   setPesan(status==='sesuai'?'Berkas ditandai sesuai.':'Catatan perbaikan tersedia di akun calon.');
  });
 }
 return <div className={styles.panel}>
  {muat&&<p>Memuat berkas…</p>}
  {galat&&<p role="alert" className="v2-error">{galat}</p>}
  {pesan&&<p role="status" className="v2-success">{pesan}</p>}
  <div className={`${styles.grid} ${styles.pemeriksaan}`}>{data.map(berkas=><article className={styles.item} key={berkas.jenis} aria-label={berkas.nama}>
   <h3>{berkas.nama}</h3>
   <div className={styles.statusPemeriksaan}><StatusBerkasTahap3 berkas={berkas}/></div>
   {berkas.berkas_id&&<>
    <p className={styles.nama}>{berkas.nama_asli}</p>
    <button type="button" className={styles.unduh} disabled={sibuk} onClick={()=>void aksi(()=>unduh(db,berkas))}>Unduh berkas</button>
    <label className={styles.isianCatatan}>Catatan untuk calon
     <textarea aria-label={`Catatan untuk calon · ${berkas.nama}`} value={catatan[berkas.jenis]??''} maxLength={1000} rows={3} disabled={sibuk}
      onChange={e=>setCatatan(sebelum=>({...sebelum,[berkas.jenis]:e.target.value}))}/>
    </label>
    <div className={`v2-toolbar ${styles.aksiPemeriksaan}`}>
     <button type="button" disabled={sibuk||(catatan[berkas.jenis]?.trim().length??0)<3}
      onClick={()=>void periksa(berkas,'perbaiki')}>Minta perbaikan</button>
     <button type="button" className="v2-primary" disabled={sibuk}
      onClick={()=>void periksa(berkas,'sesuai')}>Tandai sesuai</button>
    </div>
   </>}
  </article>)}</div>
 </div>;
}
