import {ArrowUpRight, GraduationCap} from 'lucide-react';
import {PROGRAMS} from '../../../config/programs';
import {Card} from './ui/Card';
import {Tabs} from './ui/Tabs';

export function LandingPrograms(){
 return <section id="program-studi" className="landing-programs" aria-labelledby="programs-title">
  <div className="landing-programs-inner">
   <div className="landing-programs-heading">
    <h2 id="programs-title">Temukan bidang <span>pilihanmu.</span></h2>
    <p>Lima program sarjana dan satu program magister. Bandingkan bidang belajar dan contoh karier yang ingin kamu tekuni.</p>
   </div>
   <Tabs label="Jenjang program studi" items={(['S1','S2'] as const).map(degree=>({
    id: degree,
    label: degree==='S1'?'S1 · Sarjana (5)':'S2 · Magister (1)',
    content: <div className="landing-programs-grid">{PROGRAMS.filter(program=>program.degree===degree).map(program=>
     <Card key={program.id} href={program.href} className="landing-program-card" aria-label={`${program.degree} ${program.name} — detail di situs resmi UTDI`}>
      <div className="landing-program-meta"><span><GraduationCap size={20} aria-hidden="true"/>{program.degree}</span><span>Akreditasi {program.accreditation}</span></div>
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
