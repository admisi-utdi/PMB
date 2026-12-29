'use client';
import {registrasiTerverifikasi} from '@/lib/pembayaran-pmb';

import {useEffect,useMemo,useState} from 'react';
import {usePathname} from 'next/navigation';
import {createPmbClient} from '@/lib/supabase';
import {useAkunPortal} from './PortalShell';
import {PERKEMBANGAN_CALON_BERUBAH} from '@/lib/perkembangan-calon';
import {bacaBerkasTahap3} from '@/lib/berkas-calon';
import {menggunakanProgresKip,progresKip,tahapKip,type SeleksiKipCalon} from '@/lib/progres-kip';

const tahapReguler=['Daftar','Bayar pendaftaran','Pemeriksaan','Diterima','Bayar registrasi','Aktivasi NIM'];
type Progress={step:number;complete:boolean;status:string;pesan?:string};

export function CalonProgress(){
 const akun=useAkunPortal(),path=usePathname(),db=useMemo(()=>createPmbClient(),[]);
 const [progress,setProgress]=useState<Progress|null>(null),[error,setError]=useState(false);
 const [versi,setVersi]=useState(0);
 useEffect(()=>{
  const perbarui=()=>setVersi(n=>n+1);
  window.addEventListener(PERKEMBANGAN_CALON_BERUBAH,perbarui);
  window.addEventListener('focus',perbarui);
  return()=>{
   window.removeEventListener(PERKEMBANGAN_CALON_BERUBAH,perbarui);
   window.removeEventListener('focus',perbarui);
  };
 },[]);
 useEffect(()=>{if(!akun?.id)return;let active=true;setError(false);void (async()=>{
  const {data:rows,error:registrationError}=await db.from('pendaftaran').select('id,status,mundur_pada,rincian_biaya,hasil_pembiayaan').eq('pengguna_id',akun.id).order('dikirim_pada',{ascending:false}).limit(1);
  if(registrationError)throw registrationError;
  const registration=rows?.[0];
  if(!registration){if(active)setProgress({step:1,complete:false,status:'Belum mendaftar'});return}
  const kip=menggunakanProgresKip(registration);
  const cekSeleksi=kip&&registration.hasil_pembiayaan==='menunggu'&&!registration.mundur_pada&&
   registration.status!=='ditolak'&&registration.rincian_biaya?.verifikasi_tarif_kip!=='menunggu';
  const [bills,letter,nim,seleksi]=await Promise.all([
   db.from('tagihan').select('jenis,urutan,nominal,status,pembayar').eq('pendaftaran_id',registration.id).in('jenis',['pendaftaran','kuliah_pertama','ipi']),
   kip?null:db.from('surat_penerimaan_pmb').select('id_drive').eq('pendaftaran_id',registration.id).maybeSingle(),
   db.rpc('status_nim_pmb',{p_pendaftaran:registration.id}),
   cekSeleksi?db.rpc('status_seleksi_kip_calon_pmb'):null
  ]);
  if(!active)return;
  const galat=bills.error??letter?.error??nim.error??seleksi?.error;
  if(galat)throw galat;
  const daftar=(bills.data??[]).filter(b=>b.jenis==='pendaftaran'&&Number(b.nominal)>0);
  const biayaDaftar=daftar.reduce((sum,b)=>sum+Number(b.nominal),0)||Number((registration.rincian_biaya as {biaya_daftar?:number}|null)?.biaya_daftar??0);
  const daftarLunas=biayaDaftar===0||daftar.length>0&&daftar.every(b=>b.status==='lunas');
  if(kip){
   const hasil:SeleksiKipCalon|null=seleksi?.data??null;
   const berkas=hasil?.id===registration.id&&hasil?.dicalonkan&&hasil.bisa_unggah
    ?await bacaBerkasTahap3(db,registration.id,true):[];
   if(active)setProgress(progresKip(registration,daftarLunas,nim.data?.[0],hasil,berkas));
   return;
  }
  const registrasiLunas=registration.status==='diterima'&&registrasiTerverifikasi(registration,bills.data??[]);
  const stop=!!registration.mundur_pada||registration.status==='ditolak';
  const complete=!stop&&!!nim.data?.[0]?.aktif;
  const step=stop?3:complete||registrasiLunas?6:registration.status==='diterima'&&(!!letter?.data?.id_drive||!!nim.data?.[0]?.terbit)?5:registration.status==='diterima'?4:daftarLunas?3:2;
  if(active)setProgress({step,complete,status:stop?registration.mundur_pada?'Mengundurkan diri':'Tidak diterima':complete?'Selesai':`Tahap ${step} dari 6`});
 })().catch(()=>{if(active)setError(true)});return()=>{active=false}},[akun?.id,db,path,versi]);
 if(error)return <div className="calon-progress-shell" role="status">Perkembangan pendaftaran belum dapat dimuat. Buka Beranda untuk melihat status terbaru.</div>;
 if(!progress)return <div className="calon-progress-shell" role="status">Memuat perkembangan pendaftaran…</div>;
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
