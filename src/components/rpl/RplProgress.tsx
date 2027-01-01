'use client';
import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {progresRpl,tahapRpl} from '@/lib/rpl/progress';
import {usePembaruanCalon} from '@/components/usePembaruanCalon';
import styles from './RplProgress.module.css';

export function RplProgress({pendaftaranId,biayaLunas,nimAktif,berhenti}:{pendaftaranId:string;biayaLunas:boolean;nimAktif:boolean;berhenti:boolean}){
 const db=useMemo(createPmbClient,[]),refresh=usePembaruanCalon();
 const [data,setData]=useState<{id:string;status:string|null;error:boolean}|null>(null);
 useEffect(()=>{let hidup=true;
  void db.rpc('rpl_daftar_pengajuan').then(({data,error})=>{
   if(hidup)setData({id:pendaftaranId,status:(Array.isArray(data)?data:[]).find(r=>r.pendaftaran_id===pendaftaranId)?.status??null,error:!!error});
  });return()=>{hidup=false};
 },[db,pendaftaranId,refresh]);
 const aktif=data?.id===pendaftaranId?data:null;
 const p=progresRpl(aktif?.status??null,biayaLunas,nimAktif,berhenti);
 return <section className={`calon-progress-shell ${styles.root}`} aria-label="Perkembangan RPL">
  <div className="calon-progress-heading"><strong>Perkembangan RPL · {tahapRpl[p.step-1]}</strong><span aria-live="polite">{aktif?p.status:'Memuat perkembangan RPL…'}</span></div>
  <div className={styles.gulung}><ol className={`calon-progress-track ${styles.track}`} aria-label={`Tahap ${p.step} dari ${tahapRpl.length}`}>
    {tahapRpl.map((label,i)=>{const n=i+1,done=n<p.step||p.complete,current=n===p.step&&!p.complete;
      return <li key={label} className={done?'selesai':current?'aktif':''} aria-current={current?'step':undefined}>
        <span className="calon-progress-number">{n}</span><span className="calon-progress-label">{label}</span></li>})}
  </ol></div>
  <p className={styles.pesan} role="status">{aktif?.error?'Perkembangan RPL belum dapat diperbarui. Muat ulang halaman.':aktif?p.pesan:'Memuat status pengajuan RPL…'}</p>
 </section>;
}

