'use client';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {createPmbClient} from '@/lib/supabase';
import {useAkunPortal} from './PortalShell';
import {SkeletonLoader} from './SkeletonLoader';

type Pendaftaran={id:string;nomor:string;kode_prodi:string;status:string;hasil_pembiayaan:string;mundur_pada:string|null};
type Ringkasan={pendaftaran:Pendaftaran|null;prodi:string;tagihanTersedia:boolean;tagihanLunas:boolean;nimTerbit:boolean;nimAktif:boolean};
const tahap=['Akun aktif','Pendaftaran dikirim','Pemeriksaan','Diterima','Pembayaran / pembiayaan','NIM terbit','Aktivasi NIM'];
export function DashboardCalon(){
 const db=useMemo(()=>createPmbClient(),[]),akun=useAkunPortal();
 const [ringkasan,setRingkasan]=useState<Ringkasan|null>(null),[muat,setMuat]=useState(true),[galat,setGalat]=useState(''),[statusBaru,setStatusBaru]=useState(false);
 useEffect(()=>{if(!akun?.id)return;let hidup=true;void (async()=>{
  const {data:p,error}=await db.from('pendaftaran').select('id,nomor,kode_prodi,status,hasil_pembiayaan,mundur_pada').eq('pengguna_id',akun.id).order('dikirim_pada',{ascending:false}).limit(1);
  if(error)throw error;
  const calon=(p?.[0]??null) as Pendaftaran|null;
  if(!calon){if(hidup)setRingkasan({pendaftaran:null,prodi:'',tagihanTersedia:false,tagihanLunas:false,nimTerbit:false,nimAktif:false});return}
  const [prodi,tagihan,nim]=await Promise.all([
   db.from('program_studi').select('nama').eq('kode',calon.kode_prodi).maybeSingle(),
   db.from('tagihan').select('jenis,nominal,pembayar,status').eq('pendaftaran_id',calon.id).eq('jenis','kuliah_pertama'),
   db.rpc('status_nim_pmb',{p_pendaftaran:calon.id})
  ]);
  if(prodi.error||tagihan.error||nim.error)throw prodi.error??tagihan.error??nim.error;
  const tagihanCalon=(tagihan.data??[]).filter(t=>t.pembayar==='calon'&&t.nominal>0);
  if(hidup)setRingkasan({pendaftaran:calon,prodi:prodi.data?.nama??calon.kode_prodi,tagihanTersedia:(tagihan.data??[]).length>0,
   tagihanLunas:calon.status==='diterima'&&((tagihan.data??[]).length>0&&tagihanCalon.every(t=>t.status==='lunas')||calon.hasil_pembiayaan==='lolos'),
   nimTerbit:!!nim.data?.[0]?.ada_pdf,nimAktif:!!nim.data?.[0]?.aktif});
 })().catch(e=>{if(hidup)setGalat(e instanceof Error?e.message:'Ringkasan belum dapat dibaca.')}).finally(()=>{if(hidup)setMuat(false)});return()=>{hidup=false}},[akun?.id,db]);
 const p=ringkasan?.pendaftaran;
 useEffect(()=>{if(!p||!ringkasan)return;const key=`pmb-status-dilihat-${p.id}`;const saatIni=[p.status,ringkasan.tagihanTersedia,ringkasan.tagihanLunas,ringkasan.nimTerbit,ringkasan.nimAktif].join(':');const sebelumnya=localStorage.getItem(key);setStatusBaru(sebelumnya!==null&&sebelumnya!==saatIni);localStorage.setItem(key,saatIni)},[p?.id,p?.status,ringkasan?.tagihanTersedia,ringkasan?.tagihanLunas,ringkasan?.nimTerbit,ringkasan?.nimAktif]);
 const langkah=!p?1:p.mundur_pada?3:p.status==='ditolak'?3:ringkasan?.nimAktif?7:ringkasan?.nimTerbit?6:ringkasan?.tagihanLunas?5:p.status==='diterima'?4:p.status==='diperiksa'?3:2;
 const arahan=!p?{judul:'Lanjutkan pendaftaran',isi:'Pilih jalur dan program studi, lalu lengkapi data pribadi serta berkas.',url:'/calon/pendaftaran',aksi:'Mulai pendaftaran'}:
  p.mundur_pada?{judul:'Pendaftaran telah ditutup',isi:'Pengunduran diri telah dicatat oleh Admisi. NIM dan bukti registrasi sebelumnya tidak berlaku. Hubungi Admisi jika ada pertanyaan.',url:'/calon/status',aksi:'Lihat status'}:
  p.status==='ditolak'?{judul:'Pendaftaran belum diterima',isi:'Buka status untuk membaca keputusan dan arahan Admisi.',url:'/calon/status',aksi:'Lihat status'}:
  ringkasan?.nimAktif?{judul:'NIM sudah aktif',isi:'Nomor dan bukti registrasi dapat dibuka dari akun ini.',url:'/calon/nim',aksi:'Lihat bukti NIM'}:
  ringkasan?.nimTerbit?{judul:'NIM sudah diterbitkan',isi:'Lengkapi data keluarga dan pendidikan, lalu aktifkan NIM untuk membuka nomor dan PDF.',url:'/calon/registrasi',aksi:'Lengkapi data dan aktivasi'}:
  ringkasan?.tagihanLunas?{judul:p.hasil_pembiayaan==='lolos'?'Pembiayaan terkonfirmasi':'Pembayaran terkonfirmasi',isi:'Petugas akan menerbitkan NIM. Pantau halaman ini untuk langkah berikutnya.',url:'/calon/status',aksi:'Lihat status'}:
  p.status==='diterima'&&p.hasil_pembiayaan==='menunggu'?{judul:'Menunggu keputusan pembiayaan',isi:'Admisi akan menyampaikan hasil pembiayaan sebelum tahapan pembayaran atau penerbitan NIM.',url:'/calon/status',aksi:'Lihat status'}:
  p.status==='diterima'?{judul:'Selamat, Anda diterima di UTDI!',isi:'Kami senang menyambut Anda. Silakan lihat tagihan resmi di akun PMB dan ikuti petunjuk pembayaran dari Keuangan UTDI. Jika ada pertanyaan, tim Admisi siap membantu.',url:'/calon/tagihan',aksi:'Lihat tagihan'}:
  {judul:'Menunggu pemeriksaan Admisi',isi:'Pendaftaran sudah dikirim. Biaya yang terlihat saat ini masih perkiraan hingga keputusan penerimaan.',url:'/calon/biaya',aksi:'Lihat perkiraan biaya'};
 return <main className="v2-main calon-dashboard"><h1>Beranda calon</h1>{galat&&<p className="v2-error" role="alert">{galat}</p>}{muat?<SkeletonLoader label="Memuat perkembangan pendaftaran"/>:ringkasan&&<><section className="v2-panel calon-next-step" aria-live="polite"><div className="calon-next-heading"><span className="calon-stage-badge">{statusBaru?'Pembaruan baru':p?.status==='diterima'&&!ringkasan.tagihanLunas?'Perlu tindakan':'Langkah berikutnya'}</span>{p&&<small>{p.nomor} · {ringkasan.prodi}</small>}</div><h2>{arahan.judul}</h2><p>{arahan.isi}</p><Link href={arahan.url} className="v2-primary">{arahan.aksi}</Link></section><section className="v2-panel"><h2>Perkembangan pendaftaran</h2><ol className="calon-progress" aria-label={`Tahap ${langkah} dari ${tahap.length}`}>{tahap.map((nama,index)=><li key={nama} className={index+1<langkah?'selesai':index+1===langkah?'aktif':''} aria-current={index+1===langkah?'step':undefined}><span>{index+1}</span>{nama}</li>)}</ol><p>Tahap {langkah} dari {tahap.length}{p?` · Status: ${p.status}`:''}</p></section></>}</main>;
}
