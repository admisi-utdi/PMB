'use client';
import {StatBlock} from './ui/StatBlock';
import {useCms} from './CmsProvider';

export function LandingTrustBar(){
 const cms=useCms();
 const facts=[
  {value:'1979',label:'Jejak pendidikan sejak STMIK AKAKOM'},
  {value:'6',label:'Program studi UTDI'},
  {value:String(cms.hero.alumniCount),label:'Lulusan UTDI'},
  {value:'S1 & S2',label:'Jenjang pendidikan'},
  {value:'Yogyakarta',label:'Kampus di Jl. Raya Janti No. 143'},
 ];
 return <section className="landing-trust" aria-label="Sekilas tentang UTDI">
  <div className="landing-trust-inner">
   {facts.map(fact=><StatBlock key={fact.label} value={fact.value} label={fact.label} countUp={fact.label==='Lulusan UTDI'||fact.value==='6'}/>)}
  </div>
 </section>;
}

