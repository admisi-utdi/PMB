import type {Metadata} from 'next';
import {NativeValidationDialog} from '@/components/NativeValidationDialog';
export const metadata:Metadata={robots:{index:false,follow:false},title:'Masuk akun PMB UTDI'};
export default function Layout({children}:{children:React.ReactNode}){return <>{children}<NativeValidationDialog/></>}
