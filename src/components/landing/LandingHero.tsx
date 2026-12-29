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
 return <><section id="hero" className="landing-hero" aria-labelledby="landing-hero-title">
  <div className="landing-hero-inner">
   <div className="landing-hero-copy">
    <span className="landing-hero-eyebrow">{period??'PMB UTDI'} · {status}</span>
    <h1 id="landing-hero-title">{cms.hero.title||title||'Pahami pilihanmu. Simulasikan dulu.'}</h1>
    <p className="landing-hero-lead">{cms.hero.description||description||'Kenali jalur, biaya, dan langkah pendaftaran sebelum membuat akun.'}</p>
    <div className="landing-hero-actions">
     <Link prefetch={false} className="landing-hero-primary" href={isOpen?'/masuk':'#cek-jalur'}>{isOpen?'Daftar Sekarang':'Cek Jalur Saya'}</Link>
     {isOpen?<Link prefetch={false} className="landing-hero-secondary" href="#cek-jalur">Cek Jalur Saya</Link>:<span className="landing-hero-status" role="status">{endsOn&&today>endsOn?'Pendaftaran ditutup':'Pendaftaran gelombang berikutnya belum dibuka'}</span>}
    </div>
   </div>
   <div className="landing-hero-scene">
    <figure className="landing-hero-visual" aria-hidden="true">{safeCmsImage(backdrop)&&<img className="landing-hero-cms-backdrop" src={backdrop} alt="" width={900} height={506} loading={backdrop==='/images/dita-hero.webp'?'eager':'lazy'}/>}<img className="landing-hero-students" src="/images/hero-students.webp" width={1536} height={1024} fetchPriority="high" alt=""/></figure>
    <a className="landing-hero-accreditation" href="#accreditation-note" aria-label="Akreditasi Unggul, lihat keterangan Magister S2 Teknologi Informasi"><img className="pmb-accreditation-badge" src="/images/accreditation-unggul.webp" alt="Akreditasi Unggul untuk Magister (S2) Teknologi Informasi" width={512} height={512}/></a>
    <div className="landing-hero-facts">
     <div className="landing-hero-float landing-hero-float-history"><strong>1979</strong><span>Jejak pendidikan teknologi di Yogyakarta.</span></div>
     <div className="landing-hero-float landing-hero-float-wave"><span>{period??'PMB UTDI'}</span><strong>{status}</strong></div>
    </div>
    <SocialLinks social={cms.social} location="hero"/>
   </div>
  </div>
 </section><p id="accreditation-note" className="landing-accreditation-note"><span><strong>Magister (S2) Teknologi Informasi</strong></span><span>Terakreditasi <strong>UNGGUL</strong> · LAM INFOKOM</span></p></>;
}


