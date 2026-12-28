'use client';

import {Children,cloneElement,isValidElement,useId,type ComponentPropsWithoutRef,type ReactElement,type ReactNode} from 'react';
import styles from './LabelIsian.module.css';

type Props=ComponentPropsWithoutRef<'label'>&{petunjuk:ReactNode};
type Kontrol=ReactElement<{'aria-label'?:string;'aria-labelledby'?:string;'aria-describedby'?:string}>;

/** Petunjuk selalu terlihat dan dibacakan sebagai deskripsi, terpisah dari nama isian. */
export function LabelIsian({petunjuk,children,...props}:Props){
 const id=useId();
 const bagian=Children.toArray(children);
 const awal=bagian.findIndex(child=>isValidElement(child)&&typeof child.type==='string'&&['input','select','textarea'].includes(child.type));
 const kontrol=bagian.map(child=>{
  if(!isValidElement(child)||typeof child.type!=='string'||!['input','select','textarea'].includes(child.type))return child;
  const el=child as Kontrol;
  return cloneElement(el,{
   'aria-labelledby':el.props['aria-labelledby']??(el.props['aria-label']?undefined:`${id}-label`),
   'aria-describedby':[el.props['aria-describedby'],`${id}-help`].filter(Boolean).join(' '),
  });
 });
 return <label {...props}>{awal>0?<><span id={`${id}-label`}>{bagian.slice(0,awal)}</span>{kontrol.slice(awal)}</>:kontrol}<small id={`${id}-help`} className={styles.petunjuk}>{petunjuk}</small></label>;
}
