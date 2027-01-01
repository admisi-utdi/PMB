'use client';

import {useLayoutEffect, useRef, useState, type InputHTMLAttributes} from 'react';
import {createPortal} from 'react-dom';
import {CalendarDays, Clock} from 'lucide-react';
import styles from './PemilihWaktu.module.css';

const pad = (n: number) => String(n).padStart(2, '0');
const months = Array.from({length:12}, (_, m) => new Intl.DateTimeFormat('id-ID', {month:'long'}).format(new Date(2000,m,1)));
function localDate(year:number, month:number, day:number) {
  const date = new Date(2000,0,1,12);
  date.setFullYear(year, month, day);
  return date;
}
function iso(date:Date) {
  return [String(date.getFullYear()).padStart(4,'0'),pad(date.getMonth()+1),pad(date.getDate())].join('-');
}

type Props = InputHTMLAttributes<HTMLInputElement> & {type:'date'|'time'|'datetime-local'};
export function PemilihWaktu(props:Props) {
  const input = useRef<HTMLInputElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [open,setOpen] = useState(false);
  const [day,setDay] = useState('');
  const [hour,setHour] = useState('00'), [minute,setMinute] = useState('00');
  const hasDate = props.type !== 'time', hasTime = props.type !== 'date';
  const title = hasDate ? (hasTime ? 'Pilih tanggal dan jam' : 'Pilih tanggal') : 'Pilih jam';
  const [year,month] = day.split('-').map(Number);
  const minimum = String(props.min ?? '').slice(0,10), maximum = String(props.max ?? '').slice(0,10);
  function show() {
    if (!input.current || input.current.matches(':disabled') || props.readOnly) return;
    const value = input.current.value;
    const now = new Date();
    let initial = (hasDate && value.slice(0,10)) || iso(now);
    if (minimum && initial < minimum) initial = minimum;
    if (maximum && initial > maximum) initial = maximum;
    setDay(initial);
    const clock = (hasTime && value.split('T').pop()) || '00:00';
    const [h,m] = clock.split(':');
    setHour(h); setMinute(m); setOpen(true);
  }
  useLayoutEffect(() => {
    if (!open || !dialog.current || !input.current) return;
    const el = dialog.current;
    el.showModal();
    const anchor = input.current.getBoundingClientRect();
    el.style.setProperty('--left', Math.max(8,Math.min(anchor.left,innerWidth-el.offsetWidth-8))+'px');
    el.style.setProperty('--top', Math.max(8,anchor.bottom+el.offsetHeight+8<=innerHeight ? anchor.bottom+4 : anchor.top-el.offsetHeight-4)+'px');
    el.querySelector<HTMLElement>('[aria-pressed=true],input')?.focus();
  },[open]);
  function move(y:number,m:number) {
    const date=localDate(y,m-1,1);
    date.setDate(Math.min(Number(day.slice(-2)),localDate(y,m,0).getDate()));
    const next=iso(date);
    setDay(minimum && next<minimum ? minimum : maximum && next>maximum ? maximum : next);
  }
  function save() {
    const el=input.current;
    if(!el || !dialog.current?.querySelector('form')?.reportValidity()) return;
    const time=pad(Number(hour))+':'+pad(Number(minute));
    const value=props.type==='date'?day:props.type==='time'?time:day+'T'+time;
    // Notify React and native form consumers through the same input as manual entry.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value')!.set!.call(el,value);
    el.dispatchEvent(new Event('input',{bubbles:true}));
    dialog.current.close();
  }
  const first = localDate(year,month-1,1);
  const yearStart = Math.min(year || 1900,Number(minimum.slice(0,4)) || 1900);
  const yearEnd = Math.max(year || 0,Number(maximum.slice(0,4)) || new Date().getFullYear()+20);
  return <span className={styles.field}>
    <input {...props} ref={input} onClick={e=>{props.onClick?.(e);if(!e.defaultPrevented){e.preventDefault();show()}}}/>
    <button type="button" ref={button} className={styles.pilih} disabled={props.disabled || props.readOnly} aria-label={title} aria-haspopup="dialog" aria-expanded={open} onClick={show}>
      {hasDate?<CalendarDays size={17}/>:<Clock size={17}/>}
    </button>
    {open && createPortal(<dialog ref={dialog} aria-label={title} className={styles.dialog}
      onClose={()=>{setOpen(false);button.current?.focus()}}
      onClick={e=>{if(e.target===dialog.current){const r=e.currentTarget.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)e.currentTarget.close()}}}>
      <form onSubmit={e=>{e.preventDefault();e.stopPropagation();save()}}>
      <div className={styles.contents}>
      {hasDate && <div className={styles.calendar}>
        <div className={styles.nav}>
          <button type="button" aria-label="Bulan sebelumnya" disabled={day.slice(0,7)===(minimum||'0001-01').slice(0,7)} onClick={()=>move(year,month-1)}>‹</button>
          <select aria-label="Bulan" value={month} onChange={e=>move(year,Number(e.target.value))}>{months.map((name,i)=><option key={name} value={i+1}>{name}</option>)}</select>
          <select aria-label="Tahun" value={year} onChange={e=>move(Number(e.target.value),month)}>{Array.from({length:yearEnd-yearStart+1},(_,i)=><option key={i}>{yearEnd-i}</option>)}</select>
          <button type="button" aria-label="Bulan berikutnya" disabled={!!maximum && day.slice(0,7)===maximum.slice(0,7)} onClick={()=>move(year,month+1)}>›</button>
        </div><div className={styles.grid}>
          {['Min','Sen','Sel','Rab','Kam','Jum','Sab'].map(label=><small key={label}>{label}</small>)}
          {Array.from({length:first.getDay()},(_,i)=><span key={'pad'+i}/>)}
          {Array.from({length:localDate(year,month,0).getDate()},(_,i)=>{
            const value=iso(localDate(year,month-1,i+1));
            return <button type="button" key={value} aria-label={i+1+' '+months[month-1]+' '+year} aria-pressed={day===value}
              aria-current={value===iso(new Date())?'date':undefined} disabled={!!((minimum && value<minimum)||(maximum && value>maximum))} onClick={()=>setDay(value)}>{i+1}</button>
          })}
        </div>
      </div>}
      {hasTime && <div className={styles.clock}>
        <label>Jam<input type="number" inputMode="numeric" required min={0} max={23} value={hour} onChange={e=>setHour(e.target.value)}/></label>
        <label>Menit<input type="number" inputMode="numeric" required min={0} max={59} value={minute} onChange={e=>setMinute(e.target.value)}/></label>
      </div>}</div>
      <div className={styles.actions}><button type="button" onClick={()=>dialog.current?.close()}>Batal</button><button className={styles.submit} type="submit">Terapkan</button></div>
      </form></dialog>, document.body)}
  </span>;
}
