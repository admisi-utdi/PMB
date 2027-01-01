'use client';
import {useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {Check,Clock3,Eye,FileWarning,Minus} from 'lucide-react';
import {createPmbClient} from '@/lib/supabase';
import styles from './RplCandidateForm.module.css';
import viewer from './RplAsesmenKaprodi.module.css';

export type FileRpl={id:string;jenis:string;kategori:string;nama:string;versi:number;url?:string;status:string;catatan:string|null};
export type BarisBerkas={kode:string;nama:string;wajib?:boolean;berkas?:FileRpl};
export function RplTabelBerkas({baris,tindakan}:{baris:BarisBerkas[];tindakan:(r:BarisBerkas)=>ReactNode}){
 const db=useMemo(createPmbClient,[]);
 const dialog=useRef<HTMLDialogElement>(null);
 const [pilih,setPilih]=useState<FileRpl|null>(null),[src,setSrc]=useState(''),[mime,setMime]=useState(''),[galat,setGalat]=useState('');
 useEffect(()=>{
  if(!pilih)return;
  const ctrl=new AbortController();let url='';
  async function baca(file:FileRpl){
   const {data:{session}}=await db.auth.getSession();
   if(!session)throw Error();
   const res=await fetch(file.url??('/api/rpl/berkas?id='+encodeURIComponent(file.id)),{signal:ctrl.signal,headers:{Authorization:'Bearer '+session.access_token},cache:'no-store'});
   if(!res.ok)throw Error();
   const blob=await res.blob();
   if(ctrl.signal.aborted)return;
   url=URL.createObjectURL(blob);setMime(blob.type);setSrc(url);
  }
  void baca(pilih).catch(()=>{if(!ctrl.signal.aborted)setGalat('Berkas gagal dibuka. Tutup lalu coba lagi.')});
  return ()=>{ctrl.abort();if(url)URL.revokeObjectURL(url)};
 },[db,pilih]);
 return <div className={styles.root}><div className="v2-scroll"><table className={styles.tabelStatus} aria-label="Pemeriksaan berkas RPL">
 <colgroup>{[5,25,18,23,29].map((w,i)=><col key={i} style={{width:w+'%'}}/>)}</colgroup>
 <thead><tr>{['No.','Dokumen','Status','Catatan Admin','Tindakan'].map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
 <tbody>{baris.map(({berkas:b,...r},i)=>{
 const status=b?.status??'belum';
 const Icon=status==='sesuai'||status==='terunggah'?Check:status==='menunggu'?Clock3:status==='perbaiki'?FileWarning:Minus;
 return <tr key={r.kode} data-status={status}><td>{i+1}</td><th scope="row">{r.nama}{r.wajib&&' (wajib)'}{b&&<><small>{b.nama}</small>{b.kategori!=='pendaftaran'&&<small>Versi {b.versi}</small>}</>}</th>
 <td><span className={styles.badgeStatus} data-status={status}><Icon size={16}/>{({terunggah:'Terunggah',sesuai:'Sesuai',menunggu:'Menunggu pemeriksaan',perbaiki:'Perlu perbaikan',belum:'Belum diunggah'} as Record<string,string>)[status]}</span></td>
 <td>{b?.catatan||(status==='sesuai'?'Dokumen dinyatakan sesuai.':'—')}</td><td><div className={styles.aksiStatus}>{b&&<button type="button" onClick={()=>{setSrc('');setGalat('');setPilih(b);dialog.current?.showModal()}}><Eye size={16}/> Lihat</button>}{tindakan({...r,berkas:b})}</div></td></tr>
 })}</tbody></table></div>
 <dialog ref={dialog} className={viewer.pratinjau} aria-label="Pratinjau berkas" onClose={()=>setPilih(null)}>
 <header><strong>{pilih?.nama}</strong><button type="button" onClick={()=>dialog.current?.close()}>Tutup</button></header>
 {pilih&&(galat?<p role="alert">{galat}</p>:!src?<p role="status">Memuat berkas…</p>:<>{mime==='application/pdf'?<iframe title={pilih.nama} src={src}/>:['image/jpeg','image/png'].includes(mime)&&<img src={src} alt={pilih.nama}/>}<a href={src} download={pilih.nama}>Unduh berkas</a></>)}
 </dialog></div>
}

