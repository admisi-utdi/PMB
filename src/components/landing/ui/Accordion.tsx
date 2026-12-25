'use client';

import {useState,type ReactNode} from 'react';
import {ChevronDown} from 'lucide-react';

export type AccordionItem={id:string;title:string;content:ReactNode};

export function Accordion({items}:{items:AccordionItem[]}){
 const [open,setOpen]=useState<string|null>(null);
 return <div className="lp-accordion">
  {items.map(item=>{
   const expanded=open===item.id;
   const panelId=`lp-accordion-${item.id}`;
   return <section className="lp-accordion-item" key={item.id}>
    <h3><button type="button" aria-expanded={expanded} aria-controls={panelId} onClick={()=>setOpen(expanded?null:item.id)}>{item.title}<ChevronDown size={20} strokeWidth={1.75} aria-hidden="true"/></button></h3>
    <div id={panelId} role="region" aria-label={item.title} className="lp-accordion-panel" data-open={expanded} inert={!expanded}>
     <div><div className="lp-accordion-content">{item.content}</div></div>
    </div>
   </section>;
  })}
 </div>;
}
