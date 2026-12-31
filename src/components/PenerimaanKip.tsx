'use client';

import {useToast} from './Toast';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useRef,useState} from 'react';
import type {createPmbClient} from '@/lib/supabase';
import {labelLunasKip,pesanPembiayaanKip} from '@/lib/pembayaran-pmb';
import {ConfirmDialog} from './ConfirmDialog';
import {IdCard,UserRoundCheck} from 'lucide-react';

export type StatusPmbKip={
  id:string|null;nomor:string|null;nama:string|null;prodi_dicalonkan:string|null;
  status_pmb:string|null;hasil_pembiayaan:string|null;revisi:string|null;nim:string|null;
  status_prodi:'cocok'|'berbeda'|'periksa'|'belum';
};
export type KonfirmasiPmbKip=(calon:StatusPmbKip)=>void;

export function AksiPenerimaanKip({calon:c,konfirmasi,ringkas=false}:{calon:StatusPmbKip;konfirmasi:KonfirmasiPmbKip;ringkas?:boolean}){
  if(!c.id||c.hasil_pembiayaan==='tidak_lolos'||c.status_pmb==='ditolak')return null;
  if(c.status_pmb==='diterima')return <div className="kip-lanjut-pmb">
    {ringkas?<span className="kip-status-icon kip-status-pmb" role="img" aria-label="Diterima di PMB" title="Diterima di PMB"><UserRoundCheck size={20} aria-hidden="true"/></span>:<strong>Diterima</strong>}
    {!c.nim&&<Link href={'/admin/nim?pendaftaran_id='+c.id} aria-label={ringkas?'Proses NIM':undefined} title={ringkas?'Proses NIM':undefined}>{ringkas?<IdCard size={19} aria-hidden="true"/>:'Proses NIM'}</Link>}
  </div>;
  if(!c.revisi||!c.prodi_dicalonkan||!['dikirim','diperiksa'].includes(c.status_pmb??''))return null;
  if(c.status_prodi!=='cocok')return <small>{c.status_prodi==='belum'?'Periksa NIK di tab Seleksi':'Tinjau prodi di tab Seleksi'}</small>;
  return <div className="kip-lanjut-pmb">
    <button type="button" className="v2-primary" aria-haspopup="dialog" aria-label={'Terima di PMB · '+c.nama}
      onClick={()=>konfirmasi(c)}>Terima di PMB</button>
  </div>;
}

export function DialogPenerimaanKip({calon,db,prodi,tutup}:{
  calon:StatusPmbKip;db:ReturnType<typeof createPmbClient>;prodi:string;tutup:()=>void;
}){
  const toast=useToast();
  const router=useRouter();
  const memproses=useRef(false);
  const [sibuk,setSibuk]=useState(false);
  const [galat,setGalat]=useState('');
  async function terima(){
    if(memproses.current||!calon.id)return;
    memproses.current=true;
    setSibuk(true);setGalat('');
    try{
      const {error}=await db.rpc('terima_kip_pmb',{p_id:calon.id,p_revisi:calon.revisi,p_prodi:calon.prodi_dicalonkan});
      if(error)throw Error(pesanPembiayaanKip(error.message));
      // Jika browser ditutup, pekerja berkala tetap mengambil antrean dari transaksi PMB.
      const id=calon.id;
      void db.auth.getSession().then(({data:{session}})=>session&&fetch('/api/berkas/rapikan',{
        method:'POST',keepalive:true,headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
        body:JSON.stringify({pendaftaran_id:id})
      })).catch(()=>{});
      toast('sukses','Penerimaan PMB tersimpan.');
      router.push('/admin/nim?pendaftaran_id='+calon.id);
    }catch(e){
      setGalat(e instanceof Error?e.message:'Penerimaan belum dapat diproses. Muat ulang untuk memeriksa status.');
      memproses.current=false;setSibuk(false);
    }
  }
  return <ConfirmDialog open title="Terima calon di PMB?" confirmLabel="Terima di PMB" busy={sibuk}
    description="PMB akan mencatat calon sebagai Diterima. Sistem otomatis menyiapkan surat dan mengirim email. Calon tidak perlu transfer. Periksa nomor di menu NIM sebelum menerbitkannya."
    onCancel={tutup} onConfirm={()=>void terima()}>
    <dl className="kip-konfirmasi">
      <div><dt>Nama calon</dt><dd>{calon.nama}</dd></div>
      <div><dt>No. PMB</dt><dd>{calon.nomor}</dd></div>
      <div><dt>Program studi</dt><dd>{prodi}</dd></div>
      <div><dt>Registrasi</dt><dd>{labelLunasKip}</dd></div>
    </dl>
    {galat&&<p className="v2-error" role="alert">{galat}</p>}
  </ConfirmDialog>;
}
