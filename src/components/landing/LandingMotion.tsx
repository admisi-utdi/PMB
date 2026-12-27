'use client';

import {useEffect,useRef,type ReactNode} from 'react';

const targets='[class$="-heading"], .landing-finder form, .landing-registration-timing, .landing-registration-followup, .landing-campus-location, .landing-contact-invite h2, .landing-contact-details, .landing-footer-wordmark, .landing-faq .lp-accordion, .landing-registration .lp-stepper, .landing-pathways-grid > *, .landing-programs-grid > *, .landing-testimonials-grid > *, .landing-campus-grid > *';

/** Progressive enhancement: content is visible even without JS/observer support. */
export function LandingMotion({children}:{children:ReactNode}){
 const root=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const element=root.current;
  if(!element||!('IntersectionObserver' in window))return;
  const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
  const seen=new WeakSet<Element>();
  const observer=new IntersectionObserver(entries=>{
   for(const entry of entries){
    if(!entry.isIntersecting||entry.intersectionRatio<.15)continue;
    const target=entry.target as HTMLElement;
    observer.unobserve(target);
    if(preference.matches||target.contains(document.activeElement))continue;
    target.classList.add('landing-motion-enter');
   }
  },{threshold:.15});
  const scan=()=>{
   element.querySelectorAll<HTMLElement>(targets).forEach(target=>{
    if(seen.has(target)||target.closest('#hero'))return;
    seen.add(target);
    const group=target.parentElement;
    if(group?.matches('.landing-pathways-grid,.landing-programs-grid,.landing-testimonials-grid')){
     const index=Array.from(group.children).indexOf(target);
     target.style.setProperty('--motion-delay',`${Math.min(index,5)*70}ms`);
    }
    // Do not hide or animate content already being read at initial render/hash navigation.
    const rect=target.getBoundingClientRect();
    if(rect.height&&rect.top<window.innerHeight&&rect.bottom>0)return;
    observer.observe(target);
   });
  };
  scan();
  const changes=new MutationObserver(scan);
  changes.observe(element,{childList:true,subtree:true});
  const reduce=()=>{if(preference.matches)element.querySelectorAll('.landing-motion-enter').forEach(target=>target.classList.remove('landing-motion-enter'))};
  const focus=(event:FocusEvent)=>{(event.target as HTMLElement).closest('.landing-motion-enter')?.classList.remove('landing-motion-enter')};
  preference.addEventListener('change',reduce);
  element.addEventListener('focusin',focus);
  return()=>{observer.disconnect();changes.disconnect();preference.removeEventListener('change',reduce);element.removeEventListener('focusin',focus)};
 },[]);
 return <div ref={root} className="landing-motion-root">{children}</div>;
}
