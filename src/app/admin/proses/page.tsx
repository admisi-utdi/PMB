import {ProsesPmb} from '@/components/ProsesPmb';
import type {TahapProses} from '@/lib/proses-pmb';

export default async function Page({searchParams}:{searchParams:Promise<{tahun?:string;tahap?:string;gelombang?:string;prodi?:string}>}){
 const {tahun,tahap,gelombang,prodi}=await searchParams;
 const periode=typeof tahun==='string'&&/^\d{4}$/.test(tahun)?Number(tahun):undefined;
 const awal=(['pemeriksaan','pembayaran','nim','selesai','ditolak'] as TahapProses[]).find(t=>t===tahap)??'semua';
 const namaGelombang=periode&&typeof gelombang==='string'?gelombang:undefined;
 const kodeProdi=periode&&typeof prodi==='string'?prodi:undefined;
 return <ProsesPmb key={JSON.stringify([periode,awal,namaGelombang,kodeProdi])} area="admin"
  tahun={periode} awal={awal} namaGelombang={namaGelombang} kodeProdi={kodeProdi}/>;
}
