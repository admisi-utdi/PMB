import {PROGRAMS,type Program} from '../../config/programs';
import {LANDING_FAQ,type FaqEntry} from '../../config/faq';
import {ALUMNI_TESTIMONIALS,type AlumniTestimonial} from '../../config/testimonials';
import {CAMPUS_PHOTOS,type CampusPhoto,CAMPUS_ADDRESS,CAMPUS_MAP_URL} from '../../config/campus';
import {ADMISSION_CONTACT} from '../../config/contact';
import {DEFAULT_KIP,selaraskanDesilKip,type KipContent} from './kip-content';

export type Announcement={id:string;title:string;body:string;href:string;startsOn:string;endsOn:string;active:boolean;popup?:boolean;imageUrl?:string;imageAlt?:string;linkLabel?:string};
export type CmsProgram=Program&{imageUrl?:string};
export type CmsPathway={id:string;title:string;points:string[]};
export type CmsContact={email:string;phone:string;whatsappHref:string;hours:string;address:string;mapUrl:string};
export type CmsSocial={facebook:string;instagram:string;tiktok:string;youtube:string};
export type CmsContent={
 hero:{title:string;description:string;imageUrl:string;alumniCount:number};
 announcements:Announcement[];
 programs:CmsProgram[];
 pathways:CmsPathway[];
 kip:KipContent|null;
 faq:FaqEntry[];
 gallery:CampusPhoto[];
 testimonials:AlumniTestimonial[];
 contact:CmsContact;
 social:CmsSocial;
};

export const DEFAULT_CMS:CmsContent={
 hero:{title:'',description:'',imageUrl:'/images/dita-hero.webp',alumniCount:7500},
 announcements:[],
 programs:PROGRAMS,
 pathways:[
  {id:'reguler',title:'Non-RPL · kelas Reguler',points:['Non-RPL tidak memakai pengakuan pembelajaran sebelumnya.','Kelas Reguler kuliah pagi; pilih dasar seleksi yang sedang dibuka.']},
  {id:'rapor',title:'Rapor & Prestasi',points:['Gunakan rapor atau bukti prestasi sesuai ketentuan.','Syarat dan potongan mengikuti hasil verifikasi.']},
  {id:'utbk',title:'UTBK & TKA',points:['Gunakan hasil penilaian yang tersedia untuk prodi pilihan.','Periksa persyaratan sebelum mengirim pendaftaran.']},
  {id:'rpl',title:'RPL',points:['Tersedia kategori dari UTDI dan bukan dari UTDI.','S1 dapat memilih kelas pagi atau malam; pengakuan SKS mengikuti asesmen.']},
  {id:'kerjasama',title:'Kemitraan',points:['Untuk calon dari lembaga atau program kerja sama.','IPI dan SPP mengikuti paket masing-masing mitra.']},
  {id:'kip',title:'KIP & Beasiswa',points:['KIP mengikuti proses dan hasil seleksi.','Jika tidak lolos KIP, tersedia skema cadangan sesuai ketentuan.']},
 ],
 kip:null,
 faq:LANDING_FAQ.map(item=>item.id==='dua-prodi'?{...item,answer:'Pada KIP Kuliah, pilih Prodi 1 dan Prodi 2 yang berbeda. Jalur lain mengikuti jumlah pilihan pada formulir yang tersedia.'}:item),
 gallery:CAMPUS_PHOTOS,
 testimonials:ALUMNI_TESTIMONIALS,
 contact:{email:ADMISSION_CONTACT.email,phone:ADMISSION_CONTACT.phone,whatsappHref:ADMISSION_CONTACT.whatsappHref,hours:ADMISSION_CONTACT.hours??'',address:CAMPUS_ADDRESS,mapUrl:CAMPUS_MAP_URL},
 social:{facebook:'https://www.facebook.com/utdi.official/?locale=id_ID',instagram:'https://www.instagram.com/utdi_official/?hl=id',tiktok:'https://www.tiktok.com/@utdi_official',youtube:'https://www.youtube.com/c/UniversitasTeknologiDigitalIndonesia'},
};

export function normalizeCms(raw:unknown):CmsContent{
 const v=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw as Partial<CmsContent>:{};
 return {
  hero:{...DEFAULT_CMS.hero,...(v.hero&&typeof v.hero==='object'?v.hero:{})},
  announcements:Array.isArray(v.announcements)?v.announcements:DEFAULT_CMS.announcements,
  programs:Array.isArray(v.programs)?v.programs:DEFAULT_CMS.programs,
  pathways:Array.isArray(v.pathways)?v.pathways.map(item=>{
   if(item?.id==='reguler'&&item.title==='Reguler Non-RPL'&&item.points?.[0]==='Untuk pendidikan tanpa pengakuan pembelajaran sebelumnya.')return DEFAULT_CMS.pathways[0];
   if(item?.id==='rpl'&&item.title==='RPL'&&item.points?.[1]==='Pengakuan SKS serta biaya Anvullen mengikuti asesmen.')return DEFAULT_CMS.pathways[3];
   return item;
  }):DEFAULT_CMS.pathways,
  kip:v.kip&&typeof v.kip==='object'?selaraskanDesilKip({...DEFAULT_KIP,...v.kip}):null,
  faq:Array.isArray(v.faq)?v.faq:DEFAULT_CMS.faq,
  gallery:Array.isArray(v.gallery)?v.gallery:DEFAULT_CMS.gallery,
  testimonials:Array.isArray(v.testimonials)?v.testimonials:DEFAULT_CMS.testimonials,
  contact:{...DEFAULT_CMS.contact,...(v.contact&&typeof v.contact==='object'?v.contact:{})},
  social:{...DEFAULT_CMS.social,...(v.social&&typeof v.social==='object'?v.social:{})},
 };
}

export function safeCmsImage(src:string){return src.startsWith('/')&&!src.startsWith('//')||/^https:\/\//i.test(src)}
export function safeCmsLink(href:string){return href.startsWith('/')&&!href.startsWith('//')||href.startsWith('#')||/^https:\/\//i.test(href)}
