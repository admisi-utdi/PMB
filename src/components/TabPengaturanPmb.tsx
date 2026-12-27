'use client';

import type {KeyboardEvent} from 'react';
import {useSlidingPill} from './useSlidingPill';

export const bagianPengaturan = [
 {id:'ketersediaan',label:'Ketersediaan Prodi'},
 {id:'biaya',label:'Tarif Prodi'},
 {id:'angsuran',label:'Angsuran IPI S1'},
 {id:'paket',label:'Paket Jalur'},
 {id:'potongan',label:'Potongan'},
 {id:'beasiswa',label:'Informasi KIP'},
 {id:'informasi',label:'Periode & Gelombang'},
 {id:'syarat',label:'Persyaratan Berkas'},
 {id:'khusus',label:'Skema Biaya Khusus'},
 {id:'pratinjau',label:'Pratinjau Biaya'},
] as const;

export function TabPengaturanPmb({aktif,pilih}:{aktif:string;pilih:(id:string)=>void}){
 const pill=useSlidingPill<HTMLDivElement>(aktif);
 function tombolPindah(event:KeyboardEvent<HTMLButtonElement>,index:number){
  const langkah=event.key==='ArrowRight'?1:event.key==='ArrowLeft'?-1:null;
  const berikut=event.key==='Home'?0:event.key==='End'?bagianPengaturan.length-1:langkah===null?null:(index+langkah+bagianPengaturan.length)%bagianPengaturan.length;
  if(berikut===null)return;
  event.preventDefault();
  pilih(bagianPengaturan[berikut].id);
  event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[berikut]?.focus();
 }
 return <div ref={pill.ref} className="v2-tabs v2-config-tabs sliding-pill-track" role="tablist" aria-label="Bagian pengaturan PMB">
  <span className="sliding-pill-indicator" style={pill.style} aria-hidden="true"/>
  {bagianPengaturan.map((item,index)=><button key={item.id} id={`tab-pmb-${item.id}`} type="button" role="tab" aria-selected={aktif===item.id} aria-controls="panel-pengaturan-pmb" tabIndex={aktif===item.id?0:-1} className={aktif===item.id?'aktif':''} onClick={()=>pilih(item.id)} onKeyDown={event=>tombolPindah(event,index)}>{item.label}</button>)}
 </div>;
}
