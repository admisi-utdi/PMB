'use client';

import {useId,useRef,useState,type KeyboardEvent} from 'react';
import {CalendarDays,ChevronLeft,ChevronRight,X} from 'lucide-react';
import styles from './TanggalLahirCalon.module.css';

const bulan=Array.from({length:12},(_,i)=>new Intl.DateTimeFormat('id-ID',{month:'long'}).format(new Date(2000,i,1)));
const hari=['Min','Sen','Sel','Rab','Kam','Jum','Sab'];
const iso=(y:number,m:number,d:number)=>[String(y).padStart(4,'0'),String(m+1).padStart(2,'0'),String(d).padStart(2,'0')].join('-');
function tanggal(y:number,m:number,d:number){const t=new Date(2000,0,1,12);t.setFullYear(y,m,d);return t}

export function TanggalLahirCalon({value,max,onChange}:{value:string;max:string;onChange:(s:string)=>void}){
 const id=useId(),dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null);
 const [fokus,setFokus]=useState(max),[buka,setBuka]=useState(false);
 const [y,mm,d]=fokus.split('-').map(Number),m=mm-1;
 const tahunMax=Number(max.slice(0,4)),awal=tanggal(y,m,1).getDay(),jumlah=tanggal(y,m+1,0).getDate();
 function tampil(){
  const el=dialog.current,btn=trigger.current;if(!el||!btn||el.open)return;
  setFokus(value&&value<=max?value:max);setBuka(true);el.showModal();
  const box=btn.getBoundingClientRect();
  el.style.setProperty('--kiri',Math.max(8,Math.min(box.right-el.offsetWidth,innerWidth-el.offsetWidth-8))+'px');
  el.style.setProperty('--atas',Math.max(8,box.bottom+el.offsetHeight+8<=innerHeight?box.bottom+4:box.top-el.offsetHeight-4)+'px');
  requestAnimationFrame(()=>el.querySelector<HTMLButtonElement>('[data-fokus=true]')?.focus());
 }
 function pindah(yBaru:number,mBaru:number,dBaru:number){
  const t=tanggal(yBaru,mBaru,1);
  const next=iso(t.getFullYear(),t.getMonth(),Math.min(dBaru,tanggal(yBaru,mBaru+1,0).getDate()));
  setFokus(next>max?max:next);
 }
 function panah(e:KeyboardEvent<HTMLButtonElement>){
  const offset=({ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7} as Record<string,number>)[e.key];if(!offset)return;
  e.preventDefault();const t=tanggal(y,m,d+offset);
  if(t.getFullYear()<1)return;
  pindah(t.getFullYear(),t.getMonth(),t.getDate());
  requestAnimationFrame(()=>dialog.current?.querySelector<HTMLButtonElement>('[data-fokus=true]')?.focus());
 }
 return <div className={styles.field}><label htmlFor={id}>Tanggal lahir <span className="signup-wajib">*</span></label>
 <div className={styles.input}><input id={id} onClick={e=>{e.preventDefault();tampil()}} required type="date" max={max} value={value} aria-describedby={id+'-help'} onChange={e=>onChange(e.target.value)}/>
 <button ref={trigger} type="button" aria-label="Pilih tanggal lahir" aria-haspopup="dialog" aria-expanded={buka} onClick={tampil}><CalendarDays size={18}/></button></div>
 <small id={id+'-help'}>Sesuai tanggal lahir pada dokumen identitas.</small>
 <dialog ref={dialog} className={styles.popup} aria-label="Pilih tanggal lahir" onClose={()=>{setBuka(false);trigger.current?.focus()}} onClick={e=>{if(e.target===dialog.current){const b=e.currentTarget.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)e.currentTarget.close()}}}>
 <div className={styles.top}><strong>Tanggal lahir</strong><button type="button" aria-label="Tutup kalender" onClick={()=>dialog.current?.close()}><X size={18}/></button></div>
 <div className={styles.nav}><button type="button" aria-label="Bulan sebelumnya" disabled={y===1&&m===0} onClick={()=>pindah(y,m-1,d)}><ChevronLeft size={16}/></button>
 <select aria-label="Bulan lahir" value={m} onChange={e=>pindah(y,Number(e.target.value),d)}>{bulan.map((b,i)=><option key={b} value={i} disabled={iso(y,i,1)>max}>{b}</option>)}</select>
 <select aria-label="Tahun lahir" value={y} onChange={e=>pindah(Number(e.target.value),m,d)}>{Array.from({length:tahunMax},(_,i)=><option key={i}>{tahunMax-i}</option>)}</select>
 <button type="button" aria-label="Bulan berikutnya" disabled={fokus.slice(0,7)===max.slice(0,7)} onClick={()=>pindah(y,m+1,d)}><ChevronRight size={16}/></button></div>
 <div className={styles.grid} key={y+'-'+m}>{hari.map(h=><small key={h}>{h}</small>)}{Array.from({length:awal},(_,i)=><span key={'s'+i}/>)}{Array.from({length:jumlah},(_,i)=>{const day=i+1,v=iso(y,m,day);return <button type="button" key={day} aria-label={day+' '+bulan[m]+' '+y} aria-pressed={v===value} aria-current={v===max?'date':undefined} data-fokus={v===fokus} tabIndex={v===fokus?0:-1} disabled={v>max} onKeyDown={panah} onClick={()=>{onChange(v);dialog.current?.close()}}>{day}</button>})}</div>
 </dialog></div>
}
