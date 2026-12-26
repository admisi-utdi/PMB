'use client';
import Image from 'next/image';
import {useId} from 'react';
import styles from './BrandedLoad.module.css';

type BrandedLoadProps={open:boolean;title?:string;message?:string};

/** Modal pemuatan berlogo UTDI; disiapkan untuk proses yang kelak membutuhkan penanda institusi. */
export function BrandedLoad({open,title='Sedang memproses',message='Mohon tunggu sebentar.'}:BrandedLoadProps){
 const id=useId();
 if(!open)return null;
 return <div className={styles.backdrop} role="dialog" aria-modal="true" aria-busy="true" aria-labelledby={`${id}-title`} aria-describedby={`${id}-message`}>
  <div className={styles.card}>
   <div className={styles.logoWrap}><Image src="/api/logo-utdi-1b" alt="Logo Universitas Teknologi Digital Indonesia" width={68} height={68} unoptimized priority/></div>
   <span className={styles.orbit} aria-hidden="true"/>
   <strong id={`${id}-title`}>{title}</strong>
   <p id={`${id}-message`}>{message}</p>
   <small>PMB · Universitas Teknologi Digital Indonesia</small>
  </div>
 </div>;
}
