'use client';
import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {formatTanggalWaktuId} from '@/lib/format-tanggal-id';
import styles from './KoreksiPilihanPmb.module.css';
type Jurnal={id:string;alasan:string;dibuat_pada:string;dialihkan:number;kekurangan:number;kelebihan:number;pembayaran_asli:{id:string;nomor_referensi_keuangan?:string;nominal_dikonfirmasi?:number;tindakan:string}[];tagihan_lama:{id:string;jenis:string;nominal:number;nomor_keuangan?:string;status:string}[]};
const rp=(n:number)=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(n);
export function RiwayatRekonsiliasi({id}:{id:string}){
 const db=useMemo(()=>createPmbClient(),[]),[data,setData]=useState<Jurnal[]>([]),[galat,setGalat]=useState(false);
 useEffect(()=>{let hidup=true;void db.from('rekonsiliasi_penerimaan_pmb').select('id,alasan,dibuat_pada,dialihkan,kekurangan,kelebihan,pembayaran_asli,tagihan_lama').eq('pendaftaran_id',id).order('dibuat_pada',{ascending:false}).limit(20).then(({data,error})=>{if(hidup){setData((data??[]) as Jurnal[]);setGalat(!!error)}});return()=>{hidup=false}},[db,id]);
 if(galat)return <p className="v2-note">Riwayat pengalihan belum dapat dimuat.</p>;
 if(!data.length)return null;
 return <details className={`v2-note ${styles.riwayat}`}><summary>Riwayat koreksi dan pengalihan pembayaran ({data.length})</summary>{data.map(r=><section key={r.id}><h4>{formatTanggalWaktuId(r.dibuat_pada)} WIB</h4><p>{r.alasan}</p><p>Dialihkan {rp(r.dialihkan)} · Kekurangan saat koreksi {rp(r.kekurangan)} · Kelebihan {rp(r.kelebihan)}</p><details><summary>Transaksi asli dan tagihan sebelumnya</summary><ul>{r.pembayaran_asli.filter(x=>x.tindakan==='verifikasi_manual').map(x=><li key={x.id}>Referensi {x.nomor_referensi_keuangan??'—'} · {rp(Number(x.nominal_dikonfirmasi??0))}</li>)}</ul><ul>{r.tagihan_lama.map(t=><li key={t.id}>{t.jenis==='pendaftaran'?'Biaya daftar':t.jenis==='kuliah_pertama'?'Registrasi':t.jenis} · {rp(t.nominal)} · {t.status}{t.nomor_keuangan?' · No. Keuangan '+t.nomor_keuangan:''}</li>)}</ul></details></section>)}</details>;
}
