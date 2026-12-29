import type {Metadata} from 'next';
import {RplPreview} from '@/components/rpl/RplPreview';

export const metadata: Metadata = {title: 'Pratinjau RPL'};

export default function Page() {
  return <RplPreview peranAwal="admisi"/>;
}
