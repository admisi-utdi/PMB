import type {Metadata} from 'next';
import type {ReactNode} from 'react';
import {PortalShell} from '@/components/PortalShell';

export const metadata: Metadata = {title: 'Asesmen RPL | PMB UTDI', robots: {index: false, follow: false}};
export default function Layout({children}: {children: ReactNode}) {
  return <PortalShell area="kaprodi">{children}</PortalShell>;
}
