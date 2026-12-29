import type {Metadata} from 'next';
import {PmbResetPassword} from '@/components/PmbResetPassword';

export const metadata:Metadata={title:'Atur ulang kata sandi PMB UTDI',robots:{index:false,follow:false},referrer:'no-referrer'};
export default function Page(){return <PmbResetPassword/>}
