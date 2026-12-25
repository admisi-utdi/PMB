import type {Metadata} from 'next';
import {PmbVerifyEmail} from '@/components/PmbVerifyEmail';

export const metadata:Metadata={title:'Verifikasi email akun PMB UTDI',robots:{index:false,follow:false}};
export default function Page(){return <PmbVerifyEmail/>}
