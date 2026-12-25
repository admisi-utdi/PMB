import {StatBlock} from './ui/StatBlock';

// Fakta dari panduan PMB UTDI. Angka alumni, mitra, dan akreditasi
// ditambahkan setelah sumber serta masa berlakunya dikonfirmasi admisi.
const facts=[
 {value:'1979',label:'Jejak pendidikan sejak STMIK AKAKOM'},
 {value:'6',label:'Program studi UTDI'},
 {value:'S1 & S2',label:'Jenjang pendidikan'},
 {value:'Yogyakarta',label:'Kampus di Jl. Raya Janti No. 143'},
];

export function LandingTrustBar(){
 return <section className="landing-trust" aria-label="Sekilas tentang UTDI">
  <div className="landing-trust-inner">
   {facts.map(fact=><StatBlock key={fact.label} value={fact.value} label={fact.label} countUp={fact.value==='6'}/>)}
  </div>
 </section>;
}
