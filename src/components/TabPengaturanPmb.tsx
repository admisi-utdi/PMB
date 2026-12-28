'use client';

import {pindahTabDenganKeyboard} from '@/lib/tab-keyboard';
import {useSlidingPill} from './useSlidingPill';

export const bagianPengaturan = [
 {id:'matriks',label:'Matriks pilihan'},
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
 return <div ref={pill.ref} className="v2-tabs v2-config-tabs sliding-pill-track" role="tablist" aria-label="Bagian pengaturan PMB" onKeyDown={pindahTabDenganKeyboard}>
  <span className="sliding-pill-indicator" style={pill.style} aria-hidden="true"/>
  {bagianPengaturan.map(item=><button key={item.id} id={`tab-pmb-${item.id}`} type="button" role="tab" aria-selected={aktif===item.id} aria-controls="panel-pengaturan-pmb" tabIndex={aktif===item.id?0:-1} className={aktif===item.id?'aktif':''} onClick={()=>pilih(item.id)}>{item.label}</button>)}
 </div>;
}
