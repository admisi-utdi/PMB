import type {Metadata} from 'next';
import {PmbForgotPassword} from '@/components/PmbForgotPassword';

export const metadata:Metadata={title:'Lupa kata sandi PMB UTDI',robots:{index:false,follow:false}};
export default function Page(){return <PmbForgotPassword/>}
