'use client';
import {ArrowUpRight,Quote} from 'lucide-react';
import {useCms} from './CmsProvider';
import {safeCmsImage,safeCmsLink} from '@/lib/cms-content';

export function LandingTestimonials(){
 const cms=useCms();
 if(!cms.testimonials.length)return null;
 return <section id="testimoni-alumni" className="landing-testimonials" aria-labelledby="testimonials-title">
  <div className="landing-testimonials-inner">
   <div className="landing-testimonials-heading"><h2 id="testimonials-title">Belajar hari ini. <span>Melangkah berikutnya.</span></h2><p>Kenali pengalaman alumni saat membawa bekal kuliah ke bidang yang mereka tekuni.</p></div>
   <div className="landing-testimonials-grid">{cms.testimonials.map(alumni=><article key={alumni.id} className="landing-testimonial">
    <a className="landing-testimonial-link" href={safeCmsLink(alumni.sourceUrl)?alumni.sourceUrl:'#testimoni-alumni'} aria-label={`Baca sumber testimoni ${alumni.name}`}>
     <Quote className="landing-testimonial-mark" size={28} strokeWidth={1.75} aria-hidden="true"/>
     <span className="landing-testimonial-caption">Petikan testimoni</span>
     <blockquote cite={alumni.sourceUrl}><p>“{alumni.quoteExcerpt}”</p></blockquote>
     <p className="landing-testimonial-summary">{alumni.summary}</p>
     <div className="landing-testimonial-person">
      {alumni.photo&&safeCmsImage(alumni.photo.src)?<img src={alumni.photo.src} alt={alumni.photo.alt} width={64} height={64} loading="lazy" className="landing-testimonial-photo"/>:<span className="landing-testimonial-avatar" aria-hidden="true">{alumni.name.split(' ').map(word=>word[0]).slice(0,2).join('')}</span>}
      <div><h3>{alumni.name}</h3><p>{alumni.role}{alumni.company?` · ${alumni.company}`:''}</p>{(alumni.program||alumni.graduationYear)&&<small>{alumni.program}{alumni.program&&alumni.graduationYear?' · ':''}{alumni.graduationYear?`Lulus ${alumni.graduationYear}`:''}</small>}</div>
     </div>
     <span className="landing-testimonial-source">Baca sumber cerita <ArrowUpRight size={18} aria-hidden="true"/></span>
    </a>
   </article>)}</div>
   <p className="landing-testimonials-note">Petikan dan peran alumni mengikuti publikasi resmi UTDI. Pengalaman setiap alumni berbeda dan bukan jaminan hasil karier yang sama.</p>
  </div>
 </section>;
}

