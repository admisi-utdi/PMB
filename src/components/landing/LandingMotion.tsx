'use client';

import {useEffect,useRef,type ReactNode} from 'react';

const targets='[class$="-heading"], .landing-finder form, .landing-registration-timing, .landing-registration-followup, .landing-campus-location, .landing-contact-invite h2, .landing-contact-details, .landing-footer-wordmark, .landing-faq .lp-accordion, .landing-registration .lp-stepper, .landing-pathways-grid > *, .landing-programs-grid > *, .landing-testimonials-grid > *, .landing-campus-grid > *';

/** Progressive enhancement: content is visible even without JS/observer support. */
export function LandingMotion({children}:{children:ReactNode}){
 const root=useRef<HTMLDivElement>(null);
 const progress=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  // Wheel smoothing belongs to the public landing route only. Touch and keyboard stay native.
  const eligible=window.matchMedia('(min-width: 901px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  let alive=true;
  let instance:import('lenis').default|null=null;
  const update=async()=>{
   if(!eligible.matches){instance?.destroy();instance=null;return}
   if(instance)return;
   const {default:Lenis}=await import('lenis');
   if(!alive||!eligible.matches||instance)return;
   instance=new Lenis({autoRaf:true,autoToggle:true,lerp:0.12,smoothWheel:true,
    syncTouch:false,allowNestedScroll:true,anchors:true,stopInertiaOnNavigate:true});
  };
  const sync=()=>{void update()};
  const restore=()=>requestAnimationFrame(()=>instance?.reset());
  eligible.addEventListener('change',sync);
  window.addEventListener('popstate',restore);
  window.addEventListener('pageshow',restore);
  sync();
  return()=>{alive=false;eligible.removeEventListener('change',sync);window.removeEventListener('popstate',restore);
   window.removeEventListener('pageshow',restore);instance?.destroy()};
 },[]);
 useEffect(()=>{
  const bar=progress.current;if(!bar)return;
  let frame=0;
  const update=()=>{
   frame=0;
   const doc=document.documentElement;
   const length=doc.scrollHeight-doc.clientHeight;
   const ratio=length>0?Math.min(1,Math.max(0,window.scrollY/length)):0;
   bar.style.transform=`scaleX(${ratio})`;
  };
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(update)};
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule);
  window.addEventListener('pageshow',schedule);
  // CMS data, images and expanded accordions can change the document height.
  const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(schedule):null;
  observer?.observe(document.documentElement);
  if(document.body)observer?.observe(document.body);
  schedule();
  return()=>{
   window.removeEventListener('scroll',schedule);window.removeEventListener('resize',schedule);
   window.removeEventListener('pageshow',schedule);observer?.disconnect();if(frame)cancelAnimationFrame(frame);
  };
 },[]);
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
 return <div ref={root} className="landing-motion-root"><div className="landing-scroll-progress" aria-hidden="true"><div ref={progress}/></div>{children}</div>;
}
