'use client';

import {useState} from 'react';
import {ImageOff} from 'lucide-react';
import {CAMPUS_PHOTOS,CAMPUS_SOURCE,type CampusPhoto} from '../../../config/campus';
import {useCms} from './CmsProvider';
import {safeCmsImage} from '@/lib/cms-content';

function CampusPhotoCard({photo}:{photo:CampusPhoto}){
 const [failed,setFailed]=useState(false);
 return <figure className={`landing-campus-photo${photo.featured?' is-featured':''}`}>
  <div className="landing-campus-image">{failed||!safeCmsImage(photo.src)?<div className="landing-campus-image-fallback"><ImageOff size={28} aria-hidden="true"/><span>Foto belum dapat dimuat.</span></div>:<img src={photo.src} alt={photo.alt} loading="lazy" onError={()=>setFailed(true)}/>}</div>
  <figcaption><h3>{photo.title}</h3><p>{photo.caption}</p></figcaption>
 </figure>;
}

export function LandingCampus(){
 const cms=useCms();
 return <section id="kehidupan-kampus" className="landing-campus" aria-labelledby="campus-title"><div className="landing-campus-inner">
  <div className="landing-campus-heading"><h2 id="campus-title">Kenali ruang untuk <span>bertumbuh.</span></h2><p>Lihat suasana belajar dan kegiatan kampus melalui dokumentasi Laboratorium UTDI.</p></div>
  <div className="landing-campus-grid">{cms.gallery.map(photo=><CampusPhotoCard key={photo.id} photo={photo}/>)}</div>
  {cms.gallery.every(photo=>CAMPUS_PHOTOS.some(original=>original.id===photo.id&&original.src===photo.src))&&<p className="landing-campus-source">Foto arsip dari <a href={CAMPUS_SOURCE}>galeri resmi Laboratorium UTDI</a>. Dokumentasi menggambarkan kegiatan pada saat pengambilan foto; fasilitas dapat berkembang.</p>}
 </div></section>;
}

