'use client';
import {ArrowUpRight, GraduationCap} from 'lucide-react';
import {useCms} from './CmsProvider';
import {safeCmsImage,safeCmsLink} from '@/lib/cms-content';
import {Card} from './ui/Card';
import {Tabs} from './ui/Tabs';

const fakultas:Record<string,string>={
 informatika:'Fakultas Teknologi Informasi',
 'sistem-informasi':'Fakultas Teknologi Informasi',
 'teknik-komputer':'Fakultas Teknologi Informasi',
 'teknologi-informasi':'Fakultas Teknologi Informasi',
 'bisnis-digital':'Fakultas Manajemen dan Bisnis',
 'manajemen-ritel':'Fakultas Manajemen dan Bisnis',
};

export function LandingPrograms(){
 const cms=useCms();
 const countS1=cms.programs.filter(p=>p.degree==='S1').length,countS2=cms.programs.filter(p=>p.degree==='S2').length;
 return <section id="program-studi" className="landing-programs" aria-labelledby="programs-title">
  <div className="landing-programs-inner">
   <div className="landing-programs-heading">
    <h2 id="programs-title">Temukan bidang <span>pilihanmu.</span></h2>
    <p>{countS1} program sarjana dan {countS2} program magister. Bandingkan bidang belajar dan contoh karier yang ingin kamu tekuni.</p>
   </div>
   <Tabs label="Jenjang program studi" items={(['S1','S2'] as const).map(degree=>({
    id: degree,
    label: degree==='S1'?`S1 · Sarjana (${countS1})`:`S2 · Magister (${countS2})`,
    content: <div className="landing-programs-grid">{cms.programs.filter(program=>program.degree===degree).map(program=>
     <Card key={program.id} href={safeCmsLink(program.href)?program.href:'#program-studi'} className="landing-program-card" aria-label={`${program.degree} ${program.name} — detail program studi`}>
      {program.imageUrl&&safeCmsImage(program.imageUrl)&&<img className="cms-program-image" src={program.imageUrl} alt={`Suasana belajar ${program.name}`}/>}
      <div className="landing-program-meta"><span><GraduationCap size={20} aria-hidden="true"/>{program.degree}</span><span>Akreditasi {program.accreditation}</span></div>
      <p className="landing-program-faculty">{fakultas[program.id]??'Program studi UTDI'}</p>
      <h3>{program.name}</h3>
      <p className="landing-program-summary">{program.summary}</p>
      <div className="landing-program-block"><h4>Contoh karier</h4><ul>{program.careers.map(career=><li key={career}>{career}</li>)}</ul></div>
      <div className="landing-program-block"><h4>Bidang yang dipelajari</h4><ul className="landing-program-subjects">{program.subjects.map(subject=><li key={subject}>{subject}</li>)}</ul></div>
      <span className="landing-program-link">Lihat detail prodi <ArrowUpRight size={18} aria-hidden="true"/></span>
     </Card>
    )}</div>,
   }))}/>
  </div>
 </section>;
}

