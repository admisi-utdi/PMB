import type {Metadata} from 'next';
export const metadata:Metadata={robots:{index:false,follow:false}};
import {PortalShell} from '@/components/PortalShell';
import type {ReactNode} from 'react';
export default function Layout({children}:{children:ReactNode}){return <PortalShell area='operator'>{children}</PortalShell>;}
