'use client';

import {LoaderCircle} from 'lucide-react';
import type {ButtonHTMLAttributes,ReactNode} from 'react';

type ButtonProps=ButtonHTMLAttributes<HTMLButtonElement>&{
 variant?:'primary'|'secondary'|'ghost'|'whatsapp';
 size?:'md'|'lg';
 loading?:boolean;
 children:ReactNode;
};

export function Button({variant='primary',size='md',loading=false,disabled=false,className='',children,...props}:ButtonProps){
 return <button {...props} className={`lp-button lp-button-${variant} lp-button-${size} ${className}`.trim()} disabled={disabled||loading} aria-busy={loading||undefined}>
  {loading&&<LoaderCircle size={18} strokeWidth={1.75} className="lp-button-spinner" aria-hidden="true"/>}
  <span>{children}</span>
 </button>;
}
