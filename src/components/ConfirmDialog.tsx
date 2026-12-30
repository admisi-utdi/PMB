'use client';

import {useId,useLayoutEffect,useRef,type ReactNode} from 'react';
import {CircleHelp,TriangleAlert} from 'lucide-react';

type ConfirmDialogProps={
 open:boolean;
 title:string;
 description:string;
 children?:ReactNode;
 confirmLabel:string;
 cancelLabel?:string;
 busy?:boolean;
 confirmDisabled?:boolean;
 danger?:boolean;
 alertOnly?:boolean;
 onConfirm:()=>void;
 onCancel:()=>void;
};

export function ConfirmDialog({open,title,description,children,confirmLabel,cancelLabel='Batal',busy=false,confirmDisabled=false,danger=false,alertOnly=false,onConfirm,onCancel}:ConfirmDialogProps){
 const ref=useRef<HTMLDialogElement>(null);
 const titleId=useId();
 const descriptionId=useId();
 useLayoutEffect(()=>{
  const dialog=ref.current;
  if(!open||!dialog)return;
  const previous=document.activeElement;
  if(!dialog.open)dialog.showModal();
  return ()=>{
   if(dialog.open)dialog.close();
   // React bisa melepas dialog sebelum browser sempat mengembalikan fokus.
   if(document.activeElement===document.body&&previous instanceof HTMLElement&&previous.isConnected){
    previous.focus({preventScroll:true});
   }
  };
 },[open]);
 if(!open)return null;
 return <dialog ref={ref} className="pmb-confirm-dialog" data-danger={danger} aria-labelledby={titleId} aria-describedby={descriptionId} onCancel={event=>{event.preventDefault();if(!busy)onCancel()}} onClick={event=>{if(event.target===event.currentTarget&&!busy)onCancel()}}>
  <div className="pmb-confirm-content">
   <span className="pmb-confirm-icon" aria-hidden="true">{danger||alertOnly?<TriangleAlert size={23} strokeWidth={1.8}/>:<CircleHelp size={23} strokeWidth={1.8}/>}</span>
   <span className="pmb-confirm-eyebrow">{alertOnly?'Periksa formulir':'Konfirmasi'}</span>
   <h2 id={titleId}>{title}</h2>
   {children?<div id={descriptionId}>{children}<p>{description}</p></div>:<p id={descriptionId}>{description}</p>}
   <div className="pmb-confirm-actions">
    {!alertOnly&&<button type="button" autoFocus disabled={busy} onClick={onCancel}>{cancelLabel}</button>}
    <button type="button" autoFocus={alertOnly} className={danger?'pmb-confirm-danger':'v2-primary'} disabled={busy||confirmDisabled} onClick={onConfirm}>{busy?'Memproses…':confirmLabel}</button>
   </div>
  </div>
 </dialog>;
}


