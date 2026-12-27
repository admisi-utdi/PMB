'use client';
import Link from 'next/link';
import {useCms} from './CmsProvider';
import {safeCmsImage} from '@/lib/cms-content';
import {SocialLinks} from './SocialLinks';
import {akhirGelombang,statusGelombang,tanggalWib as tanggalGelombang,type Gelombang} from '@/lib/landing-wave';

type HeroConfig={
 title?:string|null;
 description?:string|null;
 period?:string|null;
 startsOn?:string|null;
 endsOn?:string|null;
 wave?:Gelombang|null;
};

function tanggalWib(){
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
 const value=(type:string)=>parts.find(part=>part.type===type)?.value??'';
 return `${value('year')}-${value('month')}-${value('day')}`;
}

function formatTanggal(value:string){
 const [year,month,day]=value.split('-').map(Number);
 return new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Jakarta'}).format(new Date(Date.UTC(year,month-1,day)));
}

export function LandingHero({title,description,period,startsOn,endsOn,wave}:HeroConfig){
 const cms=useCms();
 const today=tanggalWib();
 const waveState=wave?statusGelombang(wave):null;
 const isOpen=!!startsOn&&!!endsOn&&startsOn<=today&&today<=endsOn&&waveState==='Aktif';
 const status=wave?`${wave.nama} · ${waveState==='Aktif'?`dibuka s/d ${akhirGelombang(wave.selesai)}`:`dibuka ${tanggalGelombang(wave.mulai)}`}`:!startsOn||!endsOn?'Jadwal belum ditetapkan':today<startsOn?`Dibuka ${formatTanggal(startsOn)}`:today>endsOn?'Pendaftaran ditutup':'Gelombang berikutnya belum dibuka';
 const backdrop=cms.hero.imageUrl==='/images/dita-hero.png'?'/images/dita-hero.webp':cms.hero.imageUrl;
 return <section id="hero" className="landing-hero" aria-labelledby="landing-hero-title">
  <div className="landing-hero-inner">
   <div className="landing-hero-copy">
    <span className="landing-hero-eyebrow">{period??'PMB UTDI'} · {status}</span>
    <span className="landing-hero-accreditation"><svg className="pmb-accreditation-badge" viewBox="0 0 180 180" aria-hidden="true"><circle className="badge-surface" cx="90" cy="90" r="86"/><circle className="badge-ring" cx="90" cy="90" r="85" strokeWidth="3.5"/><circle className="badge-ring" cx="90" cy="90" r="78.5" strokeWidth="1.2"/><g className="badge-symbol"><path d="M66 45 90 34 114 45 90 56Z"/><path d="M75 51v11q15 9 30 0V51L90 58Z"/><path d="M111 46h2v18h-2z"/><path d="M110 62h4l1 6h-6z"/><path d="M45 51h17v1.8H45zM118 51h17v1.8h-17z"/></g><text className="badge-text" x="90" y="86" fontSize="15" letterSpacing="1.2">AKREDITASI</text><text className="badge-text" x="90" y="117" fontSize="30" letterSpacing="0.3">UNGGUL</text><g className="badge-symbol"><path d="M90 133l2.7 6.5 7 .5-5.5 4.5 1.8 6.8-6-3.8-6 3.8 1.8-6.8-5.5-4.5 7-.5Z"/><path d="M40 121q3 19 30 31l1-2q-25-12-29-30Z"/><path d="M140 121q-3 19-30 31l-1-2q25-12 29-30Z"/><path d="M45 129q-12-3-10-13 10 3 10 13M51 136q-11-1-14-10 11-1 14 10M60 143q-12 2-17-6 11-3 17 6M68 148q-10 4-17-2 10-6 17 2"/><path d="M135 129q12-3 10-13-10 3-10 13M129 136q11-1 14-10-11-1-14 10M120 143q12 2 17-6-11-3-17 6M112 148q10 4 17-2-10-6-17 2"/></g></svg><span>Magister (S2) Teknologi Informasi<br/>Terakreditasi <strong>UNGGUL</strong> · LAM INFOKOM</span></span>
    <h1 id="landing-hero-title">{cms.hero.title||title||'Pahami pilihanmu. Simulasikan dulu.'}</h1>
    <p className="landing-hero-lead">{cms.hero.description||description||'Kenali jalur, biaya, dan langkah pendaftaran sebelum membuat akun.'}</p>
    <div className="landing-hero-actions">
     <Link prefetch={false} className="landing-hero-primary" href={isOpen?'/masuk':'#cek-jalur'}>{isOpen?'Daftar Sekarang':'Cek Jalur Saya'}</Link>
     {isOpen?<Link prefetch={false} className="landing-hero-secondary" href="#cek-jalur">Cek Jalur Saya</Link>:<span className="landing-hero-status" role="status">{endsOn&&today>endsOn?'Pendaftaran ditutup':'Pendaftaran gelombang berikutnya belum dibuka'}</span>}
    </div>
   </div>
   <div className="landing-hero-scene">
    <figure className="landing-hero-visual" aria-hidden="true">{safeCmsImage(backdrop)&&<img className="landing-hero-cms-backdrop" src={backdrop} alt="" width={900} height={506} loading="lazy"/>}<img className="landing-hero-students" src="/images/hero-students.webp" width={1536} height={1024} fetchPriority="high" alt=""/></figure>
    <div className="landing-hero-float landing-hero-float-history"><strong>1979</strong><span>Jejak pendidikan teknologi di Yogyakarta.</span></div>
    <div className="landing-hero-float landing-hero-float-wave"><span>{period??'PMB UTDI'}</span><strong>{status}</strong></div>
    <SocialLinks social={cms.social} location="hero"/>
   </div>
  </div>
 </section>;
}


