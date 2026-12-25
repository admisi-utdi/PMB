'use client';

import * as TabsPrimitive from '@radix-ui/react-tabs';
import type {ReactNode} from 'react';

export type TabItem={id:string;label:string;content:ReactNode};

export function Tabs({items,label}:{items:TabItem[];label:string}){
 if(!items.length)return null;
 return <TabsPrimitive.Root className="lp-tabs" defaultValue={items[0].id}>
  <TabsPrimitive.List className="lp-tabs-list" aria-label={label}>
   {items.map(item=><TabsPrimitive.Trigger key={item.id} className="lp-tabs-trigger" value={item.id}>{item.label}</TabsPrimitive.Trigger>)}
  </TabsPrimitive.List>
  {items.map(item=><TabsPrimitive.Content key={item.id} className="lp-tabs-panel" value={item.id}>{item.content}</TabsPrimitive.Content>)}
 </TabsPrimitive.Root>;
}
