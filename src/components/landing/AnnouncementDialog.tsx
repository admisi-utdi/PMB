'use client';

import {useEffect,useId,useRef,useState} from 'react';
import {safeCmsImage,safeCmsLink,type Announcement} from '@/lib/cms-content';

export function AnnouncementDialog({item,onClose,preview}:{item:Announcement;onClose:()=>void;preview?:'desktop'|'mobile'|'landing'}){
 const dialog=useRef<HTMLDialogElement>(null);
 const titleId=useId();
 const bodyId=useId();
 const href=typeof item.href==='string'?item.href.trim():'';
 const image=typeof item.imageUrl==='string'?item.imageUrl.trim():'';
 const linkLabel=typeof item.linkLabel==='string'?item.linkLabel.trim():'';
 function dismiss(){
  dialog.current?.close();
  onClose();
 }

 useEffect(()=>{
  const element=dialog.current;
  if(element&&!element.open)element.showModal();
 },[]);

 return <dialog ref={dialog} className="cms-announcement-dialog" data-preview={preview}
  aria-labelledby={titleId} aria-describedby={item.body?bodyId:undefined} onCancel={event=>{event.preventDefault();dismiss()}}>
  <div className="cms-announcement-dialog-head">
   <span>Pengumuman PMB</span>
   <button type="button" className="cms-announcement-close" autoFocus aria-label="Tutup pengumuman" onClick={dismiss}>×</button>
  </div>
  {image&&safeCmsImage(image)&&
   // CMS accepts public URLs without requiring a Next.js image host allowlist.
   <img className="cms-announcement-image" src={image} alt={item.imageAlt??''} referrerPolicy="no-referrer"/>}
  <div className="cms-announcement-dialog-content">
   <h2 id={titleId}>{item.title}</h2>
   {item.body&&<p id={bodyId}>{item.body}</p>}
   <div className="cms-announcement-dialog-actions">
    {href&&safeCmsLink(href)&&<a className="cms-announcement-cta" href={href}
     onClick={event=>{if(preview)event.preventDefault();else dismiss()}}>{linkLabel||'Selengkapnya'}</a>}
    <button type="button" onClick={dismiss}>Lanjut ke situs</button>
   </div>
  </div>
 </dialog>;
}

export function LandingAnnouncement({item,preview}:{item:Announcement;preview:boolean}){
 const [show,setShow]=useState(false);
 const key='pmb:announcement-dismissed:'+item.id;
 useEffect(()=>{
  if(preview){setShow(true);return}
  try{setShow(localStorage.getItem(key)!=='1')}
  catch{setShow(true)}
 },[key,preview]);
 if(!show)return null;
 return <AnnouncementDialog item={item} preview={preview?'landing':undefined} onClose={()=>{
  if(!preview)try{localStorage.setItem(key,'1')}catch{}
  setShow(false);
 }}/>;
}
