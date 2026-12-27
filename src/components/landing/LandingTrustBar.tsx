'use client';
import {StatBlock} from './ui/StatBlock';
import {useCms} from './CmsProvider';

export function LandingTrustBar(){
 const cms=useCms();
 const facts=[
  {value:'1979',label:'Jejak pendidikan sejak STMIK AKAKOM',countUp:true,groupDigits:false},
  {value:'6',label:'Program studi UTDI',countUp:true},
  {value:String(cms.hero.alumniCount),label:'Lulusan UTDI',countUp:true},
  {value:'S1 & S2',label:'Jenjang pendidikan'},
  {value:'Yogyakarta',label:'Kampus di Jl. Raya Janti No. 143'},
 ];
 return <section className="landing-trust" aria-label="Sekilas tentang UTDI">
  <div className="landing-trust-inner">
   {facts.map(fact=><StatBlock key={fact.label} {...fact}/>)}
  </div>
 </section>;
}

