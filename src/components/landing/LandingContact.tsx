'use client';

import {useEffect,useState} from 'react';
import Link from 'next/link';
import {ArrowRight,ArrowUpRight,Clock3,Mail,MapPin,MessageCircle,Phone} from 'lucide-react';
import {ADMISSION_CONTACT,CAMPUS_MAP_EMBED} from '../../../config/contact';
import {CAMPUS_ADDRESS,CAMPUS_MAP_URL} from '../../../config/campus';
import {useCms} from './CmsProvider';
import {safeCmsLink} from '@/lib/cms-content';

type Props={startsOn?:string|null;endsOn?:string|null;loading:boolean};
function dateWib(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Jakarta',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())}
function displayDate(value:string){return new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Jakarta',day:'numeric',month:'long',year:'numeric'}).format(new Date(`${value}T00:00:00+07:00`))}
function validDate(value?:string|null):value is string{return !!value&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(`${value}T00:00:00+07:00`))}

export function LandingContact({startsOn,endsOn,loading}:Props){
 const {contact}=useCms();
 const [today,setToday]=useState('');
 const [showMap,setShowMap]=useState(false);
 useEffect(()=>{const update=()=>setToday(dateWib());update();const timer=setInterval(update,60000);return()=>clearInterval(timer)},[]);
 const ready=!loading&&!!today;
 const known=validDate(startsOn)&&validDate(endsOn)&&startsOn<=endsOn;
 const open=ready&&known&&startsOn<=today&&today<=endsOn;
 const status=!ready?'Memuat jadwal pendaftaran…':!known?'Jadwal pendaftaran belum diumumkan. Hubungi admisi untuk informasi pembukaan.':today<startsOn?`Pendaftaran dibuka ${displayDate(startsOn)}. Kamu bisa mempelajari pilihan dan biayanya terlebih dahulu.`:today>endsOn?'Periode pendaftaran telah ditutup. Hubungi admisi untuk informasi periode berikutnya.':`Periode pendaftaran dibuka sampai ${displayDate(endsOn)}. Pilihan prodi dan paket mengikuti ketersediaan yang ditetapkan kampus.`;
 return <section id="kontak" className="landing-contact" aria-labelledby="contact-title"><div className="landing-contact-inner">
  <div className="landing-contact-invite"><div><h2 id="contact-title">Masa depanmu dimulai <span>hari ini.</span></h2><p>Mulai pendaftaran atau bicarakan pilihan kuliahmu dengan tim admisi UTDI.</p><p className="landing-contact-status" role="status">{status}</p></div><div className="landing-contact-actions">
   {open?<Link prefetch={false} href="/buat-akun" className="landing-contact-primary">Daftar Sekarang <ArrowRight size={18} aria-hidden="true"/></Link>:<button type="button" className="landing-contact-primary" disabled>{!ready?'Memuat jadwal…':known&&today>endsOn?'Pendaftaran ditutup':'Daftar belum dibuka'}</button>}
   <a href={safeCmsLink(contact.whatsappHref)?contact.whatsappHref:ADMISSION_CONTACT.whatsappHref} className="landing-contact-secondary" target="_blank" rel="noopener noreferrer"><MessageCircle size={20} aria-hidden="true"/>Chat WhatsApp Admisi<span className="landing-contact-sr"> (tab baru)</span></a>
   <Link prefetch={false} className="landing-contact-account" href="/masuk">Sudah mendaftar? Masuk ke akun</Link>
  </div></div>
  <div className="landing-contact-details"><div className="landing-contact-info"><h3>Hubungi admisi</h3><ul>
   <li><Phone size={20} aria-hidden="true"/><div><span>Telepon</span><a href={`tel:${contact.phone.replace(/[^\d+]/g,'')}`}>{contact.phone}</a></div></li>
   <li><Mail size={20} aria-hidden="true"/><div><span>Email</span><a href={`mailto:${encodeURIComponent(contact.email)}`}>{contact.email}</a></div></li>
   <li><Clock3 size={20} aria-hidden="true"/><div><span>Jam layanan</span><p>{contact.hours||'Konfirmasikan jam layanan dan jadwal kunjungan melalui WhatsApp admisi.'}</p></div></li>
   <li><MapPin size={20} aria-hidden="true"/><div><span>Kampus UTDI</span><address>{contact.address||CAMPUS_ADDRESS}</address></div></li>
  </ul></div><div className="landing-contact-map">
   {showMap?<iframe title="Peta lokasi kampus Universitas Teknologi Digital Indonesia" src={CAMPUS_MAP_EMBED} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen/>:<div className="landing-contact-map-placeholder"><MapPin size={32} aria-hidden="true"/><h3>Temui kami di Janti</h3><p>Kenali lokasi kampus sebelum berkunjung.</p><button type="button" onClick={()=>setShowMap(true)}>Tampilkan peta</button><small>Peta Google dimuat setelah tombol ditekan.</small></div>}
   <a className="landing-contact-map-link" href={safeCmsLink(contact.mapUrl)?contact.mapUrl:CAMPUS_MAP_URL} target="_blank" rel="noopener noreferrer">Buka petunjuk arah di Google Maps <ArrowUpRight size={18} aria-hidden="true"/><span className="landing-contact-sr"> (tab baru)</span></a>
  </div></div>
 </div></section>;
}

