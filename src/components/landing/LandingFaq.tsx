import Link from 'next/link';
import {ArrowUpRight} from 'lucide-react';
import {Accordion} from './ui/Accordion';
import {LANDING_FAQ} from '../../../config/faq';

export function LandingFaq(){
 const structuredData={'@context':'https://schema.org','@type':'FAQPage',mainEntity:LANDING_FAQ.map(item=>({'@type':'Question',name:item.question,acceptedAnswer:{'@type':'Answer',text:item.answer}}))};
 return <section id="faq" className="landing-faq" aria-labelledby="faq-title">
  <script type="application/ld+json" dangerouslySetInnerHTML={{__html:JSON.stringify(structuredData).replace(/</g,'\\u003c')}}/>
  <div className="landing-faq-inner">
   <div className="landing-faq-heading"><h2 id="faq-title">Masih ada <span>pertanyaan?</span></h2><p>Temukan jawaban sebelum menentukan pilihan. Jadwal, tarif, dan persyaratan mengikuti informasi PMB yang diterbitkan kampus.</p></div>
   <Accordion items={LANDING_FAQ.map(item=>({id:`faq-${item.id}`,title:item.question,content:<><p>{item.answer}</p>{item.href&&<Link prefetch={false} href={item.href}>{item.linkLabel}<ArrowUpRight size={16} aria-hidden="true"/></Link>}</>}))}/>
   <div className="landing-faq-help"><p>Belum menemukan jawaban yang kamu butuhkan?</p><a href="mailto:admisi@utdi.ac.id">Tanyakan kepada admisi <ArrowUpRight size={18} aria-hidden="true"/></a></div>
  </div>
 </section>;
}
