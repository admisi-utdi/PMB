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
    <h2 id="programs-title">Minatmu punya tempat untuk <span>berkembang.</span></h2>
    <p>Mungkin kamu senang membuat aplikasi, memahami cara kerja data dan jaringan, merancang sistem yang membantu banyak orang, atau melihat peluang baru dalam bisnis. Setiap minat bisa menjadi titik awal untuk memilih bidang studi yang tepat.</p>
    <p>Di UTDI, <strong>{countS1} program sarjana dan {countS2} program magister</strong> berada dalam dua fakultas.</p>
   </div>
   <div className="landing-faculty-intro" aria-label="Fakultas di UTDI">
    <article><h3>Fakultas Teknologi Informasi</h3><p>Tempat untuk mendalami teknologi, mulai dari perangkat dan perangkat lunak hingga sistem informasi dan penerapannya.</p></article>
    <article><h3>Fakultas Manajemen dan Bisnis</h3><p>Mempertemukan pemahaman bisnis dengan perubahan perilaku pelanggan dan peluang di era digital.</p></article>
   </div>
   <p className="landing-programs-invitation">Kamu tidak harus langsung yakin pada satu pilihan. Jelajahi setiap program studi di bawah ini, lihat bidang yang dipelajari dan contoh kariernya, lalu bandingkan dengan hal yang paling ingin kamu tekuni. Jika masih ragu, tim Admisi UTDI siap membantu kamu mengenali pilihan yang sesuai.</p>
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

