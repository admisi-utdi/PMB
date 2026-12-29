'use client';

import {useEffect,useId,useRef,useState,type MouseEvent} from 'react';
import {Check,Copy,Mail,MessageCircle,UserRound,X} from 'lucide-react';
import type {createPmbClient} from '@/lib/supabase';
import {formatTanggalWaktuId} from '@/lib/format-tanggal-id';
import {PasFotoCalon} from './PasFotoCalon';
import styles from './ModalDetailCalon.module.css';

type Klien=ReturnType<typeof createPmbClient>;
export type RingkasanCalon={
  id:string|null;
  nama:string|null;
  nomor:string|null;
  tambahan?:Record<string,string|number|null|undefined>;
  keterangan?:string;
};
export type BukaDetailCalon=(calon:RingkasanCalon)=>void;

// Nama merupakan tombol asli untuk navigasi keyboard. Kontrol lain pada baris
// (termasuk label checkbox dan isi riwayat) tetap menjalankan aksinya sendiri.
export function pemicuDetailCalon(calon:RingkasanCalon,buka:BukaDetailCalon){
  const nama=calon.nama||'Nama belum tersedia';
  function klikBaris(e:MouseEvent<HTMLTableRowElement>){
    if(e.defaultPrevented||!(e.target instanceof Element)||
      e.target.closest('a,button,label,input,select,textarea,details,summary,[role="button"],[contenteditable]')||
      window.getSelection()?.toString())return;
    e.currentTarget.querySelector<HTMLButtonElement>('button[data-detail-calon]')?.focus({preventScroll:true});
    buka(calon);
  }
  return {
    baris:{className:styles.baris,onClick:klikBaris},
    nama:<button type="button" className={styles.nama} data-detail-calon="" aria-haspopup="dialog"
      aria-label={'Lihat detail '+nama} onClick={()=>buka(calon)}>{nama}</button>,
  };
}

async function bacaProfil(db:Klien,id:string,signal:AbortSignal){
  const [p,a]=await Promise.all([
    db.from('pendaftaran').select('nama,nomor,telepon,asal_sekolah,kode_prodi,dikirim_pada')
      .eq('id',id).abortSignal(signal).single(),
    db.from('data_awal_pendaftaran').select('email,jenis_identitas,nomor_identitas,kabupaten_tinggal,provinsi_tinggal')
      .eq('pendaftaran_id',id).abortSignal(signal).maybeSingle(),
  ]);
  if(p.error||!p.data||a.error)throw Error('Data pendaftaran belum dapat dimuat.');
  return {...p.data,...a.data};
}

function Kontak({email,wa}:{email?:string|null;wa?:string|null}){
  const [salinan,setSalinan]=useState('');
  const nomor=wa?.trim().replace(/[\s()-]/g,'').replace(/^0/,'62').replace(/^\+/,'');
  const kontak=[
    {label:'Email',teks:email,ikon:Mail,url:email?'mailto:'+encodeURIComponent(email).replace('%40','@'):null},
    {label:'WhatsApp',teks:wa,ikon:MessageCircle,url:nomor&&/^[1-9]\d{7,14}$/.test(nomor)?'https://wa.me/'+nomor:null},
  ];
  async function salin(label:string,teks:string){
    try{await navigator.clipboard.writeText(teks);setSalinan(label)}
    catch{setSalinan('gagal')}
  }
  return <div className={styles.kontak}>
    {kontak.map(({label,teks,ikon:Ikon,url})=><div className={styles.item} key={label}>
      <Ikon size={18} aria-hidden="true"/>
      <div><small>{label}</small>
        {url?<a href={url} target={label==='WhatsApp'?'_blank':undefined} rel="noopener noreferrer">{teks}</a>:teks||'Belum tersedia'}
      </div>
      {teks&&<button className={styles.ikon} type="button" title={'Salin '+label} aria-label={'Salin '+label}
        onClick={()=>void salin(label,teks)}>{salinan===label?<Check size={17}/>:<Copy size={16}/>}</button>}
    </div>)}
    {salinan&&<small role="status">{salinan==='gagal'?'Gagal menyalin. Pilih teks untuk menyalin secara manual.':salinan+' disalin.'}</small>}
  </div>;
}

type Props={db:Klien;calon:RingkasanCalon;namaProdi:(kode:string)=>string;tutup:()=>void};
export function ModalDetailCalon(props:Props){
  return <IsiDetailCalon key={props.calon.id??'impor'} {...props}/>;
}

function IsiDetailCalon({db,calon,namaProdi,tutup}:Props){
  const dialog=useRef<HTMLDialogElement>(null),judul=useId();
  const [profil,setProfil]=useState<Awaited<ReturnType<typeof bacaProfil>>|null>(null);
  const [galat,setGalat]=useState(false),[versi,setVersi]=useState(0);
  const {id}=calon;
  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    return()=>el.close();
  },[]);
  useEffect(()=>{
    if(!id)return;
    const controller=new AbortController();
    void bacaProfil(db,id,controller.signal)
      .then(data=>{if(!controller.signal.aborted)setProfil(data)})
      .catch(()=>{if(!controller.signal.aborted)setGalat(true)});
    return()=>controller.abort();
  },[db,id,versi]);
  const nomor=profil?.nomor||calon.nomor;
  const fakta:RingkasanCalon['tambahan']={
    ...(profil?{
      'Program studi':namaProdi(profil.kode_prodi),
      'Asal sekolah':profil.asal_sekolah,
      [profil.jenis_identitas==='paspor'?'Paspor':'NIK']:profil.nomor_identitas,
      'Domisili calon':[profil.kabupaten_tinggal,profil.provinsi_tinggal].filter(Boolean).join(', '),
      'Tanggal daftar':profil.dikirim_pada?formatTanggalWaktuId(profil.dikirim_pada)+' WIB':null,
    }:{}),
    ...calon.tambahan,
  };
  const isi=Object.entries(fakta).filter(([,v])=>v!=null&&v!=='');
  return <dialog className={'pmb-confirm-dialog '+styles.modal} ref={dialog} aria-labelledby={judul}
    onCancel={e=>{e.preventDefault();tutup()}} onClick={e=>{if(e.target===e.currentTarget)tutup()}}>
    <div className={styles.isi}>
      <div className={styles.atas}>
        <div><small>Detail calon{nomor&&' · No. PMB '+nomor}</small>
          <h2 id={judul}>{profil?.nama||calon.nama||'Nama belum tersedia'}</h2>
        </div>
        <button type="button" autoFocus aria-label="Tutup detail calon" title="Tutup" className={styles.ikon} onClick={tutup}><X size={20}/></button>
      </div>
      {id&&<div className={styles.profil}>
        <div className={styles.foto}>
          <PasFotoCalon pendaftaranId={id}/>
          <span><UserRound aria-hidden="true" size={28}/>Foto belum tersedia</span>
        </div>
        {profil?<Kontak wa={profil.telepon} email={profil.email}/>:galat?
          <div role="alert">Data calon belum dapat dimuat.
            <button type="button" onClick={()=>{setGalat(false);setVersi(v=>v+1)}}>Coba lagi</button>
          </div>:<p role="status">Memuat kontak…</p>}
      </div>}
      {calon.keterangan&&<p className={styles.catatan}>{calon.keterangan}</p>}
      {isi.length>0&&<dl className={styles.fakta}>{isi.map(([label,nilai])=>
        <div key={label}><dt>{label}</dt><dd>{nilai}</dd></div>
      )}</dl>}
    </div>
  </dialog>;
}
