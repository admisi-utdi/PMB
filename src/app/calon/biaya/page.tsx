'use client';

import Link from 'next/link';
import {useEffect,useMemo,useState} from 'react';
import {useAkunPortal} from '@/components/PortalShell';
import {usePembaruanCalon} from '@/components/usePembaruanCalon';
import {SkeletonLoader} from '@/components/SkeletonLoader';
import {Rincian,uang,type Harga} from '@/components/RincianBiaya';
import {RincianPaket,type Quote} from '@/components/PackageDetails';
import {RingkasanIndividual} from '@/components/TarifIndividual';
import {createPmbClient} from '@/lib/supabase';
import {nominalVoucherKip,registrasiDitanggungKip} from '@/lib/pembayaran-pmb';

type Pembiayaan={
 id:string;nomor:string;kode_prodi:string;status:string;mundur_pada:string|null;
 hasil_pembiayaan:string|null;paket_biaya_id:string|null;
 cara_bayar_s2:string|null;verifikasi_biaya_s2:boolean|null;
 rincian_biaya:(Harga&{kelompok?:string})|Quote|null;
};

function Biaya({data,ditanggung}:{data:Pembiayaan;ditanggung?:number}){
 const harga=data.rincian_biaya;
 if(!harga)return <p>Rincian biaya belum tersedia.</p>;
 if(registrasiDitanggungKip(data))return <>
  <div className="calon-tagihan-summary">
   <h3>Pembiayaan KIP Kuliah (100%)</h3>
   <span className="calon-tagihan-status is-paid">Lunas</span>
  </div>
  <dl className="pembiayaan-kip">
   <div><dt>Biaya pendaftaran</dt><dd>{uang(harga.biaya_daftar)}</dd></div>
   {ditanggung!=null&&<>
    <div><dt>Tarif registrasi</dt><dd>{uang(ditanggung)}</dd></div>
    <div><dt>Ditanggung KIP Kuliah</dt><dd>{uang(ditanggung)}</dd></div>
   </>}
   <div><dt>Kewajiban registrasi Anda</dt><dd>Rp0</dd></div>
  </dl>
  <p className="v2-note">Biaya registrasi ditanggung sepenuhnya oleh KIP Kuliah. Anda tidak perlu melakukan pembayaran registrasi.</p>
 </>;
 if('individual' in harga&&harga.individual)return <RingkasanIndividual plan={harga.individual}/>;
 if(data.paket_biaya_id||'paket_id' in harga)return <RincianPaket harga={harga as Quote}/>;
 if(!harga.skema_s2&&!Array.isArray(harga.rincian))return <p>Rincian biaya belum tersedia.</p>;
 return <>
  {data.cara_bayar_s2&&!data.verifikasi_biaya_s2&&<p className="v2-note">Potongan S2 masih diperiksa. Tagihan kuliah final belum terbit.</p>}
  {data.status!=='diterima'&&<p className="v2-note">Biaya kuliah ini masih berupa perkiraan. Nominal akhir mengikuti hasil verifikasi Admisi.</p>}
  <Rincian harga={harga}/>
 </>;
}

export default function Page(){
 const akun=useAkunPortal(),versi=usePembaruanCalon();
 const db=useMemo(()=>createPmbClient(),[]);
 const [daftar,setDaftar]=useState<(Pembiayaan&{prodi:string;ditanggung?:number})[]|null>(null);
 const [galat,setGalat]=useState(false);
 useEffect(()=>{
  if(!akun?.id)return;
  let aktif=true;
  async function baca(pengguna:string){
   const [biaya,prodi]=await Promise.all([
    db.from('pendaftaran').select('id,nomor,kode_prodi,status,mundur_pada,hasil_pembiayaan,paket_biaya_id,cara_bayar_s2,verifikasi_biaya_s2,rincian_biaya')
     .eq('pengguna_id',pengguna).order('dikirim_pada',{ascending:false}),
    db.from('program_studi').select('kode,nama,jenjang')
   ]);
   if(biaya.error)throw biaya.error;
   const rows=(biaya.data??[]) as Pembiayaan[];
   const penerima=rows.filter(registrasiDitanggungKip).map(p=>p.id);
   const nominal=new Map<string,number>();
   if(penerima.length){
    const tagihan=await db.from('tagihan').select('pendaftaran_id,jenis,nominal,status,pembayar,rincian')
     .in('pendaftaran_id',penerima).eq('jenis','kuliah_pertama');
    if(tagihan.error)throw tagihan.error;
    for(const t of tagihan.data??[]){
     const nilai=nominalVoucherKip(t);
     if(nilai!==null)nominal.set(t.pendaftaran_id,nilai);
    }
   }
   if(!aktif)return;
   setGalat(false);
   setDaftar(rows.map(p=>{
    const studi=prodi.data?.find(x=>x.kode===p.kode_prodi);
    return {...p,prodi:studi?[studi.jenjang,studi.nama].join(' '):p.kode_prodi,ditanggung:nominal.get(p.id)};
   }));
  }
  void baca(akun.id).catch(()=>{if(aktif)setGalat(true)});
  return()=>{aktif=false};
 },[db,akun?.id,versi]);
 return <main className="v2-main pembayaran-calon">
  <h1>Rincian pembiayaan</h1>
  <Link className="v2-back-link" href="/calon">← Kembali ke Beranda</Link>
  {galat?<p role="alert" className="v2-error">Rincian pembiayaan belum dapat dimuat. Silakan muat ulang halaman.</p>:
   !daftar?<SkeletonLoader label="Memuat rincian pembiayaan"/>:
   daftar.length===0?<p className="v2-panel">Belum ada pendaftaran.</p>:
   daftar.map(p=><section key={p.id} className="v2-panel">
    <h2>{p.prodi} · {p.nomor}</h2>
    <Biaya data={p} ditanggung={p.ditanggung}/>
   </section>)}
 </main>;
}
