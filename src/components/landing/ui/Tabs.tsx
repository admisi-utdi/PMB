'use client';

import {useId,useState,type ReactNode} from 'react';
import {pindahTabDenganKeyboard} from '@/lib/tab-keyboard';

export type TabItem={id:string;label:string;content:ReactNode};

export function Tabs({items,label}:{items:TabItem[];label:string}){
 const prefix=useId();
 const [selected,setSelected]=useState(items[0]?.id);
 const active=items.find(item=>item.id===selected)??items[0];
 if(!active)return null;
 return <div className="lp-tabs">
  <div className="lp-tabs-list" role="tablist" aria-label={label} onKeyDown={pindahTabDenganKeyboard}>
   {items.map(item=><button key={item.id} type="button" role="tab" className="lp-tabs-trigger"
    id={prefix+'-tab-'+item.id} aria-controls={prefix+'-panel-'+item.id}
    aria-selected={active.id===item.id} tabIndex={active.id===item.id?0:-1}
    data-state={active.id===item.id?'active':'inactive'} onClick={()=>setSelected(item.id)}>{item.label}</button>)}
  </div>
  {items.map(item=><div key={item.id} className="lp-tabs-panel" role="tabpanel" tabIndex={active.id===item.id?0:-1}
   hidden={active.id!==item.id} id={prefix+'-panel-'+item.id} aria-labelledby={prefix+'-tab-'+item.id}>
   {active.id===item.id&&item.content}
  </div>)}
 </div>;
}
