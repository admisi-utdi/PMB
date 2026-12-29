'use client';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {SuratPenerimaanButton} from './SuratPenerimaanButton';
import {createPmbClient} from '@/lib/supabase';

type Dokumen={pendaftaran_id:string;nim:string;id_drive:string|null;nama_berkas:string|null};
type Baris={id:string;nomor:string;status:string;mundur_pada:string|null;terbit:boolean;aktif:boolean;adaPdf:boolean;kurangBayar:boolean;dokumen?:Dokumen};
export function BuktiNim(){
 const db=useMemo(()=>createPmbClient(),[]);
 const [data,setData]=useState<Baris[]>([]),[muat,setMuat]=useState(true),[galat,setGalat]=useState('');
 useEffect(()=>{let hidup=true;void (async()=>{
  const {data:pendaftaran,error}=await db.from('pendaftaran').select('id,nomor,status,mundur_pada').order('dikirim_pada',{ascending:false});
  if(error)throw error;
  const rows=await Promise.all((pendaftaran??[]).map(async p=>{
   const [{data:status,error:galatStatus},{data:dokumen,error:galatDokumen},tagihan]=await Promise.all([
    db.rpc('status_nim_pmb',{p_pendaftaran:p.id}),
    db.from('penerbitan_nim_pmb').select('pendaftaran_id,nim,id_drive,nama_berkas').eq('pendaftaran_id',p.id).eq('status_nim','berlaku').maybeSingle(),
    db.from('tagihan').select('id').eq('pendaftaran_id',p.id).eq('jenis','kuliah_pertama').eq('pembayar','calon').gt('nominal',0).neq('status','lunas').limit(1)
   ]);
   if(galatStatus||galatDokumen||tagihan.error)throw galatStatus??galatDokumen??tagihan.error;
   return {...p,terbit:!!status?.[0]?.terbit,aktif:!!status?.[0]?.aktif,adaPdf:!!status?.[0]?.ada_pdf,kurangBayar:!!tagihan.data?.length,dokumen:dokumen as Dokumen|undefined};
  }));
  if(hidup)setData(rows);
 })().catch(e=>{if(hidup)setGalat(e&&typeof e==='object'&&'message' in e?String(e.message):'Status NIM belum dapat dibaca.')}).finally(()=>{if(hidup)setMuat(false)});return()=>{hidup=false}},[db]);
 return <main className="v2-main"><h1>Bukti registrasi dan NIM</h1><section className="v2-panel"><p>NIM diterbitkan petugas setelah pembayaran awal sah. Lengkapi data registrasi dan aktivasi NIM sebelum nomor serta PDF dapat dibuka.</p>{galat&&<p className="v2-error" role="alert">{galat}</p>}{muat?<p>Memuat status…</p>:!data.length?<p>Belum ada pendaftaran. <Link href="/calon/pendaftaran">Mulai pendaftaran</Link>.</p>:data.map(x=><div key={x.id}><h2>{x.nomor}</h2>{x.mundur_pada?<p>Pendaftaran telah ditutup. NIM dan bukti registrasi sebelumnya tidak berlaku.</p>:!x.terbit?<p>{x.status==='diterima'?'Pembayaran atau penerbitan NIM masih diproses.':'NIM tersedia setelah diterima dan pembayaran dikonfirmasi.'}</p>:!x.aktif&&x.kurangBayar?<p>Aktivasi NIM menunggu pelunasan registrasi. <Link href="/calon/tagihan">Lihat sisa tagihan</Link>.</p>:!x.aktif&&!x.adaPdf?<p>Bukti NIM sedang disiapkan petugas.</p>:!x.aktif?<p>NIM sudah diterbitkan. <Link href="/calon/registrasi">Lengkapi data dan aktivasi NIM</Link> untuk membukanya.</p>:<><p><strong>NIM aktif</strong>{x.dokumen?.nim&&<> · <b>{x.dokumen.nim}</b></>}</p>{x.adaPdf&&x.dokumen?.id_drive?<SuratPenerimaanButton jenis="nim" pendaftaranId={x.id}>Unduh bukti registrasi (PDF)</SuratPenerimaanButton>:<p>Bukti PDF sedang disiapkan.</p>}<p><Link href="/calon/registrasi#berkas-tahap3">Lihat pemeriksaan berkas Tahap 3</Link></p></>}</div>)}</section></main>;
}
