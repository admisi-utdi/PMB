'use client';

import {useEffect,useId,useRef,useState,type KeyboardEvent} from 'react';
import Link from 'next/link';
import {ChevronDown,KeyRound,LogOut,Settings,UserRound} from 'lucide-react';
import {PasFotoCalon} from './PasFotoCalon';
import styles from './AvatarCalon.module.css';

type Akun={id:string;nama:string;email:string};

function inisial(akun:Akun){
 const nama=(akun.nama?.trim()||akun.email?.split('@')[0]||'Calon').split(/\s+/);
 return (nama[0][0]+(nama.length>1?nama[nama.length-1][0]:'')).toLocaleUpperCase('id-ID');
}

export function AvatarCalon({akun,keluar}:{akun:Akun;keluar:()=>void}){
 const id=useId(),wadah=useRef<HTMLDivElement>(null),tombol=useRef<HTMLButtonElement>(null);
 const [buka,setBuka]=useState<'awal'|'akhir'|null>(null);
 function pilihan(){
  return Array.from(wadah.current?.querySelectorAll<HTMLElement>('[role=menuitem]')??[]);
 }
 useEffect(()=>{
  if(!buka)return;
  pilihan().at(buka==='awal'?0:-1)?.focus({preventScroll:true});
  const tutup=(e:Event)=>{
   if(e.target instanceof Node&&!wadah.current?.contains(e.target))setBuka(null);
  };
  document.addEventListener('pointerdown',tutup,true);
  document.addEventListener('focusin',tutup,true);
  return()=>{
   document.removeEventListener('pointerdown',tutup,true);
   document.removeEventListener('focusin',tutup,true);
  };
 },[buka]);
 function navigasi(e:KeyboardEvent<HTMLDivElement>){
  if(!buka&&e.key!=='ArrowDown'&&e.key!=='ArrowUp')return;
  const opsi=pilihan();
  const posisi=opsi.indexOf(document.activeElement as HTMLElement);
  if(e.key===' '&&posisi>=0){
   e.preventDefault();
   opsi[posisi].click();
   return;
  }
  if(e.key==='Tab'||e.key==='Escape'){
   if(e.key==='Escape')e.preventDefault();
   setBuka(null);
   tombol.current?.focus({preventScroll:true});
   return;
  }
  if(!['ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
  e.preventDefault();
  if(!buka){setBuka(e.key==='ArrowUp'?'akhir':'awal');return}
  const berikut=e.key==='Home'?0:e.key==='End'?-1:e.key==='ArrowDown'?(posisi+1)%opsi.length:posisi-1;
  opsi.at(berikut)?.focus();
 }
 return <div className={styles.wadah} ref={wadah} onKeyDown={navigasi}>
  <button type="button" ref={tombol} className={styles.tombol} aria-label="Akun saya" title="Akun saya"
   aria-haspopup="menu" aria-expanded={!!buka} aria-controls={buka?id:undefined}
   onClick={()=>setBuka(buka?null:'awal')}>
   <span className={styles.avatar} aria-hidden="true"><PasFotoCalon penggunaId={akun.id} avatar pengganti={inisial(akun)}/></span>
   <span className={styles.nama}>{akun.nama||'Akun saya'}</span>
   <ChevronDown size={16} aria-hidden="true"/>
  </button>
  {buka&&<div id={id} role="menu" aria-label="Menu akun" className={styles.menu}>
   <div className={styles.info} role="presentation"><strong>{akun.nama||'Calon mahasiswa'}</strong><span>{akun.email}</span></div>
   <Link role="menuitem" tabIndex={-1} href="/calon/akun#profil" onClick={()=>setBuka(null)}>
    <UserRound size={17} aria-hidden="true"/>Profil saya
   </Link>
   <Link role="menuitem" tabIndex={-1} href="/calon/akun#pengaturan" onClick={()=>setBuka(null)}>
    <Settings size={17} aria-hidden="true"/>Pengaturan akun
   </Link>
   <button type="button" role="menuitem" tabIndex={-1} onClick={()=>{setBuka(null);keluar()}}>
    <LogOut size={17} aria-hidden="true"/>Keluar
   </button>
  </div>}
 </div>;
}

export function AkunCalon({akun}:{akun:Akun&{aktif:boolean}}){
 return <main className="v2-main">
  <h1>Akun saya</h1>
  <section className={'v2-panel '+styles.kartu} id="profil" tabIndex={-1} aria-labelledby="judul-profil">
   <h2 id="judul-profil">Profil saya</h2>
   <div className={styles.profil}>
    <PasFotoCalon penggunaId={akun.id} pengganti={<span aria-hidden="true" className={styles.inisial}>{inisial(akun)}</span>}/>
    <dl>
     <dt>Nama</dt><dd>{akun.nama||'Belum diisi'}</dd>
     <dt>Email</dt><dd>{akun.email}</dd>
     <dt>Peran</dt><dd>Calon mahasiswa</dd>
     <dt>Akses</dt><dd>{akun.aktif?'Aktif':'Nonaktif'}</dd>
    </dl>
   </div>
  </section>
  <section className={'v2-panel '+styles.kartu} id="pengaturan" tabIndex={-1} aria-labelledby="judul-pengaturan">
   <h2 id="judul-pengaturan">Pengaturan akun</h2>
   <p>Untuk mengganti kata sandi, minta tautan pemulihan melalui email akun Anda.</p>
   <Link className="v2-primary" href="/lupa-kata-sandi"><KeyRound size={16} aria-hidden="true"/>Atur ulang kata sandi</Link>
  </section>
 </main>;
}
