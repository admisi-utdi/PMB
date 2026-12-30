'use client';

import {useId,useLayoutEffect,useRef,useState,type KeyboardEvent} from 'react';
import {createPortal} from 'react-dom';
import {EllipsisVertical,type LucideIcon} from 'lucide-react';
import styles from './MenuAksi.module.css';

export type AksiMenu={
 label:string;
 icon:LucideIcon;
 onSelect:()=>void;
 disabled?:boolean;
 danger?:boolean;
 ariaLabel?:string;
 title?:string;
 expanded?:boolean;
 primary?:boolean;
};

type Props={label:string;items:readonly (AksiMenu|false|null|undefined)[]};

function pilihan(menu:HTMLElement){
 return Array.from(menu.querySelectorAll<HTMLButtonElement>('button:enabled'));
}

// Render di luar kontainer tabel yang memotong isi. Posisi mengikuti tombol
// meski pengguna menggulir tabel, halaman, atau memperbesar layar.
function tempatkan(tombol:HTMLElement,menu:HTMLElement){
 const area=window.visualViewport;
 const kiri=area?.offsetLeft??0, atas=area?.offsetTop??0;
 const lebar=area?.width??document.documentElement.clientWidth;
 const tinggi=area?.height??window.innerHeight;
 const tepi=8,jarak=5;
 const r=tombol.getBoundingClientRect();
 const bawah=atas+tinggi-r.bottom-jarak-tepi;
 const atasTombol=r.top-atas-jarak-tepi;
 menu.style.maxWidth=Math.max(0,lebar-tepi*2)+'px';
 const keAtas=menu.scrollHeight+2>bawah&&atasTombol>bawah;
 menu.style.maxHeight=Math.max(0,keAtas?atasTombol:bawah)+'px';
 menu.style.left=Math.max(kiri+tepi,Math.min(r.right-menu.offsetWidth,kiri+lebar-tepi-menu.offsetWidth))+'px';
 menu.style.top=(keAtas?r.top-jarak-menu.offsetHeight:r.bottom+jarak)+'px';
}

export function MenuAksi({label,items}:Props){
 const tersedia=items.filter((a):a is AksiMenu=>!!a);
 const utama=tersedia.length===1?tersedia[0]:tersedia.find(a=>a.primary);
 const lainnya=tersedia.filter(a=>a!==utama);
 if(!tersedia.length)return null;
 return <span className={styles.baris} onClick={e=>e.stopPropagation()}>
  {utama&&<button type="button" className={styles.ikon} disabled={utama.disabled}
    aria-label={utama.ariaLabel??utama.label} title={utama.title??utama.ariaLabel??utama.label}
    aria-expanded={utama.expanded} data-danger={utama.danger} data-primary={utama.primary}
    onClick={()=>utama.onSelect()}>
    <utama.icon size={17} aria-hidden="true"/>
  </button>}
  {lainnya.length>0&&<PilihanAksi key={label} label={label} items={lainnya}/>}
 </span>;
}

function PilihanAksi({label,items}:{label:string;items:AksiMenu[]}){
 const id=useId(),pemicu=useRef<HTMLButtonElement>(null),panel=useRef<HTMLDivElement>(null);
 const [fokus,setFokus]=useState<'awal'|'akhir'|null>(null);
 const nonaktif=items.every(a=>a.disabled);
 const buka=!!fokus&&!nonaktif;
 function tutup(){
  setFokus(null);
  pemicu.current?.focus({preventScroll:true});
 }
 useLayoutEffect(()=>{
  if(nonaktif)setFokus(null);
  const tombol=pemicu.current,menu=panel.current;
  if(!buka||!tombol||!menu)return;
  const posisi=()=>tempatkan(tombol,menu);
  const luar=(e:Event)=>{
   if(e.target instanceof Node&&!menu.contains(e.target)&&!tombol.contains(e.target))setFokus(null);
  };
  posisi();
  pilihan(menu).at(fokus==='akhir'?-1:0)?.focus({preventScroll:true});
  const terlihat=new IntersectionObserver(([entry])=>{if(!entry.isIntersecting)setFokus(null)});
  terlihat.observe(tombol);
  const ukuran=new ResizeObserver(posisi);
  ukuran.observe(menu);
  document.addEventListener('pointerdown',luar,true);
  document.addEventListener('focusin',luar,true);
  window.addEventListener('scroll',posisi,true);
  window.addEventListener('resize',posisi);
  window.visualViewport?.addEventListener('resize',posisi);
  return ()=>{
   terlihat.disconnect();
   ukuran.disconnect();
   document.removeEventListener('pointerdown',luar,true);
   document.removeEventListener('focusin',luar,true);
   window.removeEventListener('scroll',posisi,true);
   window.removeEventListener('resize',posisi);
   window.visualViewport?.removeEventListener('resize',posisi);
  };
 },[buka,fokus,nonaktif]);

 function navigasi(e:KeyboardEvent<HTMLDivElement>){
  e.stopPropagation();
  if(e.key==='Tab'){tutup();return}
  if(e.key==='Escape'){e.preventDefault();tutup();return}
  const tombol=pilihan(e.currentTarget);
  const i=tombol.indexOf(document.activeElement as HTMLButtonElement);
  let tujuan;
  switch(e.key){
   case 'Home':tujuan=0;break;
   case 'End':tujuan=tombol.length-1;break;
   case 'ArrowUp':tujuan=i-1;break;
   case 'ArrowDown':tujuan=(i+1)%tombol.length;break;
   default:return;
  }
  e.preventDefault();
  tombol.at(tujuan)?.focus();
 }
 return <>
  <button type="button" ref={pemicu} className={styles.ikon} aria-label={label} title={label}
   aria-expanded={buka} aria-haspopup="menu" aria-controls={buka?id:undefined} disabled={nonaktif}
   onClick={()=>setFokus(buka?null:'awal')}
   onKeyDown={e=>{
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){
     e.preventDefault();e.stopPropagation();setFokus(e.key==='ArrowDown'?'awal':'akhir');
    }
   }}>
    <EllipsisVertical size={19} strokeWidth={2.6} aria-hidden="true"/>
  </button>
  {buka&&createPortal(
   <div id={id} ref={panel} role="menu" aria-label={label} className={styles.menu}
    onKeyDown={navigasi} onClick={e=>e.stopPropagation()}>
    {items.map(aksi=><button key={aksi.label} type="button" role="menuitem" tabIndex={-1}
      aria-label={aksi.ariaLabel} title={aksi.title} aria-expanded={aksi.expanded}
      disabled={aksi.disabled} data-danger={aksi.danger} onClick={()=>{tutup();aksi.onSelect()}}>
      <aksi.icon size={16} aria-hidden="true"/><span>{aksi.label}</span>
    </button>)}
   </div>,pemicu.current?.closest('dialog')??document.body
  )}
 </>;
}
