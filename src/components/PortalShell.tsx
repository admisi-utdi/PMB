'use client';
import {useBadgePetugas} from './useBadgePetugas';
import {GerbangMfa,KeamananMfa} from './KeamananMfa';
import {FotoAkunCalon} from './PasFotoCalon';
import {AvatarCalon,AkunCalon} from './AvatarCalon';
import {ToastProvider} from './Toast';
import {BadgeCalon,PemberitahuanCalon} from './PemberitahuanCalon';
import {createContext,useContext,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import Link from 'next/link';
import {tujuanPortal} from '@/lib/tujuan-portal';
import {usePathname} from 'next/navigation';
import {createPmbClient} from '@/lib/supabase';
import {SkeletonLoader} from './SkeletonLoader';
import {CalonProgress} from './CalonProgress';
import {useSlidingPill} from './useSlidingPill';
import {NativeValidationDialog} from './NativeValidationDialog';

export type PeranPortal='admin'|'operator'|'calon'|'kaprodi'|'pengelola_rpl';
type Akun={id:string;nama:string;email:string;peran:PeranPortal;aktif:boolean};
type Item={url:string;label:string;icon:string;children?:{url:string;label:string}[]};
const AkunContext=createContext<Akun|null>(null);
export function useAkunPortal(){return useContext(AkunContext)}
const petugas:Item[]=[
 {url:'/admin/dashboard',label:'Dashboard',icon:'dashboard'},
 {url:'/admin',label:'Pengaturan PMB',icon:'settings',children:[{url:'/admin',label:'Data PMB'},{url:'/admin/whatsapp',label:'WhatsApp otomatis'},{url:'/admin/telegram',label:'Notifikasi Telegram'},{url:'/admin/tema',label:'Tema tampilan PMB'},{url:'/admin/kode-negara',label:'Kode negara'},{url:'/admin/pengguna',label:'Pengguna & Hak Akses'}]},
 {url:'/admin/proses',label:'Proses PMB',icon:'groups',children:[{url:'/admin/proses',label:'Ringkasan proses'},{url:'/admin/tagihan',label:'Pembayaran'},{url:'/admin/kip',label:'Kelola KIP'},{url:'/admin/nim',label:'NIM'},{url:'/admin/audit-nim',label:'Audit NIM'},{url:'/admin/berkas-tahap-3',label:'Berkas Tahap 3'},{url:'/admin/rpl-kerja',label:'Kelola RPL'},{url:'/admin/calon-baru',label:'Calon baru (FU)'}]},
 {url:'/admin/konten',label:'Kelola Konten Web',icon:'web'},
 {url:'/admin/akun',label:'Akun',icon:'person'}
];
const calon:Item[]=[{url:'/calon',label:'Beranda',icon:'timeline'},{url:'/calon/pendaftaran',label:'Pendaftaran',icon:'assignment'},{url:'/calon/rpl',label:'Pengajuan RPL',icon:'assignment'},{url:'/calon/tagihan',label:'Pembayaran',icon:'payments'},{url:'/calon/registrasi',label:'Registrasi & NIM',icon:'receipt_long'},{url:'/calon/dokumen-kip',label:'Dokumen KIP',icon:'assignment'},{url:'/calon/akun',label:'Akun',icon:'person'}];
const operator:Item[]=[{url:'/operator',label:'Proses PMB',icon:'groups',children:[{url:'/operator',label:'Ringkasan proses'},{url:'/operator/tagihan',label:'Pembayaran'},{url:'/operator/nim',label:'NIM'},{url:'/operator/rpl',label:'Alur kerja RPL'},{url:'/operator/calon-baru',label:'Calon baru (FU)'}]},{url:'/operator/akun',label:'Akun',icon:'person'}];
const kaprodi:Item[]=[{url:'/kaprodi',label:'Asesmen RPL',icon:'assignment'},{url:'/kaprodi/akun',label:'Akun',icon:'person'}];
const pengelolaRpl:Item[]=[{url:'/pengelola-rpl',label:'Serah terima RPL',icon:'assignment'},{url:'/pengelola-rpl/akun',label:'Akun',icon:'person'}];
const paths:Record<string,string>={dashboard:'M3 3h7v10H3z M14 3h7v6h-7z M3 17h7v4H3z M14 13h7v8h-7z',settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm8 4-1.6.6-.5 1.2.7 1.6-1.6 1.6-1.6-.7-1.2.5L13 20h-2l-.6-1.6-1.2-.5-1.6.7L6 17l.7-1.6-.5-1.2L4 13v-2l1.6-.6.5-1.2L5.4 7.6 7 6l1.6.7 1.2-.5L11 4h2l.6 1.6 1.2.5 1.6-.7L18 7l-.7 1.6.5 1.2L20 11v2Z',groups:'M8 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2H2Zm12 0v-2a6 6 0 0 0-1-3.4A5 5 0 0 1 16 13h1a5 5 0 0 1 5 5v2h-8Z',web:'M3 5h18v14H3V5Zm0 4h18M7 7h.01M10 7h.01',person:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21v-2a8 8 0 0 1 16 0v2H4Z',logout:'M10 4H4v16h6M14 7l5 5-5 5m5-5H9',assignment:'M8 4H5v17h14V4h-3M9 3h6v3H9V3Zm0 8h6m-6 4h6',payments:'M3 7h18v11H3V7Zm0 3h18M7 15h4',receipt_long:'M5 3h14v18l-3-2-4 2-4-2-3 2V3Zm3 5h8m-8 4h8m-8 4h5',timeline:'M4 6h4m4 0h8M4 12h8m4 0h4M4 18h4m4 0h8M8 4v4m4 2v4m0 2v4',chevron_left:'m15 6-6 6 6 6',expand_more:'m6 9 6 6 6-6',menu:'M3 6h18M3 12h18M3 18h18',close:'M5 5l14 14M19 5 5 19'};
function Icon({name}:{name:string}){return <svg className="app-icon" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>}

export function PortalShell({area,children}:{area:PeranPortal;children:ReactNode}){
 const db=useMemo(()=>createPmbClient(),[]),path=usePathname(),isPetugas=area!=='calon';
 const [akun,setAkun]=useState<Akun|null>(null),[muat,setMuat]=useState(true),[galat,setGalat]=useState('');
 const [punyaKip,setPunyaKip]=useState(false);
 const [punyaRpl,setPunyaRpl]=useState(false);
 const [ciut,setCiut]=useState(false),[drawer,setDrawer]=useState(false),[rail,setRail]=useState(false),[open,setOpen]=useState<string[]>([]);
 const sidebar=useRef<HTMLElement>(null),drawerButton=useRef<HTMLButtonElement>(null);
 const boleh=!!akun?.aktif&&(area==='admin'?akun.peran==='admin':area==='operator'?akun.peran==='admin'||akun.peran==='operator':area==='kaprodi'?akun.peran==='kaprodi':area==='pengelola_rpl'?akun.peran==='pengelola_rpl':akun.peran==='calon');
 const badge=useBadgePetugas(db,boleh&&(area==='admin'||area==='operator'),path);
 function tampilBadge(n:number,label:string){return n>0?<span className="app-menu-badge" aria-label={`${n} ${label} baru belum dibuka`}>{n>99?'99+':n}</span>:null}
 const menu=area==='admin'?petugas:area==='operator'?operator:area==='kaprodi'?kaprodi:area==='pengelola_rpl'?pengelolaRpl:calon.filter(item=>
  (item.url!=='/calon/dokumen-kip'||punyaKip)&&(item.url!=='/calon/rpl'||punyaRpl));
 const home=tujuanPortal(area);
 const menuPath=area==='calon'?({'/calon/biaya':'/calon/tagihan','/calon/status':'/calon/pendaftaran','/calon/nim':'/calon/registrasi'} as Record<string,string>)[path]??path:path;
 const pill=useSlidingPill<HTMLElement>(menuPath,boleh);
 useEffect(()=>{let hidup=true,urutan=0;async function cek(){const giliran=++urutan;try{const {data,error}=await db.auth.getUser();if(error||!data.user){if(hidup&&giliran===urutan){setAkun(null);setGalat('Silakan masuk untuk membuka halaman ini.')}return}const p=await db.from('pengguna').select('id,nama,peran,aktif').eq('id',data.user.id).single();if(p.error)throw p.error;if(hidup&&giliran===urutan){setAkun({...p.data,email:data.user.email??''} as Akun);setGalat('')}}catch(e){if(hidup&&giliran===urutan){setAkun(null);setGalat(e instanceof Error?e.message:'Tidak dapat memeriksa akses akun.')}}finally{if(hidup&&giliran===urutan)setMuat(false)}}void cek();const fokus=()=>void cek();window.addEventListener('focus',fokus);return()=>{hidup=false;window.removeEventListener('focus',fokus)}},[db,path]);
 useEffect(()=>{if(area!=='calon'||!akun?.id){setPunyaKip(false);setPunyaRpl(false);return}let hidup=true;
  const baca=()=>{void db.from('pendaftaran').select('status,rincian_biaya').eq('pengguna_id',akun.id).then(({data,error})=>{
   if(hidup){setPunyaKip(!error&&(data??[]).some(item=>item.rincian_biaya?.kelompok==='kip'));
    setPunyaRpl(!error&&(data??[]).some(item=>item.rincian_biaya?.jalur==='rpl'&&['diperiksa','diterima'].includes(item.status)));}
  });};baca();window.addEventListener('focus',baca);
  return()=>{hidup=false;window.removeEventListener('focus',baca)};},[area,akun?.id,db,path]);
 useEffect(()=>{setCiut(localStorage.getItem('pmb-sidebar-ciut')==='1')},[]);
 useEffect(()=>{if(!isPetugas)return;const current=menu.find(item=>item.url===path||item.children?.some(child=>child.url===path)||(path===`/${area}/pendaftaran`&&item.url===`/${area}/proses`)||(path==='/operator/pendaftaran'&&item.url==='/operator'));if(current)setOpen(before=>before.includes(current.url)?before:[...before,current.url])},[path,isPetugas,menu]);
 useEffect(()=>{setDrawer(false);setRail(false)},[path]);
 useEffect(()=>{if(!drawer)return;const previous=document.activeElement as HTMLElement|null;document.body.style.overflow='hidden';const frame=requestAnimationFrame(()=>sidebar.current?.querySelector<HTMLElement>('a,button')?.focus());function key(event:KeyboardEvent){if(event.key==='Escape'){setDrawer(false);return}if(event.key!=='Tab')return;const nodes=[...(sidebar.current?.querySelectorAll<HTMLElement>('a[href],button:not([disabled])')??[])];const first=nodes[0],last=nodes.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus()}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus()}}document.addEventListener('keydown',key);return()=>{cancelAnimationFrame(frame);document.body.style.overflow='';document.removeEventListener('keydown',key);(drawerButton.current??previous)?.focus()}},[drawer]);
 async function keluar(){const {error}=await db.auth.signOut();if(error){setGalat(error.message);return}window.location.assign('/masuk')}
 useEffect(()=>{
  if(!drawer)return;
  const lebar=window.matchMedia('(min-width:600px)');
  const tutup=()=>{if(lebar.matches)setDrawer(false)};
  lebar.addEventListener('change',tutup);
  return ()=>lebar.removeEventListener('change',tutup);
 },[drawer]);
 function toggleGroup(url:string){setOpen(before=>before.includes(url)?before.filter(v=>v!==url):[...before,url])}
 const role=akun?.peran==='operator'?'Operator':akun?.peran==='admin'?'Admin':akun?.peran==='kaprodi'?'Kaprodi':akun?.peran==='pengelola_rpl'?'Pengelola RPL':akun?.peran==='calon'?'Calon':area==='admin'?'Admin':area==='operator'?'Operator':area==='kaprodi'?'Kaprodi':area==='pengelola_rpl'?'Pengelola RPL':'Calon';
 const isi=<div className={`v2 portal portal-${area} app-shell ${ciut?'app-collapsed':''} ${drawer?'app-drawer-open':''} ${rail?'app-rail-open':''}`}>
  {drawer&&<button className="app-scrim" aria-label="Tutup menu" onClick={()=>setDrawer(false)}/>}
  <aside ref={sidebar} className="app-sidebar" aria-label={`Menu ${role}`}>
   <div className="app-sidebar-head"><Link href={home} className="app-brand"><span className="app-brand-mark">U</span><span className="app-side-label">UTDI PMB<small>{role}</small></span></Link><button className="app-collapse" aria-label={ciut?'Lebarkan menu':'Ciutkan menu'} title={ciut?'Lebarkan menu':'Ciutkan menu'} onClick={()=>{const next=!ciut;setCiut(next);localStorage.setItem('pmb-sidebar-ciut',next?'1':'0')}}><Icon name="chevron_left"/></button><button className="app-close" aria-label="Tutup menu" onClick={()=>setDrawer(false)}><Icon name="close"/></button></div>
   <nav className="app-nav" aria-label="Navigasi utama">{boleh&&menu.map((item,index)=>{const active=item.url===menuPath||!!item.children?.some(child=>child.url===path)||(path===`/${area}/pendaftaran`&&(item.url===`/${area}/proses`||area==='operator'&&item.url==='/operator')),expanded=open.includes(item.url);return <div key={item.url} className={index===menu.length-1?'app-separated':''}>{item.children?<><div className={`app-parent ${active?'app-active':''}`}><Link href={item.url} className="app-link" title={item.label} aria-current={active&&!item.children.some(child=>expanded&&child.url===path)?'page':undefined} onClick={event=>{if((window.innerWidth<1024||ciut)&&!rail){event.preventDefault();setRail(true);setOpen(before=>before.includes(item.url)?before:[...before,item.url])}}}><Icon name={item.icon}/><span className="app-side-label">{item.label}</span>{item.label==='Proses PMB'&&tampilBadge(badge.jumlah.pendaftar+badge.jumlah.pembayaran,'aktivitas')}</Link><button className="app-group-toggle" aria-label={`${expanded?'Tutup':'Buka'} submenu ${item.label}`} aria-expanded={expanded} onClick={()=>toggleGroup(item.url)}><Icon name="expand_more"/></button></div>{expanded&&<div className="app-submenu">{item.children.map(child=><Link key={child.url} href={child.url} title={child.label} onClick={()=>{setDrawer(false);setRail(false);void badge.baca(child.url);window.dispatchEvent(new Event('pmb:muat-halaman'))}} className={path===child.url?'app-sub-active':''} aria-current={path===child.url?'page':undefined}>{child.label}{child.label==='NIM'&&badge.jumlah.nim>0&&<span className="app-menu-badge" title="Menunggu penerbitan NIM" aria-label={`${badge.jumlah.nim} calon menunggu penerbitan NIM`}>{badge.jumlah.nim>99?'99+':badge.jumlah.nim}</span>}{tampilBadge(child.label==='Ringkasan proses'?badge.jumlah.pendaftar:child.label==='Pembayaran'?badge.jumlah.pembayaran:0,child.label==='Pembayaran'?'pembayaran':'pendaftar')}</Link>)}</div>}</>:<Link href={item.url} onClick={()=>setDrawer(false)} className={`app-link ${active?'app-active':''}`} title={item.label} aria-current={active?'page':undefined}><Icon name={item.icon}/><span className="app-side-label">{item.label}</span>{!isPetugas&&<BadgeCalon url={item.url}/>}</Link>}</div>})}{akun&&<button className="app-link app-logout" onClick={()=>void keluar()} title="Keluar"><Icon name="logout"/><span className="app-side-label">Keluar</span></button>}</nav>
  </aside>
  <div className="app-workspace"><header className="app-topbar"><div className="app-top-start">{<button ref={drawerButton} className="app-hamburger" aria-label="Buka menu" aria-expanded={drawer} onClick={()=>setDrawer(true)}><Icon name="menu"/></button>}{isPetugas&&<button className="app-rail-toggle" aria-label={rail?'Ciutkan menu':'Lebarkan menu'} aria-expanded={rail} onClick={()=>setRail(!rail)}><Icon name="menu"/></button>}<Link href={home} className="app-top-brand">UTDI PMB <small>{role}</small></Link></div><div className="app-top-actions">{akun&&boleh&&!isPetugas?<AvatarCalon akun={akun} keluar={()=>void keluar()}/>:<>{boleh&&<Link href={'/'+area+'/akun'} className="app-account" aria-label="Akun saya"><Icon name="person"/><span>{akun?.nama||'Akun'}</span></Link>}{akun&&<button onClick={()=>void keluar()}>Keluar</button>}</>}</div></header>
   {boleh&&!isPetugas&&<AkunContext.Provider value={akun}><CalonProgress/></AkunContext.Provider>}
   <div className="app-page">{muat?<main className="v2-main"><SkeletonLoader label="Memeriksa akses"/></main>:!boleh?<main className="v2-main"><section className="v2-panel"><h1>{akun&&!akun.aktif?'Akses dinonaktifkan':'Halaman khusus '+area}</h1><p>{galat||(!akun?.aktif?'Hubungi admin PMB untuk memeriksa akses akun.':'Akun ini memiliki peran '+akun.peran+'. Gunakan ruang kerja sesuai peran akun.')}</p>{akun?.aktif?<Link className="v2-primary" href={tujuanPortal(akun.peran)}>Buka ruang kerja saya</Link>:!akun&&<Link className="v2-primary" href="/masuk">Masuk</Link>}</section></main>:<AkunContext.Provider value={akun}><GerbangMfa role={akun.peran}>{children}</GerbangMfa></AkunContext.Provider>}</div>
   <footer className="v2-footer"><span>PMB UTDI · {isPetugas?'Administrasi sistem':'Ruang calon mahasiswa'}</span><span>Versi {process.env.NEXT_PUBLIC_PMB_VERSION} · build {process.env.NEXT_PUBLIC_PMB_BUILD || 'drive-ta-38'}</span></footer>
  </div>
  {!isPetugas&&boleh&&<nav ref={pill.ref} className="app-bottom-nav sliding-pill-track" aria-label="Navigasi calon mahasiswa"><span className="sliding-pill-indicator" style={pill.style} aria-hidden="true"/>{calon.filter(item=>['/calon','/calon/pendaftaran','/calon/tagihan','/calon/registrasi'].includes(item.url)).map(item=><Link key={item.url} href={item.url} className={menuPath===item.url?'app-active':''} aria-current={menuPath===item.url?'page':undefined}><Icon name={item.icon}/><span>{item.label==='Registrasi & NIM'?'Registrasi':item.label}</span><BadgeCalon url={item.url}/></Link>)}</nav>}
  <NativeValidationDialog/>
 </div>;
 if(!boleh||!akun)return isi;
 return <ToastProvider key={area+':'+akun.id}>
  {isPetugas?isi:<FotoAkunCalon penggunaId={akun.id}><PemberitahuanCalon penggunaId={akun.id}>{isi}</PemberitahuanCalon></FotoAkunCalon>}
 </ToastProvider>;
}
export function AkunPortal(){const akun=useAkunPortal();if(akun?.peran==='calon')return <AkunCalon akun={akun}/>;return <main className="v2-main"><h1>Akun saya</h1><section className="v2-panel"><dl className="portal-account"><dt>Nama</dt><dd>{akun?.nama||'Belum diisi'}</dd><dt>Email</dt><dd>{akun?.email}</dd><dt>Peran</dt><dd>{akun?.peran}</dd><dt>Akses</dt><dd>{akun?.aktif?'Aktif':'Nonaktif'}</dd></dl><p>Peran dan akses akun dikelola oleh admin PMB.</p></section>{akun&&<KeamananMfa/>}</main>}

