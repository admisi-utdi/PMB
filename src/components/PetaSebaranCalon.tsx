'use client';
import {useState} from 'react';
import batas from '@/lib/peta-provinsi.json';
import styles from './PetaSebaranCalon.module.css';

type JumlahProvinsi={provinsi:string;jumlah:number};
const wilayah=Object.entries(batas);
const singkatan:Record<string,string>={
 'DI YOGYAKARTA':'Daerah Istimewa Yogyakarta',DIY:'Daerah Istimewa Yogyakarta',YOGYAKARTA:'Daerah Istimewa Yogyakarta',
 'DAERAH KHUSUS IBUKOTA JAKARTA':'DKI Jakarta','DAERAH KHUSUS JAKARTA':'DKI Jakarta','DK JAKARTA':'DKI Jakarta',JAKARTA:'DKI Jakarta',
 'BANGKA BELITUNG':'Kepulauan Bangka Belitung','KEP BANGKA BELITUNG':'Kepulauan Bangka Belitung','KEP RIAU':'Kepulauan Riau',
 'NANGGROE ACEH DARUSSALAM':'Aceh',NTT:'Nusa Tenggara Timur',NTB:'Nusa Tenggara Barat'
};
function namaBaku(nama:string){
 const kode=nama.toUpperCase().replaceAll('.','').trim().replace(/^PROVINSI\s+/,'').replace(/\s+/g,' ');
 return singkatan[kode]??wilayah.find(([n])=>n.toUpperCase()===kode)?.[0]??(kode||'Belum tercatat');
}
const format=(n:number)=>n.toLocaleString('id-ID');
const ringkas=(nama:string)=>nama==='Daerah Istimewa Yogyakarta'?'DI Yogyakarta':nama;

export function PetaSebaranCalon({data}:{data:JumlahProvinsi[]}){
 const [pilihan,pilih]=useState('');
 const [sorot,soroti]=useState('');
 const jumlah=new Map<string,number>();
 for(const grup of data){
  const n=namaBaku(grup.provinsi??'');
  jumlah.set(n,(jumlah.get(n)??0)+grup.jumlah);
 }
 const urutan=[...jumlah].filter(([,n])=>n>0).sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'id'));
 const teratas=urutan.find(([n])=>Object.hasOwn(batas,n));
 const ditunjuk=sorot||((jumlah.get(pilihan)??0)>0?pilihan:'');
 const aktif=ditunjuk||teratas?.[0];
 // Peta dan legenda memakai skala yang sama. Pilihan hanya mengubah garis tepi.
 function warna(nama:string){
  if(!Object.hasOwn(batas,nama))return 'var(--color-on-surface-muted)';
  const rasio=(jumlah.get(nama)??0)/(teratas?.[1]||1);
  const intensitas=rasio>0?Math.round(36+64*Math.sqrt(rasio)):16;
  return 'color-mix(in srgb, var(--color-primary) '+intensitas+'%, var(--color-surface))';
 }
 if(!urutan.length)return <p>Belum ada pendaftar pada tahun ini.</p>;
 return <div className={styles.sebaran} data-banyak={urutan.length>2}>
  <svg className={styles.peta} viewBox="20 7 1021 383" role="img"
   aria-label="Sebaran pendaftar per provinsi. Warna lebih pekat menunjukkan jumlah pendaftar lebih banyak."
   onMouseLeave={()=>soroti('')}>
   {wilayah.map(([nama,d])=>{
    const n=jumlah.get(nama)??0;
    return <path key={nama} data-provinsi={nama} d={d} fillRule="evenodd" fill={warna(nama)}
     onMouseEnter={()=>soroti(nama)} onClick={()=>{if(n)pilih(nama)}} data-ada={n>0} data-aktif={nama===aktif&&n>0}>
     <title>{nama+' · '+format(n)+' pendaftar'}</title>
    </path>;
   })}
  </svg>
  <ol className={styles.daftar} aria-label="Jumlah pendaftar menurut provinsi">
   {urutan.map(([nama,n])=><li key={nama}>
    <button type="button" aria-pressed={nama===aktif} aria-label={nama+' · '+format(n)+' pendaftar'}
     onClick={()=>{pilih(nama);soroti('')}}>
     <span data-swatch="" aria-hidden="true" style={{backgroundColor:warna(nama)}}/>
     <span>{ringkas(nama)}</span><strong>{format(n)}</strong>
    </button>
   </li>)}
  </ol>
  <div className={styles.kaki}>
   {ditunjuk?<span><strong>{ringkas(ditunjuk)}</strong> · <span>{format(jumlah.get(ditunjuk)??0)} pendaftar</span></span>
    :teratas?<span className={styles.skala}>Sedikit <i aria-hidden="true"/> Banyak</span>:<span>Alamat belum dapat dipetakan</span>}
   <small>Peta adaptasi <a href="https://github.com/denyherianto/indonesia-geojson-topojson-maps-with-38-provinces" target="_blank" rel="noreferrer">Deny Herianto</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></small>
  </div>
 </div>;
}
