import type {Metadata} from 'next';
import Link from 'next/link';
import {RplHasilBaca} from '@/components/rpl/RplHasilBaca';

export const metadata:Metadata={title:'Hasil asesmen RPL',robots:{index:false,follow:false}};

export default async function Page({searchParams}:{searchParams:Promise<{asesmen?:string|string[]}>}){
  const {asesmen}=await searchParams;
  const valid=typeof asesmen==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(asesmen);
  return <div className="v2"><main className="v2-main">
    <h1>Hasil asesmen RPL</h1>
    <section className="v2-panel">
      <p>Jika belum masuk, gunakan akun PMB yang berhak, lalu buka kembali tautan dari QR.</p>
      <Link href="/masuk">Masuk ke PMB</Link>
      {valid?<RplHasilBaca key={asesmen} id={asesmen} identitas/>:<p role="alert">Tautan hasil tidak valid.</p>}
    </section>
  </main></div>;
}
