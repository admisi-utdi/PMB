'use client';
import {useEffect,useRef,useState} from 'react';

const numberFormat=new Intl.NumberFormat('id-ID');

export function StatBlock({value,label,countUp=false,groupDigits=true}:{value:string;label:string;countUp?:boolean;groupDigits?:boolean}){
 const ref=useRef<HTMLDivElement>(null);
 const [display,setDisplay]=useState(value);
 useEffect(()=>{
  setDisplay(value);
  if(!countUp||!ref.current||!/^\d+$/.test(value)||!('IntersectionObserver' in window))return;
  const preference=matchMedia('(prefers-reduced-motion: reduce)');
  let frame=0;
  const finish=()=>{cancelAnimationFrame(frame);setDisplay(value)};
  const observer=new IntersectionObserver(entries=>{
   if(!entries.some(entry=>entry.isIntersecting&&entry.intersectionRatio>=.15))return;
   observer.disconnect();
   if(preference.matches)return;
   const start=performance.now();
   const tick=(now:number)=>{const progress=Math.min((now-start)/1200,1);setDisplay(String(Math.round(Number(value)*(1-Math.pow(1-progress,3)))));if(progress<1)frame=requestAnimationFrame(tick)};
   frame=requestAnimationFrame(tick);
  },{threshold:.15});
  const changed=()=>{if(preference.matches){observer.disconnect();finish()}};
  observer.observe(ref.current);
  preference.addEventListener('change',changed);
  return()=>{observer.disconnect();cancelAnimationFrame(frame);preference.removeEventListener('change',changed)};
 },[countUp,value]);
 const format=(text:string)=>groupDigits&&/^\d+$/.test(text)?numberFormat.format(Number(text)):text;
 return <div ref={ref} className="lp-stat"><strong aria-label={countUp?format(value):undefined}>{countUp?<span className="lp-stat-count" aria-hidden="true">{format(display)}</span>:value}</strong><span>{label}</span></div>;
}

