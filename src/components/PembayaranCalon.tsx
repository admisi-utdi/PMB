'use client';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {createPmbClient} from '@/lib/supabase';
import {formatTanggalId} from '@/lib/format-tanggal-id';
import {useAkunPortal} from './PortalShell';
import {SkeletonLoader} from './SkeletonLoader';

type Pendaftaran={id:string;nomor:string;nama:string;status:string;kode_prodi:string};
type Tagihan={id:string;jenis:string;urutan:number;nominal:number;jatuh_tempo:string;status:string;nomor_keuangan:string|null;pembayar:string};
const namaTagihan:Record<string,string>={pendaftaran:'Biaya pendaftaran',kuliah_pertama:'Tagihan kuliah pertama',ipi:'Angsuran IPI',berkala:'Biaya kuliah berkala'};
const rupiah=(nilai:number)=>`Rp ${new Intl.NumberFormat('id-ID').format(nilai)}`;

export function PembayaranCalon(){
 const akun=useAkunPortal(),db=useMemo(()=>createPmbClient(),[]);
 const [pendaftaran,setPendaftaran]=useState<Pendaftaran|null>(null),[tagihan,setTagihan]=useState<Tagihan[]>([]),[muat,setMuat]=useState(true),[galat,setGalat]=useState('');
 useEffect(()=>{if(!akun?.id)return;let hidup=true;void(async()=>{
  const {data,error}=await db.from('pendaftaran').select('id,nomor,nama,status,kode_prodi').eq('pengguna_id',akun.id).order('dikirim_pada',{ascending:false}).limit(1);
  if(error)throw error;
  const p=(data?.[0]??null) as Pendaftaran|null;
  if(!p){if(hidup)setPendaftaran(null);return}
  const bill=await db.from('tagihan').select('id,jenis,urutan,nominal,jatuh_tempo,status,nomor_keuangan,pembayar').eq('pendaftaran_id',p.id).order('jatuh_tempo',{ascending:true});
  if(bill.error)throw bill.error;
  if(hidup){setPendaftaran(p);setTagihan((bill.data??[]) as Tagihan[])}
 })().catch(e=>{if(hidup)setGalat(e instanceof Error?e.message:'Pembayaran belum dapat dibaca.')}).finally(()=>{if(hidup)setMuat(false)});return()=>{hidup=false}},[akun?.id,db]);
 const diterima=pendaftaran?.status==='diterima';
 return <main className="v2-main pembayaran-calon"><h1>Pembayaran</h1>{galat&&<p className="v2-error" role="alert">{galat}</p>}{muat?<SkeletonLoader label="Memuat informasi pembayaran"/>:!pendaftaran?<section className="v2-panel"><p>Belum ada pendaftaran.</p><Link href="/calon/pendaftaran">Mulai pendaftaran</Link></section>:<>
  <section className="v2-panel"><p><b>{pendaftaran.nomor}</b> · {pendaftaran.nama}</p>{diterima?<><span className="calon-stage-badge">Anda diterima</span><h2>Tagihan resmi</h2><p>Gunakan nomor pembayaran dari Keuangan UTDI. Jika nomor belum tersedia, tunggu petunjuk resmi.</p></>:<><h2>Menunggu keputusan Admisi</h2><p>Tagihan kuliah resmi tersedia setelah Anda dinyatakan diterima. Nilai saat ini hanya perkiraan.</p><Link className="v2-primary" href="/calon/biaya">Lihat perkiraan biaya</Link></>}</section>
  {diterima&&<section className="v2-panel"><h2>Daftar tagihan</h2>{tagihan.length?<div className="calon-tagihan-list">{tagihan.map(t=><article key={t.id} className="calon-tagihan-item"><div><strong>{namaTagihan[t.jenis]??t.jenis}{t.urutan>1?` ${t.urutan}`:''}</strong><span>{rupiah(t.nominal)}</span></div><p>Status: <b>{t.status==='lunas'?'Lunas':'Belum lunas'}</b> · Jatuh tempo {formatTanggalId(t.jatuh_tempo)}</p><p>{t.nomor_keuangan?<>Nomor pembayaran: <b>{t.nomor_keuangan}</b></>:'Nomor pembayaran menunggu Keuangan UTDI'}</p></article>)}</div>:<p>Tagihan sedang disiapkan Keuangan UTDI.</p>}<div className="v2-toolbar calon-tagihan-links"><Link href="/calon/biaya">Lihat rincian biaya <span aria-hidden="true">→</span></Link><Link href="/calon/pendaftaran">Lihat pendaftaran & surat diterima <span aria-hidden="true">→</span></Link></div></section>}
 </>}</main>;
}
