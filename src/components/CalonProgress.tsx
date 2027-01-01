'use client';

import {tahapKip} from '@/lib/progres-kip';
import {useInfoCalon} from './PemberitahuanCalon';
import {RplProgress} from './rpl/RplProgress';

const tahapReguler=['Daftar','Bayar pendaftaran','Pemeriksaan','Diterima','Bayar registrasi','Aktivasi NIM'];
type Progress={step:number;complete:boolean;status:string;pesan?:string};

export function CalonProgress(){
 const info=useInfoCalon();
 const error=info.galat,progress:Progress|null=info.progress;
 if(error)return <div className="calon-progress-shell" role="status">Perkembangan pendaftaran belum dapat dimuat. Buka Beranda untuk melihat status terbaru.</div>;
 if(!progress)return <div className="calon-progress-shell" role="status">Memuat perkembangan pendaftaran…</div>;
 if((info.p?.rincian_biaya as {jalur?:string}|null)?.jalur==='rpl'&&info.p&&info.ringkasan)
  return <RplProgress pendaftaranId={info.p.id} biayaLunas={info.ringkasan.biayaDaftarLunas}
   nimAktif={info.ringkasan.nimAktif} berhenti={!!info.p.mundur_pada||info.p.status==='ditolak'}/>;
 const kip=!!progress.pesan;
 const stages=kip?tahapKip:tahapReguler;
 const judul=kip?'Perkembangan KIP Kuliah':'Perkembangan pendaftaran';
 return <section className={kip?'calon-progress-shell progres-kip':'calon-progress-shell'} aria-label={judul}>
  <div className="calon-progress-heading">
   <strong>{judul}</strong>
   {kip&&<strong className="progres-kip-ringkas">KIP · {progress.complete?'NIM aktif':stages[progress.step-1]}</strong>}
   <span aria-live="polite">{progress.status}</span>
  </div>
  <ol className="calon-progress-track" aria-label={`Tahap ${progress.step} dari ${stages.length}`}>
   {stages.map((label,index)=>{const number=index+1,done=number<progress.step||number===stages.length&&progress.complete,current=number===progress.step&&!progress.complete;
    return <li key={label} className={done?'selesai':current?'aktif':''} aria-current={current?'step':undefined}><span className="calon-progress-number">{number}</span><span className="calon-progress-label">{number===stages.length&&progress.complete?'NIM aktif':label}</span></li>})}
  </ol>
  {kip&&<div className="progres-kip-pesan" role="status">{progress.pesan}</div>}
 </section>;
}

