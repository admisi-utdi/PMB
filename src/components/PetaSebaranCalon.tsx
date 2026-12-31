'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ChevronDown,ChevronRight,X} from 'lucide-react';
import batas from '@/lib/peta-provinsi.json';
import styles from './PetaSebaranCalon.module.css';

export type AsalSekolah={provinsi:string;kabupaten:string;sekolah:string;jumlah:number;aktif:number};
type Angka={nama:string;jumlah:number;aktif:number};
type Kabupaten=Angka&{sekolah:Map<string,Angka>};
type Provinsi=Angka&{daerah:Map<string,Kabupaten>};
const wilayah=Object.entries(batas);
const singkatan:Record<string,string>={
 'DI YOGYAKARTA':'Daerah Istimewa Yogyakarta',DIY:'Daerah Istimewa Yogyakarta',YOGYAKARTA:'Daerah Istimewa Yogyakarta',
 'DAERAH KHUSUS IBUKOTA JAKARTA':'DKI Jakarta','DAERAH KHUSUS JAKARTA':'DKI Jakarta','DK JAKARTA':'DKI Jakarta',JAKARTA:'DKI Jakarta',
 'BANGKA BELITUNG':'Kepulauan Bangka Belitung','KEP BANGKA BELITUNG':'Kepulauan Bangka Belitung','KEP RIAU':'Kepulauan Riau',
 'NANGGROE ACEH DARUSSALAM':'Aceh',NTT:'Nusa Tenggara Timur',NTB:'Nusa Tenggara Barat'
};
function namaBaku(nama:string){
 const kode=nama.toUpperCase().replaceAll('.','').trim().replace(/^PROV(?:INSI)?\s+/,'').replace(/\s+/g,' ');
 return singkatan[kode]??wilayah.find(([n])=>n.toUpperCase()===kode)?.[0]??(kode||'Belum tercatat');
}
const format=(n:number)=>n.toLocaleString('id-ID');
const ringkas=(nama:string)=>nama==='Daerah Istimewa Yogyakarta'?'DI Yogyakarta':nama;

const urut=(a:Angka,b:Angka)=>b.jumlah-a.jumlah||a.nama.localeCompare(b.nama,'id');
const rapikan=(v:string)=>v.trim().replace(/\s+/g,' ')||'Belum tercatat';
function namaDaerah(v:string){
 return rapikan(v).replace(/^kab(?:upaten)?\.?\s+/i,'Kabupaten ').replace(/^kota\s+/i,'Kota ')
  .replace(/\b[A-Z]{2,}\b/g,s=>s[0]+s.slice(1).toLowerCase());
}
function rangkum(data:AsalSekolah[]){
 const provinsi=new Map<string,Provinsi>();
 for(const baris of data){
  if(!baris.jumlah)continue;
  const nama=namaBaku(baris.provinsi);
  const p:Provinsi=provinsi.get(nama)??{nama,jumlah:0,aktif:0,daerah:new Map()};
  provinsi.set(nama,p);
  const kab=namaDaerah(baris.kabupaten);
  const k:Kabupaten=p.daerah.get(kab.toUpperCase())??{nama:kab,jumlah:0,aktif:0,sekolah:new Map()};
  p.daerah.set(kab.toUpperCase(),k);
  const asal=rapikan(baris.sekolah);
  const s=k.sekolah.get(asal.toUpperCase())??{nama:asal,jumlah:0,aktif:0};
  k.sekolah.set(asal.toUpperCase(),s);
  for(const grup of [p,k,s]){
   grup.jumlah+=baris.jumlah;
   grup.aktif+=baris.aktif;
  }
 }
 return provinsi;
}

function Rincian({wilayah,lingkup,tutup}:{wilayah:Provinsi;lingkup:string;tutup:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const [cari,setCari]=useState('');
 useEffect(()=>{ref.current?.showModal()},[]);
 const teks=cari.trim().toUpperCase();
 const daerah=[...wilayah.daerah.values()].sort(urut).map(d=>{
  const semua=d.nama.toUpperCase().includes(teks);
  const sekolah=[...d.sekolah.values()].filter(s=>semua||s.nama.toUpperCase().includes(teks)).sort(urut);
  return {...d,sekolah};
 }).filter(d=>d.sekolah.length);
 const persen=(wilayah.aktif/wilayah.jumlah).toLocaleString('id-ID',{style:'percent',maximumFractionDigits:1});
 return <dialog className={'pmb-confirm-dialog '+styles.detail} ref={ref} onClose={tutup} aria-labelledby="judul-wilayah">
  <div className={styles.isi}>
   <div className={styles.judul}>
    <div><h2 id="judul-wilayah">{ringkas(wilayah.nama)}</h2><p>{lingkup}</p></div>
    <button type="button" aria-label="Tutup rincian wilayah" onClick={()=>ref.current?.close()}><X size={18}/></button>
   </div>
   <div className={styles.stat}>
    <span>Pendaftar<strong>{format(wilayah.jumlah)}</strong></span>
    <span>NIM aktif<strong>{format(wilayah.aktif)}</strong></span>
    <span>Persentase aktif<strong>{persen}</strong></span>
   </div>
   <input type="search" aria-label="Cari kabupaten, kota, atau sekolah" placeholder="Cari kabupaten, kota, atau sekolah" value={cari} onChange={e=>setCari(e.target.value)}/>
   {teks&&<p>Angka wilayah tetap mencakup seluruh sekolah dalam filter dashboard.</p>}
   <div className={styles.rincian} key={teks}>
    <div className={styles.kolom}><span>Kabupaten/kota</span><span>Pendaftar</span><span>NIM aktif</span></div>
    {daerah.map((d,i)=><details key={d.nama} open={!!teks||i===0}>
     <summary className={styles.kolom}>
      <span><ChevronDown size={16} aria-hidden="true"/>{d.nama}</span>
      <strong>{format(d.jumlah)}</strong><strong>{format(d.aktif)}</strong>
     </summary>
     <ul aria-label={'Sekolah di '+d.nama}>
      {d.sekolah.map(s=><li className={styles.kolom} key={s.nama}>
       <span>{s.nama}</span><span>{format(s.jumlah)}</span><span>{format(s.aktif)}</span>
      </li>)}
     </ul>
    </details>)}
    {!daerah.length&&<p role="status">Tidak ada daerah atau sekolah yang sesuai.</p>}
   </div>
  </div>
 </dialog>;
}

export function PetaSebaranCalon({data,lingkup}:{data:AsalSekolah[];lingkup:string}){
 const [pilihan,pilih]=useState('');
 const [sorot,soroti]=useState('');
 const [terbuka,buka]=useState(false);
 const provinsi=useMemo(()=>rangkum(data),[data]);
 const urutan=[...provinsi.values()].sort(urut);
 const tersaring=pilihan?urutan.filter(p=>p.nama===pilihan):urutan;
 const teratas=urutan.find(p=>Object.hasOwn(batas,p.nama));
 const ditunjuk=sorot||pilihan;
 const aktif=ditunjuk||teratas?.nama;
 const terpilih=provinsi.get(pilihan);
 function lihat(nama:string){
  if(!provinsi.has(nama))return;
  pilih(nama);soroti('');buka(true);
 }
 // Peta dan legenda memakai skala yang sama. Pilihan hanya mengubah garis tepi.
 function warna(nama:string){
  if(!Object.hasOwn(batas,nama))return 'var(--color-on-surface-muted)';
  if(pilihan&&nama!==pilihan)return 'color-mix(in srgb, var(--color-primary) 9%, var(--color-surface))';
  const rasio=(provinsi.get(nama)?.jumlah??0)/(teratas?.jumlah||1);
  const intensitas=rasio>0?Math.round(36+64*Math.sqrt(rasio)):16;
  return 'color-mix(in srgb, var(--color-primary) '+intensitas+'%, var(--color-surface))';
 }
 if(!urutan.length)return <p>Belum ada pendaftar untuk filter ini.</p>;
 return <div className={styles.sebaran} data-banyak={urutan.length>2}>
  <div className={styles.pilihProvinsi}>
   <label htmlFor="filter-provinsi-peta">Filter provinsi
    <select id="filter-provinsi-peta" value={pilihan} onChange={e=>{pilih(e.target.value);soroti('');buka(false)}}>
     <option value="">Seluruh provinsi</option>
     {urutan.map(p=><option key={p.nama} value={p.nama}>{ringkas(p.nama)} · {format(p.jumlah)} pendaftar</option>)}
    </select>
   </label>
   {pilihan&&<button type="button" onClick={()=>buka(true)}>Lihat rincian</button>}
  </div>
  <svg className={styles.peta} viewBox="20 7 1021 383" role="img"
   aria-label="Sebaran pendaftar per provinsi. Warna lebih pekat menunjukkan jumlah pendaftar lebih banyak."
   onMouseLeave={()=>soroti('')}>
   {wilayah.map(([nama,d])=>{
    const n=provinsi.get(nama)?.jumlah??0;
    return <path key={nama} data-provinsi={nama} d={d} fillRule="evenodd" fill={warna(nama)}
     onMouseEnter={()=>soroti(nama)} onClick={()=>lihat(nama)} data-ada={n>0} data-aktif={nama===aktif&&n>0}>
     <title>{nama+' · '+format(n)+' pendaftar'}</title>
    </path>;
   })}
  </svg>
  <ol className={styles.daftar} aria-label="Jumlah pendaftar menurut provinsi">
   {tersaring.map(({nama,jumlah:n})=><li key={nama}>
    <button type="button" aria-haspopup="dialog" aria-pressed={nama===aktif} aria-label={nama+' · '+format(n)+' pendaftar'}
     onClick={()=>lihat(nama)}>
     <span data-swatch="" aria-hidden="true" style={{backgroundColor:warna(nama)}}/>
     <span>{ringkas(nama)}</span><strong>{format(n)}</strong><ChevronRight size={14} aria-hidden="true"/>
    </button>
   </li>)}
  </ol>
  <div className={styles.kaki}>
   {ditunjuk?<span><strong>{ringkas(ditunjuk)}</strong> · <span>{format(provinsi.get(ditunjuk)?.jumlah??0)} pendaftar</span></span>
    :teratas?<span className={styles.skala}>Sedikit <i aria-hidden="true"/> Banyak</span>:<span>Alamat belum dapat dipetakan</span>}
   <small>Peta adaptasi <a href="https://github.com/denyherianto/indonesia-geojson-topojson-maps-with-38-provinces" target="_blank" rel="noreferrer">Deny Herianto</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a></small>
  </div>
  {terbuka&&terpilih&&<Rincian wilayah={terpilih} lingkup={lingkup} tutup={()=>buka(false)}/>}
 </div>;
}
