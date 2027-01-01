import type {Metadata} from 'next';
import type {ReactNode} from 'react';
import {PortalShell} from '@/components/PortalShell';

export const metadata:Metadata={title:'Pengelola RPL | PMB UTDI',robots:{index:false,follow:false}};
export default function Layout({children}:{children:ReactNode}){return <PortalShell area="pengelola_rpl">{children}</PortalShell>}

