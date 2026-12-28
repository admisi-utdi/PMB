import {PmbV2} from '@/components/PmbV2';

type Params = Promise<{tampilan?: string | string[]}>;

export default async function Page({searchParams}: {searchParams: Params}) {
 const {tampilan} = await searchParams;
 const bagian = tampilan === 'pemeriksaan' || tampilan === 'status' ? tampilan : undefined;
 return <PmbV2 halaman="operator" bagian={bagian}/>;
}
