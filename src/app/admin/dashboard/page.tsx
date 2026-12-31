import {DashboardAdmin} from '@/components/DashboardAdmin';
import {Suspense} from 'react';
import {SkeletonLoader} from '@/components/SkeletonLoader';

export default function Page(){
  return <Suspense fallback={<SkeletonLoader label="Memuat Dashboard PMB"/>}><DashboardAdmin/></Suspense>;
}
