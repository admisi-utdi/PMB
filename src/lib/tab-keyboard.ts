import type {KeyboardEvent} from 'react';

export function pindahTabDenganKeyboard(event:KeyboardEvent<HTMLDivElement>){
 const langkah=event.key==='ArrowRight'?1:event.key==='ArrowLeft'?-1:0;
 if(!langkah&&event.key!=='Home'&&event.key!=='End')return;
 const tabs=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="tab"]:not(:disabled)'));
 const index=tabs.indexOf(event.target as HTMLButtonElement);
 if(index<0)return;
 const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+langkah+tabs.length)%tabs.length;
 event.preventDefault();
 tabs[next].focus();
 tabs[next].click();
}
