'use client';
import Link from 'next/link';
import {bacaKip,DEFAULT_KIP} from '@/lib/kip-content';
import {useCms} from './CmsProvider';

export function LandingScholarships({konfigurasi}:{konfigurasi:{beasiswa:string}|null;prodi?:unknown;loading?:boolean}){
 const cms=useCms();
 const kip=cms.kip??bacaKip(konfigurasi?.beasiswa);
 const tautanResmi=kip.tautanResmi.startsWith('https://')?kip.tautanResmi:DEFAULT_KIP.tautanResmi;
 return <section id="beasiswa" className="landing-scholarships" aria-labelledby="scholarships-title"><div className="landing-scholarships-inner">
  <div className="landing-scholarships-heading"><h2 id="scholarships-title">Beasiswa</h2><p>{kip.pengantar}</p></div>
  <div className="landing-kip-card"><div className="landing-kip-title"><h3>{kip.judul}</h3></div><p className="landing-kip-about">{kip.tentang}</p><div className="landing-kip-columns">
   <div><h4>Persyaratan</h4><ul>{kip.syarat.map(s=>s.trim()).filter(Boolean).map((item,i)=><li key={i}>{item}</li>)}</ul></div>
   <div><h4>Manfaat</h4><ul>{kip.manfaat.map(s=>s.trim()).filter(Boolean).map((item,i)=><li key={i}>{item}</li>)}</ul></div>
  </div><div className="landing-kip-schedule"><strong>Jadwal KIP</strong><span>{kip.jadwal}</span></div><div className="landing-kip-flow"><h4>Alur pendaftaran KIP di PMB UTDI</h4><ol>{kip.alur.map(s=>s.trim()).filter(Boolean).map((item,i)=><li key={i}>{item}</li>)}</ol></div>
   <div className="landing-kip-extra"><details><summary>Seleksi daring</summary><ul>{kip.seleksi.map(s=>s.trim()).filter(Boolean).map((item,i)=><li key={i}>{item}</li>)}</ul></details><details><summary>Berkas yang perlu disiapkan</summary><h5>Wajib</h5><ul>{kip.berkasWajib.map(s=>s.trim()).filter(Boolean).map((item,i)=><li key={i}>{item}</li>)}</ul>{kip.berkasTambahan.some(s=>s.trim())&&<><h5>Tambahan</h5><ul>{kip.berkasTambahan.map(s=>s.trim()).filter(Boolean).map((item,i)=><li key={i}>{item}</li>)}</ul></>}{kip.petunjukBerkas&&<p>{kip.petunjukBerkas}</p>}</details></div>
   <div className="landing-kip-actions"><Link href="/buat-akun">Buat akun PMB</Link><a href={tautanResmi} target="_blank" rel="noopener noreferrer">Portal resmi KIP Kuliah ↗</a></div>
   {kip.catatan&&<p className="landing-kip-note">{kip.catatan}</p>}</div>
 </div></section>;
}

