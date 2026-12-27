'use client';

import {useLayoutEffect,useRef,useState,type CSSProperties} from 'react';

export function useSlidingPill<T extends HTMLElement>(active:string,enabled=true){
 const ref=useRef<T>(null);
 const [style,setStyle]=useState<CSSProperties>({opacity:0});
 useLayoutEffect(()=>{
  const track=ref.current;
  if(!track)return;
  const update=()=>{
   const selected=track.querySelector<HTMLElement>('[aria-selected="true"], [aria-current="page"]');
   if(!selected){setStyle(previous=>({...previous,opacity:0}));return;}
   const outer=track.getBoundingClientRect(),inner=selected.getBoundingClientRect();
   setStyle({width:inner.width,height:inner.height,transform:`translate3d(${inner.left-outer.left+track.scrollLeft}px,${inner.top-outer.top+track.scrollTop}px,0)`,opacity:1});
  };
  update();
  const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(update);
  observer?.observe(track);
  track.querySelectorAll<HTMLElement>('[role="tab"], a').forEach(item=>observer?.observe(item));
  window.addEventListener('resize',update);
  return()=>{observer?.disconnect();window.removeEventListener('resize',update)};
 },[active,enabled]);
 return {ref,style};
}
