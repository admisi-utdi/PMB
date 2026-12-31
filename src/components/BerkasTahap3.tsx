'use client';

import {useEffect,useState} from 'react';
import {Check,Eye,FilePenLine} from 'lucide-react';
import {bacaBerkasTahap3,hapusUnggahanCalon,statusBerkasTahap3,unggahBerkasCalon,type BerkasTahap3 as Berkas,type UnggahanCalon} from '@/lib/berkas-calon';
import type {createPmbClient} from '@/lib/supabase';
import {kabarkanPerkembanganCalon} from '@/lib/perkembangan-calon';
import {useToast} from './Toast';
import {aturanBuktiKip,labelSyaratKip,petunjukKip} from '@/lib/panduan-kip';
import {peringkatBerkasKip} from '@/lib/urutan-berkas-kip';
import {useOrbitBusy} from './OrbitDot';
import styles from './BerkasTahap3.module.css';

type Klien=ReturnType<typeof createPmbClient>;

export function StatusBerkasTahap3({berkas}:{berkas:Berkas}){
 return <>
  <span className={styles.status} data-status={berkas.status}>{statusBerkasTahap3[berkas.status]}</span>
  {berkas.status==='sesuai'&&berkas.revisi===null&&<p className={styles.catatan}>Sudah diverifikasi di KIP.</p>}
  {berkas.catatan&&<p className={styles.catatan}>{berkas.status==='menunggu'?'Catatan sebelumnya: ':'Catatan Admin: '}{berkas.catatan}</p>}
 </>;
}

async function ambilBerkas(db:Klien,berkas:Berkas,signal:AbortSignal){
 if(!berkas.berkas_id||!berkas.lokasi_berkas)throw Error('Berkas belum tersedia.');
 if(berkas.lokasi_berkas.includes('/drive/')){
  const {data:{session}}=await db.auth.getSession();
  if(!session)throw Error('Silakan masuk kembali.');
  const response=await fetch(`/api/berkas?id=${encodeURIComponent(berkas.berkas_id)}`,{
   headers:{Authorization:`Bearer ${session.access_token}`},signal,cache:'no-store',
  });
  if(!response.ok)throw Error('Berkas belum dapat dibuka.');
  return response.blob();
 }
 const hasil=await db.storage.from('berkas-pmb').download(berkas.lokasi_berkas,{}, {signal,cache:'no-store'});
 if(hasil.error)throw Error('Berkas belum dapat dibuka.');
 return hasil.data;
}

export async function lihatBerkas(db:Klien,berkas:Berkas){
 const tab=window.open('about:blank','_blank');
 if(!tab)throw Error('Izinkan situs PMB membuka tab baru, lalu klik Lihat berkas lagi.');
 tab.opener=null;
 tab.document.title=berkas.nama;
 tab.document.body.textContent='Memuat berkas…';

 const signal=AbortSignal.timeout(30_000);
 let url:string|undefined;
 try{
  const blob=await ambilBerkas(db,berkas,signal);
  if(tab.closed)return;
  const awal=new Uint8Array(await blob.slice(0,8).arrayBuffer());
  const mime=awal[0]===0xff&&awal[1]===0xd8&&awal[2]===0xff?'image/jpeg':
   awal.length===8&&[137,80,78,71,13,10,26,10].every((nilai,i)=>awal[i]===nilai)?'image/png':
   new TextDecoder().decode(awal.subarray(0,5))==='%PDF-'?'application/pdf':null;
  if(!mime)throw Error('Berkas tidak dapat ditampilkan. Format yang didukung adalah PDF, JPG, dan PNG.');
  url=URL.createObjectURL(blob.slice(0,blob.size,mime));
  tab.location.replace(url);
  const urlPratinjau=url;
  const periksaTab=window.setInterval(()=>{
   if(!tab.closed)return;
   URL.revokeObjectURL(urlPratinjau);
   window.clearInterval(periksaTab);
  },1000);
 }catch(error){
  tab.close();
  if(url)URL.revokeObjectURL(url);
  if(signal.aborted)throw Error('Pemuatan berkas terlalu lama. Silakan coba lagi.');
  throw error;
 }
}

export function BerkasTahap3Calon({db,id,data,ubahData,kip=false,bisaUnggah=true}:{db:Klien;id:string;data:Berkas[];ubahData:(data:Berkas[])=>void;kip?:boolean;bisaUnggah?:boolean}){
 const judul=kip?'Persyaratan berkas Khusus KIP':'Pemeriksaan berkas registrasi';
 const toast=useToast();
 const [file,setFile]=useState<Record<string,File|undefined>>({});
 const [sibuk,setSibuk]=useOrbitBusy(kip?'Menyimpan berkas KIP…':'Menyimpan perbaikan berkas…');
 const [galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 const [galatJenis,setGalatJenis]=useState('');
 useEffect(()=>{
  if(kip||!data.length)return;
  const tujuan=window.location.hash.slice(1);
  if(tujuan!=='berkas-tahap3'&&!data.some(b=>'tahap3-'+b.jenis===tujuan))return;
  const frame=requestAnimationFrame(()=>{
   const target=document.getElementById(tujuan);
   (tujuan==='berkas-tahap3'?target?.querySelector('h2'):target)?.scrollIntoView({block:'center'});
  });
  return()=>cancelAnimationFrame(frame);
 },[kip,id,data.length]);
 if(!data.length)return null;

 async function kirim(berkas:Berkas){
  const terpilih=file[berkas.jenis];
  if(!terpilih||sibuk)return;
  setGalat('');setGalatJenis('');setPesan('');setSibuk(true);
  let unggahan:UnggahanCalon|undefined;
  let tersimpan=false;
  try{
   if(!berkas.format_berkas.includes(terpilih.type))throw Error(kip?'Pilih file PDF. Jika dokumen berupa foto, simpan sebagai PDF terlebih dahulu.':'Format berkas tidak sesuai.');
   if(terpilih.size===0||terpilih.size>6291456)throw Error(terpilih.size===0?'Berkas kosong. Pilih file lain.':'Ukuran berkas melebihi batas 6 MB.');
   unggahan=await unggahBerkasCalon(db,terpilih,berkas.jenis,id);
   const {error}=await db.rpc(kip?'kirim_berkas_pencalonan_kip_pmb':'kirim_perbaikan_tahap3_pmb',{p_id:id,p_dokumen:[unggahan]});
   if(error)throw Error(error.message);
   tersimpan=true;
   if(kip&&berkas.status==='perbaiki'){
    void db.auth.getSession().then(({data:{session}})=>session&&fetch('/api/berkas/rapikan',{
     method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
     body:JSON.stringify({pendaftaran_id:id})
    })).catch(()=>{});
   }
   setFile(sebelum=>({...sebelum,[berkas.jenis]:undefined}));
   ubahData(await bacaBerkasTahap3(db,id,kip));
   toast('sukses',berkas.status==='perbaiki'?'Berkas pengganti berhasil dikirim.':'Berkas berhasil diunggah.');
   kabarkanPerkembanganCalon();
   setPesan(kip&&berkas.status==='perbaiki'?'PDF pengganti sudah tersimpan. Menunggu pemeriksaan ulang Admisi.':'Berkas dikirim. Admin akan memeriksanya.');
  }catch(e){
   const detail=e instanceof Error?e.message:'Berkas belum dapat dikirim.';
   setGalatJenis(berkas.jenis);
   toast(tersimpan?'info':'galat',tersimpan?'Berkas tersimpan. Muat ulang untuk melihat statusnya.':`${berkas.nama}: ${detail}`);
   if(!tersimpan&&unggahan)await hapusUnggahanCalon(db,[unggahan]).catch(()=>{});
   setGalat(tersimpan?'Berkas tersimpan. Muat ulang halaman untuk melihat status terbaru.':`${berkas.nama}: ${detail}`);
  }finally{setSibuk(false)}
 }

 return <section className={styles.panel} id={kip?'berkas-kip':'berkas-tahap3'} aria-label={judul}>
  <h2>{judul}</h2>
  {kip&&bisaUnggah&&<p>PDF yang sesuai dari pendaftaran digunakan kembali. Unggah satu PDF per berkas yang belum tersedia atau perlu perbaikan. {data.some(b=>b.prioritas_kip!=null)&&aturanBuktiKip}</p>}
  {galat&&<p className="v2-error" role="alert">{galat}</p>}
  {pesan&&<p className="v2-success" role="status">{pesan}</p>}
  <div className={styles.grid}>{data.map(berkas=>{
   const dapatUnggah=bisaUnggah&&(berkas.status==='perbaiki'||berkas.status==='belum_unggah');
   const pilihan=file[berkas.jenis];
   const bukanPdf=kip&&!!pilihan&&pilihan.type!=='application/pdf';
   const ukuranSalah=!!pilihan&&(pilihan.size===0||pilihan.size>6291456);
   return <article id={kip?berkas.jenis:'tahap3-'+berkas.jenis} className={kip?`${styles.item} ${styles.kartuKip}`:styles.item} key={berkas.jenis}>
    <h3>{berkas.nama}</h3>
    {kip&&<p className={styles.catatan}>{labelSyaratKip(berkas)}</p>}
    <div><StatusBerkasTahap3 berkas={berkas}/></div>
    {dapatUnggah&&<div className={styles.isian}>
     <label>{berkas.status==='perbaiki'?'Berkas pengganti':'Unggah berkas'}<span className={kip?'pmb-sr-only':undefined}> · {berkas.nama}</span>
      <input key={berkas.revisi??berkas.jenis} type="file" accept={kip?'application/pdf':berkas.format_berkas.join(',')} disabled={sibuk}
       aria-invalid={bukanPdf||ukuranSalah||undefined} aria-describedby={`petunjuk-${berkas.jenis}`}
       onChange={e=>{setGalatJenis('');setGalat('');setFile(sebelum=>({...sebelum,[berkas.jenis]:e.target.files?.[0]}))}}/>
     </label>
     <small id={`petunjuk-${berkas.jenis}`}>{kip?petunjukKip(berkas):berkas.keterangan} {kip?'PDF saja, maksimal 6 MB.':'Maksimal 6 MB.'}
      {kip&&berkas.status==='perbaiki'&&<strong> PDF baru akan menggantikan berkas lama setelah berhasil disimpan.</strong>}
      {bukanPdf&&<span role="alert" className={styles.salahFormat}>Pilih file PDF. Jika dokumen berupa foto, simpan sebagai PDF terlebih dahulu.</span>}
      {ukuranSalah&&<span role="alert" className={styles.salahFormat}>{pilihan?.size===0?'Berkas kosong. Pilih file lain.':'Ukuran berkas melebihi batas 6 MB.'}</span>}
      {galatJenis===berkas.jenis&&galat&&!bukanPdf&&!ukuranSalah&&<span role="alert" className={styles.salahFormat}>{galat}</span>}
     </small>
     <button className="v2-primary" type="button" disabled={sibuk||!pilihan||bukanPdf||ukuranSalah} onClick={()=>void kirim(berkas)}>
      {berkas.status==='perbaiki'?'Kirim perbaikan':'Kirim berkas'}
     </button>
    </div>}
   </article>;
  })}</div>
 </section>;
}

export function BerkasTahap3Admin({db,id,onChange,kip=false,bisaPeriksa=true}:{db:Klien;id:string;onChange:()=>void;kip?:boolean;bisaPeriksa?:boolean}){
 const toast=useToast();
 const [data,setData]=useState<Berkas[]>([]);
 const [catatan,setCatatan]=useState<Record<string,string>>({});
 const [sibuk,setSibuk]=useState(false),[muat,setMuat]=useState(true),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 useEffect(()=>{
  let hidup=true;
  void bacaBerkasTahap3(db,id,kip).then(rows=>{if(hidup)setData(rows)})
   .catch(e=>{if(hidup)setGalat(e.message)})
   .finally(()=>{if(hidup)setMuat(false)});
  return()=>{hidup=false};
 },[db,id,kip]);

 async function aksi(fn:()=>Promise<void>){
  setSibuk(true);setGalat('');setPesan('');
  try{await fn()}
  catch(e){
   setGalat(e instanceof Error?e.message:'Tindakan belum berhasil.');
   toast('galat','Periksa pesan pada bagian berkas.');
  }
  finally{setSibuk(false)}
 }
 async function periksa(berkas:Berkas,status:'sesuai'|'perbaiki'){
  await aksi(async()=>{
   const {error}=await db.rpc(kip?'periksa_berkas_pencalonan_kip_pmb':'periksa_berkas_tahap3_pmb',{
    p_id:id,p_berkas:berkas.berkas_id,p_revisi:berkas.revisi,p_status:status,
    p_catatan:catatan[berkas.jenis]?.trim()??'',
   });
   if(error){
    if(error.message.includes('Berkas sudah berubah'))setData(await bacaBerkasTahap3(db,id,kip));
    throw Error(error.message);
   }
   if(status==='perbaiki')void db.auth.getSession().then(({data:{session}})=>session&&fetch('/api/berkas/rapikan',{
    method:'POST',keepalive:true,headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
    body:JSON.stringify({pendaftaran_id:id}),
   })).catch(()=>{});
   onChange();
   setData(await bacaBerkasTahap3(db,id,kip));
   setCatatan(sebelum=>({...sebelum,[berkas.jenis]:''}));
   setPesan(status==='sesuai'?'Berkas ditandai sesuai.':'Catatan perbaikan tersedia di Beranda calon. Email masuk antrean pengiriman.');
   toast('sukses',status==='sesuai'?'Hasil pemeriksaan berkas disimpan.':'Permintaan perbaikan berkas disimpan.');
  });
 }
 return <div className={styles.panel}>
  {muat&&<p>Memuat berkas…</p>}
  {galat&&<p role="alert" className="v2-error">{galat}</p>}
  {pesan&&<p role="status" className="v2-success">{pesan}</p>}
  <div className={`${styles.grid} ${styles.pemeriksaan}`}>{(kip?[...data].sort((a,b)=>peringkatBerkasKip(a.jenis)-peringkatBerkasKip(b.jenis)):data).map(berkas=><article className={styles.item} key={berkas.jenis} aria-label={berkas.nama}>
   <h3>{berkas.nama}</h3>
   <div className={styles.statusPemeriksaan}>
    <StatusBerkasTahap3 berkas={berkas}/>
    {berkas.berkas_id&&<p className={styles.nama}>{berkas.nama_asli}</p>}
   </div>
   {berkas.berkas_id&&<>
    {bisaPeriksa&&berkas.revisi!==null&&berkas.status!=='perbaiki'&&<textarea className={styles.isianCatatan} placeholder="Catatan untuk calon"
     aria-label={`Catatan untuk calon · ${berkas.nama}`} value={catatan[berkas.jenis]??''} maxLength={1000} rows={1} disabled={sibuk}
     onChange={e=>setCatatan(sebelum=>({...sebelum,[berkas.jenis]:e.target.value}))}/>}
    <div className={styles.aksiPemeriksaan} role="group" aria-label={`Tindakan berkas · ${berkas.nama}`}>
     <button type="button" disabled={sibuk} title="Lihat berkas di tab baru"
      aria-label={`Lihat berkas ${berkas.nama} di tab baru`} onClick={()=>void aksi(()=>lihatBerkas(db,berkas))}>
      <Eye size={18} aria-hidden="true"/>
     </button>
     {bisaPeriksa&&berkas.revisi!==null&&<>
      <button type="button" disabled={sibuk||berkas.status==='perbaiki'||(catatan[berkas.jenis]?.trim().length??0)<3}
       title="Minta perbaikan (isi catatan minimal 3 karakter)" aria-label={`Minta perbaikan · ${berkas.nama}`}
       onClick={()=>void periksa(berkas,'perbaiki')}>
       <FilePenLine size={18} aria-hidden="true"/>
      </button>
      <button type="button" className={berkas.status==='sesuai'?undefined:'v2-primary'}
       title={berkas.status==='sesuai'?'Sudah sesuai':berkas.status==='perbaiki'?'Menunggu calon mengunggah perbaikan':'Tandai sesuai'} aria-label={`Tandai sesuai · ${berkas.nama}`}
       disabled={sibuk||berkas.status!=='menunggu'} onClick={()=>void periksa(berkas,'sesuai')}>
       <Check size={19} strokeWidth={2.5} aria-hidden="true"/>
      </button>
     </>}
    </div>
   </>}
  </article>)}</div>
 </div>;
}
