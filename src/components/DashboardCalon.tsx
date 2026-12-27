'use client';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {createPmbClient} from '@/lib/supabase';
import {useAkunPortal} from './PortalShell';
import {SkeletonLoader} from './SkeletonLoader';
import {SuratPenerimaanButton} from './SuratPenerimaanButton';

type Pendaftaran={id:string;nomor:string;nama:string;kode_prodi:string;status:string;hasil_pembiayaan:string;mundur_pada:string|null;rincian_biaya:{biaya_daftar?:number}|null};
type Tagihan={jenis:string;nominal:number;status:string;pembayar:string};
type Ringkasan={pendaftaran:Pendaftaran|null;prodi:string;biayaDaftar:number;biayaDaftarLunas:boolean;tagihanLunas:boolean;suratTersedia:boolean;nimTerbit:boolean;nimAktif:boolean};
const uang=(nilai:number)=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(nilai);

export function DashboardCalon(){
 const db=useMemo(()=>createPmbClient(),[]),akun=useAkunPortal();
 const [ringkasan,setRingkasan]=useState<Ringkasan|null>(null),[muat,setMuat]=useState(true),[galat,setGalat]=useState(''),[statusBaru,setStatusBaru]=useState(false),[refresh,setRefresh]=useState(0);
 useEffect(()=>{const perbarui=()=>{if(document.visibilityState==='visible')setRefresh(n=>n+1)};window.addEventListener('focus',perbarui);document.addEventListener('visibilitychange',perbarui);const timer=window.setInterval(perbarui,30000);return()=>{window.removeEventListener('focus',perbarui);document.removeEventListener('visibilitychange',perbarui);window.clearInterval(timer)}},[]);
 useEffect(()=>{if(!akun?.id)return;let hidup=true;setGalat('');void (async()=>{
  const {data:p,error}=await db.from('pendaftaran').select('id,nomor,nama,kode_prodi,status,hasil_pembiayaan,mundur_pada,rincian_biaya').eq('pengguna_id',akun.id).order('dikirim_pada',{ascending:false}).limit(1);
  if(error)throw error;
  const calon=(p?.[0]??null) as Pendaftaran|null;
  if(!calon){if(hidup)setRingkasan({pendaftaran:null,prodi:'',biayaDaftar:0,biayaDaftarLunas:false,tagihanLunas:false,suratTersedia:false,nimTerbit:false,nimAktif:false});return}
  const [prodi,tagihan,surat,nim]=await Promise.all([
   db.from('program_studi').select('nama,jenjang').eq('kode',calon.kode_prodi).maybeSingle(),
   db.from('tagihan').select('jenis,nominal,status,pembayar').eq('pendaftaran_id',calon.id).in('jenis',['pendaftaran','kuliah_pertama']),
   db.from('surat_penerimaan_pmb').select('id_drive').eq('pendaftaran_id',calon.id).maybeSingle(),
   db.rpc('status_nim_pmb',{p_pendaftaran:calon.id})
  ]);
  if(prodi.error||tagihan.error||surat.error||nim.error)throw prodi.error??tagihan.error??surat.error??nim.error;
  const semua=(tagihan.data??[]) as Tagihan[],daftar=semua.filter(t=>t.jenis==='pendaftaran'&&t.nominal>0),kuliah=semua.filter(t=>t.jenis==='kuliah_pertama');
  const biayaDaftar=daftar.reduce((jumlah,t)=>jumlah+t.nominal,0)||Number(calon.rincian_biaya?.biaya_daftar??0);
  if(hidup)setRingkasan({pendaftaran:calon,prodi:prodi.data?`${prodi.data.jenjang} ${prodi.data.nama}`:calon.kode_prodi,biayaDaftar,
   biayaDaftarLunas:biayaDaftar===0||daftar.length>0&&daftar.every(t=>t.status==='lunas'),
   tagihanLunas:calon.status==='diterima'&&(kuliah.length>0&&kuliah.filter(t=>t.pembayar==='calon'&&t.nominal>0).every(t=>t.status==='lunas')||calon.hasil_pembiayaan==='lolos'),
   suratTersedia:calon.status==='diterima'&&!!surat.data?.id_drive,
   nimTerbit:!!nim.data?.[0]?.ada_pdf,nimAktif:!!nim.data?.[0]?.aktif});
 })().catch(e=>{if(hidup)setGalat(e instanceof Error?e.message:'Ringkasan belum dapat dibaca.')}).finally(()=>{if(hidup)setMuat(false)});return()=>{hidup=false}},[akun?.id,db,refresh]);
 const p=ringkasan?.pendaftaran;
 useEffect(()=>{if(!p||!ringkasan)return;const key=`pmb-status-dilihat-${p.id}`,saatIni=[p.status,ringkasan.biayaDaftarLunas,ringkasan.suratTersedia,ringkasan.tagihanLunas,ringkasan.nimTerbit,ringkasan.nimAktif].join(':');const sebelumnya=localStorage.getItem(key);setStatusBaru(sebelumnya!==saatIni)},[p?.id,p?.status,ringkasan?.biayaDaftarLunas,ringkasan?.suratTersedia,ringkasan?.tagihanLunas,ringkasan?.nimTerbit,ringkasan?.nimAktif]);
 const arahan=!p?{judul:'Lanjutkan pendaftaran',isi:'Pilih jalur dan program studi, lalu lengkapi data pribadi serta berkas.',url:'/calon/pendaftaran',aksi:'Mulai pendaftaran'}:
  p.mundur_pada?{judul:'Pendaftaran telah ditutup',isi:'Pengunduran diri telah dicatat oleh Admisi. Hubungi Admisi jika ada pertanyaan.',url:'/calon/pendaftaran',aksi:'Lihat pendaftaran'}:
  p.status==='ditolak'?{judul:'Pendaftaran belum diterima',isi:'Buka pendaftaran untuk membaca keputusan dan arahan Admisi.',url:'/calon/pendaftaran',aksi:'Lihat pendaftaran'}:
  ringkasan?.nimAktif?{judul:'NIM sudah aktif',isi:'Nomor dan bukti registrasi dapat dibuka dari akun ini.',url:'/calon/nim',aksi:'Lihat bukti NIM'}:
  ringkasan?.nimTerbit?{judul:'NIM sudah diterbitkan',isi:'Lengkapi data keluarga dan pendidikan, lalu aktifkan NIM untuk membuka nomor dan PDF.',url:'/calon/registrasi',aksi:'Lengkapi data untuk mengaktifkan NIM'}:
  ringkasan?.tagihanLunas?{judul:'Pembayaran terkonfirmasi',isi:'Petugas akan menerbitkan NIM. Pantau halaman ini untuk langkah berikutnya.',url:'/calon/registrasi',aksi:'Lihat registrasi'}:
  p.status==='diterima'&&!ringkasan?.suratTersedia?{judul:`Selamat, ${p.nama}!`,isi:`Anda dinyatakan diterima di Universitas Teknologi Digital Indonesia pada program studi ${ringkasan?.prodi}. Surat penerimaan sedang disiapkan oleh Admisi.`,url:'/calon/pendaftaran',aksi:'Lihat pendaftaran'}:
  p.status==='diterima'?{judul:`Selamat, ${p.nama}!`,isi:`Anda dinyatakan diterima di Universitas Teknologi Digital Indonesia pada program studi ${ringkasan?.prodi}. Surat penerimaan Anda sudah tersedia.\n\nSilakan lanjutkan registrasi dengan memeriksa tagihan dan mengikuti petunjuk pembayaran dari Keuangan UTDI.`,url:'/calon/tagihan',aksi:'Lihat tagihan registrasi'}:
  !ringkasan?.biayaDaftarLunas?{judul:`Halo, ${p.nama}!`,isi:`Terima kasih telah memilih Universitas Teknologi Digital Indonesia untuk melanjutkan pendidikan. Pendaftaran Anda pada program studi ${ringkasan?.prodi} sudah kami terima.\n\nLangkah berikutnya, silakan bayar biaya pendaftaran ${uang(ringkasan?.biayaDaftar??0)}. Setelah pembayaran dikonfirmasi oleh Keuangan UTDI, tim Admisi akan memeriksa berkas Anda.`,url:'/calon/tagihan',aksi:'Lihat cara pembayaran'}:
  {judul:'Menunggu pemeriksaan Admisi',isi:`Biaya pendaftaran ${uang(ringkasan?.biayaDaftar??0)} sudah dikonfirmasi oleh Keuangan UTDI. Tim Admisi akan memeriksa berkas Anda untuk program studi ${ringkasan?.prodi}.`,url:'/calon/pendaftaran',aksi:'Lihat pendaftaran'};
 return <main className="v2-main calon-dashboard"><div className="calon-dashboard-title"><h1>Beranda calon</h1><details className="calon-notification"><summary aria-label="Pemberitahuan perkembangan pendaftaran" onClick={()=>{if(p&&ringkasan){localStorage.setItem(`pmb-status-dilihat-${p.id}`,[p.status,ringkasan.biayaDaftarLunas,ringkasan.suratTersedia,ringkasan.tagihanLunas,ringkasan.nimTerbit,ringkasan.nimAktif].join(':'));setStatusBaru(false)}}}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg> Pemberitahuan{statusBaru?' •':''}</summary><p>{arahan.judul}. {arahan.isi}</p><Link href={arahan.url}>{arahan.aksi}</Link></details><button type="button" onClick={()=>setRefresh(n=>n+1)} disabled={muat}>Muat ulang</button></div>{galat&&<p className="v2-error" role="alert">{galat}</p>}{p?.status==='diterima'&&!ringkasan?.tagihanLunas&&!ringkasan?.nimTerbit&&!ringkasan?.nimAktif&&<p className="calon-accepted-notice" role="status">Selamat, Anda dinyatakan <strong>DITERIMA</strong>. {ringkasan?.suratTersedia?'Surat penerimaan sudah tersedia di akun Anda.':'Surat penerimaan sedang disiapkan Admisi.'}</p>}{muat?<SkeletonLoader label="Memuat perkembangan pendaftaran"/>:ringkasan&&<section className="v2-panel calon-next-step" aria-live="polite"><div className="calon-next-heading"><span className="calon-stage-badge">{statusBaru?'Pembaruan baru':p?.status==='diterima'&&!ringkasan.tagihanLunas?'Perlu tindakan':'Langkah berikutnya'}</span>{p&&<small>{p.nomor} · {ringkasan.prodi}</small>}</div><h2>{arahan.judul}</h2><p>{arahan.isi}</p><div className="calon-next-actions">{p?.status==='diterima'&&ringkasan.suratTersedia&&!ringkasan.tagihanLunas&&!ringkasan.nimTerbit&&!ringkasan.nimAktif?<><SuratPenerimaanButton pendaftaranId={p.id}>Lihat surat diterima</SuratPenerimaanButton><Link href="/calon/tagihan#tagihan">Lihat tagihan registrasi</Link></>:<Link href={arahan.url} className="v2-primary">{arahan.aksi}</Link>}</div></section>}</main>;
}
