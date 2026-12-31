'use client';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {useAkunPortal} from './PortalShell';
import {useOrbitBusy} from './OrbitDot';
import {useToast} from './Toast';
import {unggahBerkasCalon,hapusUnggahanCalon,type UnggahanCalon} from '@/lib/berkas-calon';
import {pdfPernyataanKip,labelSuratKip,type DokumenKipCalon,type JenisSuratKip} from '@/lib/pdf-pernyataan-kip';
import {CircleCheck,Clock3,Download,Eye,FileWarning,Upload} from 'lucide-react';
import {MenuAksi} from './MenuAksi';
import styles from './LampiranSkKip.module.css';

const jenis:JenisSuratKip[]=['tidak_mundur','mahasiswa','orang_tua'];
const status=(c:DokumenKipCalon,j:JenisSuratKip)=>c[`status_${j}`]||'belum';

export function DokumenPernyataanKipCalon(){
 const db=useMemo(()=>createPmbClient(),[]),akun=useAkunPortal(),toast=useToast();
 const [data,setData]=useState<DokumenKipCalon[]>([]),[muat,setMuat]=useState(true),[galat,setGalat]=useState('');
 const [versi,setVersi]=useState(0),[file,setFile]=useState<Record<string,File|null>>({});
 const [sibuk,setSibuk]=useOrbitBusy('Memproses dokumen KIP…');
 const baca=useCallback(async()=>{if(!akun)return;setMuat(true);setGalat('');
  try{const {data:daftar,error}=await db.from('pendaftaran').select('id').eq('pengguna_id',akun.id).order('dikirim_pada',{ascending:false});
   if(error)throw Error(error.message);const semua:DokumenKipCalon[]=[];
   for(const p of daftar??[]){const hasil=await db.rpc('data_dokumen_pernyataan_kip_pmb',{p_tahun:null,p_id:p.id});
    if(hasil.error)throw Error(hasil.error.message);if(Array.isArray(hasil.data))semua.push(...hasil.data as DokumenKipCalon[])}
   setData(semua);
  }catch(e){setGalat(e instanceof Error?e.message:'Data dokumen belum dapat dibuka.')}finally{setMuat(false)}
 },[akun,db]);
 useEffect(()=>{void baca()},[baca,versi]);
 async function unduh(c:DokumenKipCalon,j:JenisSuratKip){setSibuk(true);setGalat('');try{
  const bytes=await pdfPernyataanKip([c],j),url=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:'application/pdf'}));
  const a=document.createElement('a');a.href=url;a.download=`Surat_KIP_${j}_${c.nomor}.pdf`;document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60_000);toast('sukses',`${labelSuratKip[j]} diunduh.`);
 }catch(e){setGalat(e instanceof Error?e.message:'Surat belum dapat diunduh.')}finally{setSibuk(false)}}
 async function unduhUnggahan(c:DokumenKipCalon,j:JenisSuratKip){const id=c[`id_${j}`];if(!id)return;
  setSibuk(true);setGalat('');try{const {data:{session}}=await db.auth.getSession();if(!session)throw Error('Sesi berakhir.');
   const res=await fetch('/api/kip/surat/berkas?id='+encodeURIComponent(id),{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store'});
   if(!res.ok)throw Error('Surat belum dapat diunduh.');const url=URL.createObjectURL(await res.blob());
   const a=document.createElement('a');a.href=url;a.download=`Surat_KIP_${j}_ditandatangani_${c.nomor}.pdf`;document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(url),60_000);
  }catch(e){setGalat(e instanceof Error?e.message:'Surat belum dapat diunduh.')}finally{setSibuk(false)}
 }
 async function kirim(c:DokumenKipCalon,j:JenisSuratKip){const key=c.id+j,berkas=file[key];if(!berkas)return;
  if(berkas.type!=='application/pdf'||berkas.size<1||berkas.size>6291456){setGalat('Pilih PDF berukuran maksimal 6 MB.');return}
  setSibuk(true);setGalat('');let unggahan:UnggahanCalon|null=null,tersimpan=false;
  try{unggahan=await unggahBerkasCalon(db,berkas,'surat_kip_'+j,c.id);
   const {error}=await db.rpc('kirim_dokumen_pernyataan_kip_pmb',{p_id:c.id,p_jenis:j,p_lokasi:unggahan.lokasi,p_nama:unggahan.nama});
   if(error)throw Error(error.message);tersimpan=true;setFile(v=>({...v,[key]:null}));setVersi(v=>v+1);toast('sukses','Surat terkirim dan menunggu pemeriksaan Admin.');
  }catch(e){setGalat(e instanceof Error?e.message:'Surat belum dapat dikirim.');if(!tersimpan&&unggahan)await hapusUnggahanCalon(db,[unggahan]).catch(()=>{})}
  finally{setSibuk(false)}
 }
 return <main className="v2-main"><h1>Dokumen KIP</h1><section className="v2-panel">
  <p>Setelah NIM terbit, unduh ketiga surat yang telah terisi, lengkapi bagian yang masih kosong, tandatangani, lalu unggah kembali sebagai PDF. Admin akan memeriksanya.</p>
  <button type="button" disabled={muat||sibuk} onClick={()=>setVersi(v=>v+1)}>Muat ulang status</button>
  {galat&&<p className="v2-error" role="alert">{galat}</p>}
  {muat?<p role="status">Memuat dokumen KIP…</p>:!data.length?<p>Dokumen ini tersedia setelah Anda ditetapkan sebagai penerima KIP, diterima di PMB, dan mendapat NIM.</p>:
   data.map(c=><div key={c.id}><h2>{c.nama} · {c.nim}</h2><p>{c.prodi} · KIP {c.jenis_kip}</p>
    {jenis.every(j=>status(c,j)==='sesuai')&&<p className="v2-success" role="status">Ketiga surat telah diverifikasi dan dinyatakan sesuai oleh Admin.</p>}
    <div className={styles.gridSurat}>{jenis.map(j=>{const s=status(c,j),key=c.id+j;
     const ikon=s==='sesuai'?CircleCheck:s==='menunggu'?Clock3:s==='perbaiki'?FileWarning:Upload;
     const Ikon=ikon;
     const statusTeks=s==='belum'?'Belum diunggah':s==='menunggu'?'Sudah diunggah · Menunggu pemeriksaan':s==='perbaiki'?'Sudah diunggah · Perlu perbaikan':'Sudah diunggah · Sesuai';
     return <article key={j} data-status={s}>
     <h3>{labelSuratKip[j]}</h3><p className={styles.statusSurat}><Ikon size={16} strokeWidth={2} aria-hidden="true"/><strong>{statusTeks}</strong></p>
     {c[`catatan_${j}`]&&<p>Catatan Admin: {c[`catatan_${j}`]}</p>}
     {s==='sesuai'?<MenuAksi label={'Lihat surat '+labelSuratKip[j]} items={[
      {label:'Unduh PDF terisi',icon:Download,onSelect:()=>void unduh(c,j),disabled:sibuk},
      {label:'Unduh surat yang disetujui',icon:Eye,onSelect:()=>void unduhUnggahan(c,j),disabled:sibuk},
     ]}/>:<button type="button" disabled={sibuk} onClick={()=>void unduh(c,j)}>Unduh PDF terisi</button>}
     {s!=='sesuai'&&<><label className={styles.unggahLabel}>Unggah PDF yang telah ditandatangani<input type="file" accept="application/pdf,.pdf" disabled={sibuk}
      onChange={e=>setFile(v=>({...v,[key]:e.target.files?.[0]??null}))}/></label>
      <button type="button" className="v2-primary" disabled={sibuk||!file[key]} onClick={()=>void kirim(c,j)}>{s==='perbaiki'?'Unggah perbaikan':'Kirim surat'}</button></>}
    </article>})}</div></div>)}
 </section></main>
}
