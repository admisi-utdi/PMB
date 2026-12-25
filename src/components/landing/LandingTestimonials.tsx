import Image from 'next/image';
import {ArrowUpRight,Quote} from 'lucide-react';
import {ALUMNI_TESTIMONIALS} from '../../../config/testimonials';

export function LandingTestimonials(){
 if(!ALUMNI_TESTIMONIALS.length)return null;
 return <section id="testimoni-alumni" className="landing-testimonials" aria-labelledby="testimonials-title">
  <div className="landing-testimonials-inner">
   <div className="landing-testimonials-heading"><h2 id="testimonials-title">Belajar hari ini. <span>Melangkah berikutnya.</span></h2><p>Kenali pengalaman alumni saat membawa bekal kuliah ke bidang yang mereka tekuni.</p></div>
   <div className="landing-testimonials-grid">{ALUMNI_TESTIMONIALS.map(alumni=><article key={alumni.id} className="landing-testimonial">
    <a className="landing-testimonial-link" href={alumni.sourceUrl} aria-label={`Baca testimoni ${alumni.name} di situs resmi UTDI`}>
     <Quote className="landing-testimonial-mark" size={28} strokeWidth={1.75} aria-hidden="true"/>
     <span className="landing-testimonial-caption">Petikan testimoni</span>
     <blockquote cite={alumni.sourceUrl}><p>“{alumni.quoteExcerpt}”</p></blockquote>
     <p className="landing-testimonial-summary">{alumni.summary}</p>
     <div className="landing-testimonial-person">
      {alumni.photo?<Image src={alumni.photo.src} alt={alumni.photo.alt} width={64} height={64} sizes="64px" loading="lazy" className="landing-testimonial-photo"/>:<span className="landing-testimonial-avatar" aria-hidden="true">{alumni.name.split(' ').map(word=>word[0]).slice(0,2).join('')}</span>}
      <div><h3>{alumni.name}</h3><p>{alumni.role}{alumni.company?` · ${alumni.company}`:''}</p>{(alumni.program||alumni.graduationYear)&&<small>{alumni.program}{alumni.program&&alumni.graduationYear?' · ':''}{alumni.graduationYear?`Lulus ${alumni.graduationYear}`:''}</small>}</div>
     </div>
     <span className="landing-testimonial-source">Baca cerita di situs UTDI <ArrowUpRight size={18} aria-hidden="true"/></span>
    </a>
   </article>)}</div>
   <p className="landing-testimonials-note">Petikan dan peran alumni mengikuti publikasi resmi UTDI. Pengalaman setiap alumni berbeda dan bukan jaminan hasil karier yang sama.</p>
  </div>
 </section>;
}
