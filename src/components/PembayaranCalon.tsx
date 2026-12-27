'use client';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {createPmbClient} from '@/lib/supabase';
import {formatTanggalId} from '@/lib/format-tanggal-id';
import {ADMISSION_CONTACT} from '../../config/contact';
import {useAkunPortal} from './PortalShell';
import {SkeletonLoader} from './SkeletonLoader';

type Pendaftaran={id:string;nomor:string;nama:string;status:string};
type Tagihan={id:string;jenis:string;urutan:number;nominal:number;jatuh_tempo:string;status:string;nomor_keuangan:string|null;pembayar:string};
const namaTagihan:Record<string,string>={pendaftaran:'Biaya pendaftaran',kuliah_pertama:'Tagihan registrasi',ipi:'Angsuran IPI',berkala:'Biaya kuliah berkala'};
const rupiah=(nilai:number)=>`Rp ${new Intl.NumberFormat('id-ID').format(nilai)}`;

export function PembayaranCalon(){
 const akun=useAkunPortal(),db=useMemo(()=>createPmbClient(),[]);
 const [pendaftaran,setPendaftaran]=useState<Pendaftaran|null>(null),[tagihan,setTagihan]=useState<Tagihan[]>([]),[surat,setSurat]=useState(false),[petunjuk,setPetunjuk]=useState(''),[muat,setMuat]=useState(true),[galat,setGalat]=useState('');
 useEffect(()=>{if(!akun?.id)return;let hidup=true;void(async()=>{
  const {data,error}=await db.from('pendaftaran').select('id,nomor,nama,status').eq('pengguna_id',akun.id).order('dikirim_pada',{ascending:false}).limit(1);
  if(error)throw error;
  const p=(data?.[0]??null) as Pendaftaran|null;
  if(!p){if(hidup)setPendaftaran(null);return}
  const [bill,dokumen]=await Promise.all([
   db.from('tagihan').select('id,jenis,urutan,nominal,jatuh_tempo,status,nomor_keuangan,pembayar').eq('pendaftaran_id',p.id).order('jatuh_tempo',{ascending:true}),
   db.from('surat_penerimaan_pmb').select('id_drive').eq('pendaftaran_id',p.id).maybeSingle()
  ]);
  if(bill.error||dokumen.error)throw bill.error??dokumen.error;
  if(hidup){setPendaftaran(p);setTagihan((bill.data??[]) as Tagihan[]);setSurat(!!dokumen.data?.id_drive)}
 })().catch(e=>{if(hidup)setGalat(e instanceof Error?e.message:'Pembayaran belum dapat dibaca.')}).finally(()=>{if(hidup)setMuat(false)});return()=>{hidup=false}},[akun?.id,db]);
 const diterima=pendaftaran?.status==='diterima';
 const daftar=tagihan.filter(t=>t.jenis==='pendaftaran');
 const daftarLunas=daftar.length===0||daftar.every(t=>t.status==='lunas');
 const terlihat=tagihan.filter(t=>t.jenis==='pendaftaran'||diterima);
 async function lihatSurat(){if(!pendaftaran)return;setGalat('');const tab=window.open('about:blank','_blank');if(tab)tab.opener=null;try{const {data:{session}}=await db.auth.getSession();if(!session)throw Error('Sesi berakhir. Silakan masuk kembali.');const res=await fetch(`/api/penerimaan?pendaftaran_id=${encodeURIComponent(pendaftaran.id)}`,{headers:{Authorization:`Bearer ${session.access_token}`}});if(!res.ok)throw Error('Surat penerimaan belum dapat dibuka.');const url=URL.createObjectURL(await res.blob());if(tab)tab.location.href=url;else{const a=document.createElement('a');a.href=url;a.download='Surat Penerimaan PMB UTDI.pdf';a.click()}setTimeout(()=>URL.revokeObjectURL(url),120000)}catch(e){tab?.close();setGalat(e instanceof Error?e.message:'Surat belum dapat dibuka.')}}
 return <main className="v2-main pembayaran-calon"><h1>Pembayaran</h1>{galat&&<p className="v2-error" role="alert">{galat}</p>}{muat?<SkeletonLoader label="Memuat informasi pembayaran"/>:!pendaftaran?<section className="v2-panel"><p>Belum ada pendaftaran.</p><Link href="/calon/pendaftaran">Mulai pendaftaran</Link></section>:<>
  <section className="v2-panel pembayaran-calon-head"><div><small>{pendaftaran.nomor} · {pendaftaran.nama}</small><h2>{diterima?'Tagihan dan surat penerimaan':'Biaya pendaftaran'}</h2><p>{diterima?'Periksa tagihan resmi dan lanjutkan registrasi setelah membayar.':'Bayar biaya pendaftaran lebih dulu. Setelah terverifikasi, Admisi akan memeriksa berkas Anda.'}</p></div>{diterima&&<div id="surat-penerimaan" className="pembayaran-surat">{surat?<button type="button" className="v2-primary" onClick={()=>void lihatSurat()}>Lihat surat diterima (PDF)</button>:<span>Surat penerimaan sedang disiapkan Admisi.</span>}</div>}</section>
  <section id="tagihan" className="v2-panel"><h2>Daftar tagihan</h2>{terlihat.length?<div className="calon-tagihan-list">{terlihat.map(t=>{const bolehBayar=t.nominal>0&&t.pembayar==='calon'&&t.status!=='lunas'&&t.status!=='menunggu'&&(t.jenis==='pendaftaran'||t.jenis==='kuliah_pertama'&&diterima&&daftarLunas);return <article key={t.id} className="calon-tagihan-item"><div><strong>{namaTagihan[t.jenis]??t.jenis}{t.urutan>1?` ${t.urutan}`:''}</strong><span>{rupiah(t.nominal)}</span></div><p>Status: <b>{t.status==='lunas'?'Lunas':t.status==='menunggu'?'Menunggu verifikasi':'Belum dibayar'}</b> · Jatuh tempo {formatTanggalId(t.jatuh_tempo)}</p><p>{t.nomor_keuangan?<>Nomor VA / pembayaran: <b>{t.nomor_keuangan}</b></>:'Nomor VA belum tercatat di akun ini.'}</p>{bolehBayar&&<button type="button" className="v2-primary bayar-sekarang" aria-expanded={petunjuk===t.id} onClick={()=>setPetunjuk(petunjuk===t.id?'':t.id)}>Bayar sekarang</button>}{petunjuk===t.id&&<div className="petunjuk-pembayaran" role="region" aria-label={`Petunjuk pembayaran ${namaTagihan[t.jenis]??t.jenis}`}><h3>Cara membayar {namaTagihan[t.jenis]??t.jenis}</h3><p>Gunakan virtual account (VA) jika sudah tersedia di <a href="https://pmb.utdi.ac.id" target="_blank" rel="noopener noreferrer">akun PMB UTDI</a>. Pembayaran melalui VA diverifikasi otomatis.</p><p>Anda juga dapat transfer ke <b>BNI 0030436213</b> atas nama <b>UNIVERSITAS TEKNOLOGI DIGITAL INDONESIA</b>.</p><p>Jika membayar melalui transfer bank, kirim bukti pembayaran ke WhatsApp Admisi <b>{ADMISSION_CONTACT.phone}</b>. Verifikasi manual dilakukan pada hari kerja.</p><a className="pembayaran-wa" href={ADMISSION_CONTACT.whatsappHref} target="_blank" rel="noopener noreferrer">Konfirmasi transfer via WhatsApp</a></div>}</article>})}</div>:<p>Tagihan sedang disiapkan Keuangan UTDI.</p>}{diterima&&<div className="v2-toolbar calon-tagihan-links"><Link href="/calon/biaya">Lihat rincian pembiayaan <span aria-hidden="true">→</span></Link></div>}</section>
 </>}</main>;
}
