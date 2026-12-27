'use client';

import {useState} from 'react';
import {CAMPUS_PHOTOS,CAMPUS_SOURCE,type CampusPhoto} from '../../../config/campus';
import {useCms} from './CmsProvider';
import {safeCmsImage} from '@/lib/cms-content';

const gallerySource='https://lab.utdi.ac.id/hr2/images/lab_img/';
const localPhotos:Record<string,{src:string;width:number;height:number}>={
 'tugu-depan2_utdi.jpg':{src:'/images/galeri/kampus-janti.webp',width:1200,height:674},
 'lab5.jpg':{src:'/images/galeri/praktik-elektronik.webp',width:300,height:225},
 'pesona.jpeg':{src:'/images/galeri/pesona-lab.webp',width:1040,height:780},
 'prak4.jpg':{src:'/images/galeri/praktik-web.webp',width:1200,height:900},
 'test_bahasa.jpg':{src:'/images/galeri/lab-bahasa.webp',width:1040,height:540},
 'ruang_presentasi.jfif':{src:'/images/galeri/ruang-presentasi.webp',width:1200,height:800},
};

function CampusPhotoCard({photo}:{photo:CampusPhoto}){
 const [failed,setFailed]=useState(false);
 const local=photo.src.startsWith(gallerySource)?localPhotos[photo.src.slice(gallerySource.length)]:undefined;
 return <figure className={`landing-campus-photo${photo.featured?' is-featured':''}`}>
  <div className="landing-campus-image">{failed||!safeCmsImage(photo.src)?<div className="landing-campus-image-fallback"> <span>Foto belum dapat dimuat.</span></div>:local?<img src={local.src} alt={photo.alt} width={local.width} height={local.height} loading="lazy" onError={()=>setFailed(true)}/>:<img src={photo.src} alt={photo.alt} width={1200} height={900} loading="lazy" onError={()=>setFailed(true)}/>}</div>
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

