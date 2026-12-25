'use client';

import {useEffect,useState} from 'react';
import Link from 'next/link';
import {MessageCircle} from 'lucide-react';

export function StickyCta({heroId='hero',registerHref,registerLabel='Daftar Sekarang',whatsappHref}:{heroId?:string;registerHref:string;registerLabel?:string;whatsappHref:string}){
 const [heroPassed,setHeroPassed]=useState(false);
 const [footerVisible,setFooterVisible]=useState(false);
 useEffect(()=>{
  const hero=document.getElementById(heroId);
  const footer=document.querySelector('.landing-footer');
  if(!hero||!footer||!('IntersectionObserver' in window))return;
  const heroObserver=new IntersectionObserver(([entry])=>setHeroPassed(!entry.isIntersecting&&entry.boundingClientRect.bottom<=0));
  const footerObserver=new IntersectionObserver(([entry])=>setFooterVisible(entry.isIntersecting));
  heroObserver.observe(hero);
  footerObserver.observe(footer);
  return()=>{heroObserver.disconnect();footerObserver.disconnect()};
 },[heroId]);
 if(!heroPassed||footerVisible)return null;
 return <aside className="lp-sticky-cta" aria-label="Tindakan pendaftaran">
  <Link prefetch={false} className="lp-sticky-register" href={registerHref}>{registerLabel}</Link>
  <a className="lp-sticky-whatsapp" href={whatsappHref} target="_blank" rel="noopener noreferrer" aria-label="Chat WhatsApp Admisi (tab baru)"><MessageCircle size={24} strokeWidth={1.75} aria-hidden="true"/></a>
 </aside>;
}
