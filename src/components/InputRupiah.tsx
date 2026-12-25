'use client';
import {useEffect,useState} from 'react';
export const formatNominal=(nilai:number|null)=>nilai==null?'':new Intl.NumberFormat('id-ID',{maximumFractionDigits:0}).format(nilai);
export function InputRupiah({nilai,ubah,label,disabled=false,kosong=false}:{nilai:number|null;ubah:(nilai:number|null)=>void;label:string;disabled?:boolean;kosong?:boolean}){
 const [teks,setTeks]=useState(formatNominal(nilai));
 useEffect(()=>setTeks(formatNominal(nilai)),[nilai]);
 return <input aria-label={label} inputMode="numeric" type="text" disabled={disabled} value={teks} onChange={e=>{const angka=e.target.value.replace(/\D/g,'');const n=angka?Number(angka):kosong?null:0;if(n!==null&&!Number.isSafeInteger(n))return;setTeks(formatNominal(n));ubah(n)}}/>;
}
