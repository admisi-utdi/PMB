'use client';
import {lazy,Suspense,useEffect,useMemo,useState,type ReactNode} from 'react';

import {createPublicDataClient} from '@/lib/public-data';
import type {Tarif} from '../PmbV2';
import {LandingHero} from './LandingHero';
import {LandingCosts} from './LandingCosts';
import {LandingScholarships} from './LandingScholarships';
import {LandingRegistration} from './LandingRegistration';
import {LandingContact} from './LandingContact';
import {LandingWaves} from './LandingWaves';
import {StickyCta} from './ui/StickyCta';
import {ADMISSION_CONTACT} from '../../../config/contact';
import {useCms,useCmsPreview} from './CmsProvider';
import {safeCmsLink} from '@/lib/cms-content';
import {gelombangUtama,statusGelombang,type Gelombang,type TarifGelombang} from '@/lib/landing-wave';
const LandingAnnouncement=lazy(()=>import('./AnnouncementDialog').then(module=>({default:module.LandingAnnouncement})));
type Period={id:string;status:string;nama:string;semester_masuk:'ganjil'|'genap';mulai:string;selesai:string;judul:string;deskripsi:string;syarat:string;beasiswa:string;setelah_daftar:string};
type Prodi={kode:string;nama:string;jenjang:string};
// Public-only entry: never bundle configuration editors or applicant management into the homepage.
export function LandingPublic({introduction,stories}:{introduction:ReactNode;stories:ReactNode}){
 const cms=useCms(),preview=useCmsPreview();
 const db=useMemo(()=>createPublicDataClient(),[]);
 const [period,setPeriod]=useState<Period|null>(null),[periods,setPeriods]=useState<Period[]>([]),[selectedPeriodId,setSelectedPeriodId]=useState(''),[prodi,setProdi]=useState<Prodi[]>([]),[tarif,setTarif]=useState<Tarif[]>([]);
 const [waves,setWaves]=useState<Gelombang[]>([]),[overrides,setOverrides]=useState<TarifGelombang[]>([]),[maxDiscount,setMaxDiscount]=useState(0);
 const [loading,setLoading]=useState(true),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 const dateParts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
 const dateValue=(type:string)=>dateParts.find(part=>part.type===type)?.value??'';
 const today=`${dateValue('year')}-${dateValue('month')}-${dateValue('day')}`;
 const registrationOpen=!!period?.mulai&&!!period.selesai&&period.mulai<=today&&today<=period.selesai&&waves.some(w=>statusGelombang(w)==='Aktif');
 const announcements=cms.announcements.filter(item=>item?.active&&(!item.startsOn||item.startsOn<=today)&&(!item.endsOn||item.endsOn>=today));
 const welcome=announcements.find(item=>item.popup&&typeof item.title==='string'&&item.title.trim()&&typeof item.id==='string'&&item.id);
 useEffect(()=>{let alive=true;setLoading(true);setError('');void (async()=>{
  const [p,k]=await Promise.all([db.from('program_studi').select('kode,nama,jenjang').order('nama'),db.from('konfigurasi_pmb').select('id,status,nama,semester_masuk,mulai,selesai,judul,deskripsi,syarat,beasiswa,setelah_daftar').eq('status','terbit').order('dibuat_pada',{ascending:false})]);
  if(p.error||k.error)throw Error('Informasi PMB belum dapat dimuat. Silakan coba lagi atau hubungi admisi.');
  const published=k.data?.find(item=>item.id===selectedPeriodId)??k.data?.find(item=>item.semester_masuk==='ganjil')??k.data?.[0]??null;
  const [t,g,a]=published?await Promise.all([db.from('pengaturan_prodi').select('*').eq('konfigurasi_id',published.id),db.from('gelombang_pmb').select('id,konfigurasi_id,nama,mulai,selesai,aktif,potongan_ipi_persen').eq('konfigurasi_id',published.id).eq('aktif',true).order('mulai'),db.from('aturan_potongan_spa').select('jenis,nilai,aktif').eq('konfigurasi_id',published.id).eq('aktif',true)]):[{data:[],error:null},{data:[],error:null},{data:[],error:null}];
  if(t.error||g.error)throw Error('Tarif atau gelombang PMB belum dapat dimuat. Silakan coba lagi.');
  const ids=(g.data??[]).map(w=>w.id);
  const o=ids.length?await db.from('tarif_gelombang_reguler').select('gelombang_id,kode_prodi,ipi').in('gelombang_id',ids):{data:[],error:null};
  if(o.error)throw Error('Tarif gelombang belum dapat dimuat. Silakan coba lagi.');
  if(alive){setProdi(p.data??[]);setPeriods(k.data??[]);setPeriod(published);setTarif(t.data??[]);setWaves(g.data??[]);setOverrides(o.data??[]);setMaxDiscount(Math.max(0,...(g.data??[]).map(w=>Number(w.potongan_ipi_persen??0)),...(t.data??[]).filter(x=>x.potongan_jenis==='persen').map(x=>Number(x.potongan_nilai??0)),...(a.data??[]).filter(x=>x.jenis==='persen'&&x.aktif).map(x=>Number(x.nilai??0))))}
 })().catch(e=>{if(alive){setPeriod(null);setTarif([]);setWaves([]);setOverrides([]);setError(e.message)}}).finally(()=>{if(alive)setLoading(false)});return()=>{alive=false}},[db,retry,selectedPeriodId]);
 const featured=gelombangUtama(waves);
 const publicPeriod=period?{...period,nama:period.nama.replace(/(?:\s*·\s*revisi)+\s*$/i,'').trim()}:null;
 return <main id="konten-utama" tabIndex={-1} className="v2">
  {welcome&&<Suspense fallback={null}><LandingAnnouncement key={welcome.id} item={welcome} preview={preview}/></Suspense>}
  <LandingHero title={period?.judul} description={period?.deskripsi} period={publicPeriod?.nama} startsOn={period?.mulai} endsOn={period?.selesai} wave={featured}/>
  {announcements.length>0&&<section className="cms-announcements" aria-label="Pengumuman PMB">{announcements.map(item=><article key={item.id}><strong>{item.title}</strong><p>{item.body}</p>{item.href&&safeCmsLink(item.href)&&<a href={item.href}>{item.linkLabel?.trim()||'Selengkapnya'} →</a>}</article>)}</section>}
  <div className="v2-main">
   {periods.length>1&&<label className="v2-panel">Periode masuk <select value={period?.id??''} onChange={e=>setSelectedPeriodId(e.target.value)}>{periods.map(item=><option key={item.id} value={item.id}>{item.nama.replace(/(?:\s*·\s*revisi)+\s*$/i,'').trim()} · {item.semester_masuk==='genap'?'Genap':'Ganjil'}</option>)}</select></label>}
   {error&&<div className="v2-error" role="alert">{error} <button type="button" onClick={()=>setRetry(v=>v+1)}>Coba lagi</button></div>}
   {introduction}
   <section id="informasi" className="landing-info" aria-labelledby="landing-info-title"><div className="landing-info-inner">
    <div className="landing-info-heading"><span>Informasi PMB</span><h2 id="landing-info-title">Catat jadwal, siapkan syarat.</h2></div>
    <div className="landing-info-grid"><article><h3>Jadwal pendaftaran per gelombang</h3><LandingWaves waves={waves} loading={loading}/></article><article><h3>Persyaratan awal</h3><ul><li>Isi data pendaftaran dan pilih program studi.</li><li>Unggah pindai rapor semester 4 atau 5.</li><li>Persyaratan tambahan mengikuti jalur yang dipilih, jika berlaku.</li></ul></article></div>
   </div></section>
   <LandingCosts konfigurasi={publicPeriod} prodi={prodi} tarif={tarif} waves={waves} overrides={overrides} maxDiscount={maxDiscount} loading={loading}/>
   <LandingScholarships konfigurasi={period} prodi={prodi} loading={loading}/>
   <LandingRegistration afterRegistration={period?.setelah_daftar} hasPublishedPeriod={!!period} loading={loading}/>
   {stories}
  </div>
  <LandingContact startsOn={period?.mulai} endsOn={period?.selesai} loading={loading}/>
  <StickyCta registerHref={registrationOpen?'/masuk':'#cek-jalur'} registerLabel={registrationOpen?'Daftar Sekarang':'Cek Jalur Saya'} whatsappHref={safeCmsLink(cms.contact.whatsappHref)?cms.contact.whatsappHref:ADMISSION_CONTACT.whatsappHref}/>
 </main>;
}
