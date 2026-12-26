import {Facebook,Instagram,Music2,Youtube} from 'lucide-react';
import type {CmsSocial} from '@/lib/cms-content';

const networks=[
 {key:'facebook',label:'Facebook UTDI',Icon:Facebook},
 {key:'instagram',label:'Instagram UTDI',Icon:Instagram},
 {key:'tiktok',label:'TikTok UTDI',Icon:Music2},
 {key:'youtube',label:'YouTube UTDI',Icon:Youtube},
] as const;

export function SocialLinks({social,location}:{social:CmsSocial;location:'hero'|'footer'}){
 const active=networks.filter(({key})=>/^https:\/\//i.test(social[key]?.trim()??''));
 if(!active.length)return null;
 return <nav className={`landing-social landing-social-${location}`} aria-label="Media sosial resmi UTDI">
  {active.map(({key,label,Icon})=><a key={key} href={social[key].trim()} target="_blank" rel="noopener noreferrer" aria-label={`${label} (tab baru)`} title={label}><Icon size={19} aria-hidden="true"/></a>)}
 </nav>;
}
