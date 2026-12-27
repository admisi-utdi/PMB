'use client';

import type {MouseEvent} from 'react';
import {BookOpen,Award,FileCheck,Handshake,GraduationCap,BriefcaseBusiness,ArrowUpRight} from 'lucide-react';
import {Card} from './ui/Card';
import {useCms} from './CmsProvider';

const choices=[
 {title:'Non-RPL · kelas Reguler',category:'Jalur dan kelas',icon:BookOpen,points:['Non-RPL tidak memakai pengakuan pembelajaran sebelumnya.','Kelas Reguler kuliah pagi; pilih dasar seleksi yang sedang dibuka.'],pilihan:'reguler',seleksi:''},
 {title:'Rapor & Prestasi',category:'Dasar seleksi',icon:Award,points:['Gunakan rapor atau bukti prestasi sesuai ketentuan.','Syarat dan potongan mengikuti hasil verifikasi.'],pilihan:'reguler',seleksi:'rapor'},
 {title:'UTBK & TKA',category:'Dasar seleksi',icon:FileCheck,points:['Gunakan hasil penilaian yang tersedia untuk prodi pilihan.','Periksa persyaratan sebelum mengirim pendaftaran.'],pilihan:'reguler',seleksi:'utbk'},
 {title:'RPL',category:'Jalur masuk',icon:BriefcaseBusiness,points:['Tersedia kategori dari UTDI dan bukan dari UTDI.','S1 dapat memilih kelas pagi atau malam; pengakuan SKS mengikuti asesmen.'],pilihan:'rpl',seleksi:''},
 {title:'Kemitraan',category:'Kanal pendaftaran',icon:Handshake,points:['Untuk calon dari lembaga atau program kerja sama.','IPI dan SPP mengikuti paket masing-masing mitra.'],pilihan:'kerjasama',seleksi:''},
 {title:'KIP & Beasiswa',category:'Sumber pembiayaan',icon:GraduationCap,points:['KIP mengikuti proses dan hasil seleksi.','Jika tidak lolos KIP, tersedia skema cadangan sesuai ketentuan.'],pilihan:'kip',seleksi:''},
];

export function LandingPathways({hasPackages=false}:{hasPackages?:boolean}={}){
 void hasPackages;
 const cms=useCms();
 function bukaSimulasi(event:MouseEvent<HTMLElement>,pilihan:string,seleksi:string){
  const tujuan=document.getElementById('paket-pmb');
  if(!tujuan)return;
  event.preventDefault();
  window.dispatchEvent(new CustomEvent('pmb:pilih-jalur',{detail:{pilihan,seleksi}}));
  const url=new URL(window.location.href);
  for(const key of ['jalur','status','rapor','bukti'])url.searchParams.delete(key);
  url.hash='paket-pmb';
  window.history.replaceState(null,'',url);
  tujuan.scrollIntoView({behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'});
 }
 return <section className="landing-pathways" id="pilihan-jalur" aria-labelledby="pathways-title">
  <div className="landing-pathways-inner">
   <div className="landing-pathways-heading"><h2 id="pathways-title">Kenali <span>pilihanmu.</span></h2><p>Untuk S1, Reguler berarti kuliah pagi dan Karyawan berarti kuliah malam. Kelas dapat dipadukan dengan jalur RPL atau Non-RPL sesuai pilihan yang dibuka; pembiayaan diatur terpisah.</p></div>
   <div className="landing-pathways-grid">{choices.map(choice=>{
    const editorial=cms.pathways.find(item=>item.id===(choice.seleksi||choice.pilihan));
    const Icon=choice.icon;
    return <Card key={choice.title} href="#paket-pmb" onClick={event=>bukaSimulasi(event,choice.pilihan,choice.seleksi)} className="landing-pathway-card">
     <div className="landing-pathway-top"><Icon size={24} strokeWidth={1.75} aria-hidden="true"/><span>{choice.category}</span></div>
     <h3>{editorial?.title||choice.title}</h3><ul>{(editorial?.points??choice.points).map(point=><li key={point}>{point}</li>)}</ul>
     <span className="landing-pathway-link">Lihat pilihan & biaya <ArrowUpRight size={18} strokeWidth={1.75} aria-hidden="true"/></span>
    </Card>;
   })}</div>
   <p className="landing-pathways-note">Ketersediaan mengikuti periode dan prodi. Periksa semua pilihan biaya pada satu simulasi.</p>
  </div>
 </section>;
}

