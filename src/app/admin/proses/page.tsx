import {ProsesPmb} from '@/components/ProsesPmb';
import type {TahapProses} from '@/lib/proses-pmb';

export default async function Page({searchParams}:{searchParams:Promise<{tahun?:string;tahap?:string}>}){
 const {tahun,tahap}=await searchParams;
 const periode=typeof tahun==='string'&&/^\d{4}$/.test(tahun)?Number(tahun):undefined;
 const awal=(['pemeriksaan','pembayaran','nim','selesai','ditolak'] as TahapProses[]).find(t=>t===tahap)??'semua';
 return <ProsesPmb key={`${periode}-${awal}`} area="admin" tahun={periode} awal={awal}/>;
}
