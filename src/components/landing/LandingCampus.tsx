'use client';

import {useState} from 'react';
import Image from 'next/image';
import {ImageOff} from 'lucide-react';
import {CAMPUS_PHOTOS,CAMPUS_SOURCE,type CampusPhoto} from '../../../config/campus';

function CampusPhotoCard({photo}:{photo:CampusPhoto}){
 const [failed,setFailed]=useState(false);
 return <figure className={`landing-campus-photo${photo.featured?' is-featured':''}`}>
  <div className="landing-campus-image">{failed?<div className="landing-campus-image-fallback"><ImageOff size={28} aria-hidden="true"/><span>Foto belum dapat dimuat.</span><a href={CAMPUS_SOURCE}>Buka galeri sumber</a></div>:<Image src={photo.src} alt={photo.alt} fill sizes={photo.featured?'(max-width: 600px) 100vw, (max-width: 900px) 100vw, 66vw':'(max-width: 600px) 100vw, (max-width: 900px) 50vw, 33vw'} loading="lazy" onError={()=>setFailed(true)}/>}</div>
  <figcaption><h3>{photo.title}</h3><p>{photo.caption}</p></figcaption>
 </figure>;
}

export function LandingCampus(){
 return <section id="kehidupan-kampus" className="landing-campus" aria-labelledby="campus-title"><div className="landing-campus-inner">
  <div className="landing-campus-heading"><h2 id="campus-title">Kenali ruang untuk <span>bertumbuh.</span></h2><p>Lihat suasana belajar dan kegiatan kampus melalui dokumentasi Laboratorium UTDI.</p></div>
  <div className="landing-campus-grid">{CAMPUS_PHOTOS.map(photo=><CampusPhotoCard key={photo.id} photo={photo}/>)}</div>
  <p className="landing-campus-source">Foto arsip dari <a href={CAMPUS_SOURCE}>galeri resmi Laboratorium UTDI</a>. Dokumentasi menggambarkan kegiatan pada saat pengambilan foto; fasilitas dapat berkembang.</p>
 </div></section>;
}
