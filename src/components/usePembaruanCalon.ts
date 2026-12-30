'use client';

import {useSyncExternalStore} from 'react';
import {PERKEMBANGAN_CALON_BERUBAH} from '@/lib/perkembangan-calon';

// Satu jadwal untuk progres, beranda dan pembayaran. Form yang sedang diisi tetap utuh.
const pendengar=new Set<()=>void>();
let versi=0;
let timer:number;
function perbarui(){
  if(document.hidden)return;
  versi++;
  pendengar.forEach(baca=>baca());
}
function berlangganan(baca:()=>void){
  pendengar.add(baca);
  if(pendengar.size===1){
    timer=window.setInterval(perbarui,30_000);
    window.addEventListener('focus',perbarui);
    window.addEventListener(PERKEMBANGAN_CALON_BERUBAH,perbarui);
    document.addEventListener('visibilitychange',perbarui);
  }
  return ()=>{
    pendengar.delete(baca);
    if(pendengar.size)return;
    window.clearInterval(timer);
    window.removeEventListener('focus',perbarui);
    window.removeEventListener(PERKEMBANGAN_CALON_BERUBAH,perbarui);
    document.removeEventListener('visibilitychange',perbarui);
  };
}
export function usePembaruanCalon(){
  return useSyncExternalStore(berlangganan,()=>versi,()=>0);
}
