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
 const aktif=sorot||(jumlah.has(pilihan)?pilihan:teratas?.[0]);
 const warna=(n:number)=>n?'color-mix(in srgb, var(--color-primary) '+Math.round(35+65*Math.sqrt(n/(teratas?.[1]||1)))+'%, var(--color-surface))':'var(--color-border)';
 if(!urutan.length)return <p>Belum ada pendaftar pada tahun ini.</p>;
 return <div className={styles.sebaran}>
  <div className={styles.peta}>
   <svg viewBox="0 0 1055 405" role="img" aria-label="Sebaran pendaftar per provinsi. Semakin gelap warna, semakin banyak pendaftar." onMouseLeave={()=>soroti('')}>
    {wilayah.map(([nama,d])=>{
     const n=jumlah.get(nama)??0;
     return <path key={nama} d={d} fillRule="evenodd" fill={nama===aktif&&n?'#db7509':warna(n)}
      onMouseEnter={()=>soroti(nama)} onClick={()=>{if(n)pilih(nama)}} data-ada={n>0}>
      <title>{nama+' · '+format(n)+' pendaftar'}</title>
     </path>;
    })}
   </svg>
   <div className={styles.info}>{aktif?<><strong>{aktif}</strong><span>{format(jumlah.get(aktif)??0)} pendaftar</span></>:'Alamat belum dapat dipetakan'}</div>
  </div>
  <ol className={styles.daftar} aria-label="Jumlah pendaftar menurut provinsi">
   {urutan.map(([nama,n])=><li key={nama}>
    <button type="button" aria-pressed={nama===aktif} onClick={()=>{pilih(nama);soroti('')}}>
     <span>{nama}</span><strong>{format(n)}</strong>
    </button>
   </li>)}
  </ol>
  <small className={styles.sumber}>Batas provinsi disederhanakan dari <a href="https://github.com/denyherianto/indonesia-geojson-topojson-maps-with-38-provinces" target="_blank" rel="noreferrer">Deny Herianto</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></small>
 </div>;
}
