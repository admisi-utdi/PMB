'use client';

import {useEffect,useRef,useState} from 'react';
import dynamic from 'next/dynamic';

const ConfirmDialog=dynamic(()=>import('./ConfirmDialog').then(module=>module.ConfirmDialog),{ssr:false});

type ValidatedField=HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement;

function fieldName(field:ValidatedField){
 const label=field.labels?.[0]?.textContent?.replace(/\s+/g,' ').replace(/\s*\*\s*$/,'').trim();
 return label||field.getAttribute('aria-label')||'kolom ini';
}

function messageFor(field:ValidatedField){
 const name=fieldName(field);
 const validity=field.validity;
 if(validity.valueMissing)return field.type==='checkbox'?'Centang persetujuan sebelum melanjutkan.':`Isi ${name} terlebih dahulu.`;
 if(validity.typeMismatch)return field.type==='email'?`Periksa format ${name}. Contoh: nama@contoh.com.`:`Periksa format ${name}.`;
 if(validity.tooShort&&!(field instanceof HTMLSelectElement))return `${name} harus berisi minimal ${field.minLength} karakter.`;
 if(validity.tooLong&&!(field instanceof HTMLSelectElement))return `${name} tidak boleh lebih dari ${field.maxLength} karakter.`;
 if(validity.rangeUnderflow&&field instanceof HTMLInputElement)return `${name} harus bernilai minimal ${field.min}.`;
 if(validity.rangeOverflow&&field instanceof HTMLInputElement)return `${name} tidak boleh melebihi ${field.max}.`;
 if(validity.stepMismatch)return `Periksa nilai ${name}.`;
 if(validity.patternMismatch)return `Format ${name} belum sesuai. Periksa kembali isian Anda.`;
 if(validity.badInput)return `Masukkan nilai yang benar untuk ${name}.`;
 return `Periksa kembali ${name}.`;
}

export function NativeValidationDialog(){
 const [message,setMessage]=useState('');
 const firstInvalid=useRef<ValidatedField|null>(null);
 useEffect(()=>{
  function onInvalid(event:Event){
   if(!(event.target instanceof HTMLInputElement||event.target instanceof HTMLSelectElement||event.target instanceof HTMLTextAreaElement))return;
   if(event.target.form?.noValidate)return;
   event.preventDefault();
   if(firstInvalid.current)return;
   firstInvalid.current=event.target;
   setMessage(messageFor(event.target));
  }
  document.addEventListener('invalid',onInvalid,true);
  return()=>document.removeEventListener('invalid',onInvalid,true);
 },[]);
 function close(){
  const field=firstInvalid.current;
  firstInvalid.current=null;
  setMessage('');
  requestAnimationFrame(()=>field?.isConnected&&field.focus());
 }
 return <div className="app-shell native-validation-host">{message&&<ConfirmDialog open alertOnly title="Periksa isian formulir" description={message} confirmLabel="Mengerti" onCancel={close} onConfirm={close}/>}</div>;
}
