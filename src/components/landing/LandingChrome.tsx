'use client';

import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {PaymentSafetyNotice} from './PaymentSafetyNotice';
import {useCms} from './CmsProvider';
import {SocialLinks} from './SocialLinks';

const links=[
  {href:'/',label:'Beranda'},
  {href:'/#informasi',label:'Informasi PMB'},
  {href:'/#program-studi',label:'Program Studi'},
  {href:'/#simulasi',label:'Pilihan & biaya'},
  {href:'/#beasiswa',label:'Beasiswa'},
  {href:'/#faq',label:'FAQ'},
];

export function LandingHeader(){
 const [open,setOpen]=useState(false);
 const header=useRef<HTMLElement>(null),toggle=useRef<HTMLButtonElement>(null);
 const [scrolled,setScrolled]=useState(false);
 useEffect(()=>{const update=()=>setScrolled(previous=>window.scrollY>80?true:window.scrollY<40?false:previous);update();window.addEventListener('scroll',update,{passive:true});return()=>window.removeEventListener('scroll',update)},[]);
 useEffect(()=>{
  if(!open)return;
  const background=Array.from(document.querySelectorAll<HTMLElement>('.landing-motion-root > main,.landing-motion-root > footer,.landing-skip'));
  const original=background.map(el=>el.inert);
  background.forEach(el=>{el.inert=true});
  const overflow=document.body.style.overflow;document.body.style.overflow='hidden';
  header.current?.querySelector<HTMLAnchorElement>('nav a')?.focus();
  const close=(event:KeyboardEvent)=>{
   if(event.key==='Escape'){event.preventDefault();setOpen(false);toggle.current?.focus()}
   if(event.key==='Tab'){
    const controls=Array.from(header.current?.querySelectorAll<HTMLElement>('button,a')??[]).filter(el=>el.getClientRects().length);
    const first=controls[0],last=controls[controls.length-1];
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus()}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus()}
   }
  };
  const desktop=matchMedia('(min-width:901px)');
  const resize=()=>{if(desktop.matches)setOpen(false)};
  desktop.addEventListener('change',resize);
  window.addEventListener('keydown',close);
  return()=>{window.removeEventListener('keydown',close);desktop.removeEventListener('change',resize);background.forEach((el,i)=>{el.inert=original[i]});document.body.style.overflow=overflow};
 },[open]);
 function navigate(href:string){setOpen(false);if(open){requestAnimationFrame(()=>{const id=href.split('#')[1];if(id){const target=document.getElementById(id);if(target){target.tabIndex=-1;target.focus();return}}toggle.current?.focus()})}}
 return <header ref={header} className={`landing-header${scrolled?' is-scrolled':''}`}>
  <div className="landing-header-inner">
   <Link prefetch={false} className="landing-brand" href="/" onClick={()=>setOpen(false)} aria-label="PMB UTDI — Beranda"><strong>UTDI</strong><span>PMB</span></Link>
   <button ref={toggle} className="landing-menu-toggle" type="button" aria-expanded={open} aria-controls="landing-navigation" onClick={()=>setOpen(!open)}>{open?'Tutup':'Menu'}</button>
   <nav id="landing-navigation" className={open?'landing-nav is-open':'landing-nav'} aria-label="Navigasi utama">
    {links.map(link=><Link prefetch={false} key={link.href} href={link.href} onClick={()=>navigate(link.href)}>{link.label}</Link>)}
    <Link prefetch={false} className="landing-login" href="/masuk" onClick={()=>setOpen(false)}>Masuk</Link>
    <Link prefetch={false} className="landing-cta" href="/buat-akun" onClick={()=>setOpen(false)}>Daftar Sekarang</Link>
   </nav>
  </div>
 </header>;
}

export function LandingFooter(){
 const {contact,social}=useCms();
 return <footer className="landing-footer">
  <div className="landing-footer-inner">
   <div className="landing-footer-about"><strong>PMB UTDI</strong><p>Universitas Teknologi Digital Indonesia<br/>{contact.address}</p><SocialLinks social={social} location="footer"/></div>
   <div><h2>Pendaftaran</h2><Link prefetch={false} href="/#informasi">Jadwal & syarat</Link><Link prefetch={false} href="/#alur-pendaftaran">Alur pendaftaran</Link><Link prefetch={false} href="/#simulasi">Pilihan & biaya</Link><Link prefetch={false} href="/buat-akun">Daftar Sekarang</Link></div>
   <div><h2>Bantuan</h2><Link prefetch={false} href="/#beasiswa">Beasiswa</Link><Link prefetch={false} href="/#kontak">Kontak admisi</Link><Link prefetch={false} href="/#faq">FAQ</Link><a href={`mailto:${encodeURIComponent(contact.email)}`}>Email admisi</a></div>
   <div><h2>Kampus</h2><Link prefetch={false} href="/#kehidupan-kampus">Kehidupan kampus</Link><a href="https://utdi.ac.id/">Situs UTDI</a><Link prefetch={false} href="/akakom-kini-utdi">AKAKOM kini UTDI</Link></div>
  </div>
  <PaymentSafetyNotice footer/>
  <div className="landing-footer-wordmark" aria-hidden="true"><img src="/images/utdi-wordmark-white.webp" alt="" width={1200} height={479} loading="lazy"/></div>
  <div className="landing-footer-bottom"><span>© {new Date().getFullYear()} UTDI</span><span>Versi {process.env.NEXT_PUBLIC_PMB_VERSION} · build {process.env.NEXT_PUBLIC_PMB_BUILD || 'drive-ta-38'}</span></div>
 </footer>;
}

export function LandingBackToTop(){
 const [visible,setVisible]=useState(false);
 useEffect(()=>{
  const update=()=>setVisible(window.scrollY>500);
  update();
  window.addEventListener('scroll',update,{passive:true});
  return()=>window.removeEventListener('scroll',update);
 },[]);
 if(!visible)return null;
 return <button className="landing-back-to-top" type="button" onClick={()=>window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}>↑ Kembali ke atas</button>;
}


