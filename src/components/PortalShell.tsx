'use client';
import {createContext,useContext,useEffect,useMemo,useState,type ReactNode} from 'react';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {createPmbClient} from '@/lib/supabase';
export type PeranPortal='admin'|'operator'|'calon';
type Akun={id:string;nama:string;email:string;peran:PeranPortal;aktif:boolean};
const AkunContext=createContext<Akun|null>(null);
export function useAkunPortal(){return useContext(AkunContext)}
export const tujuanPortal=(peran:string)=>peran==='admin'?'/admin':peran==='operator'?'/operator':'/calon';
const menu:Record<PeranPortal,[string,string][]>= {
 admin:[['/admin','Pengaturan PMB'],['/admin/pengguna','Pengguna & Hak Akses'],['/admin/akun','Akun']],
 operator:[['/operator','Pendaftaran masuk'],['/operator/pemeriksaan','Pemeriksaan'],['/operator/status','Status pendaftaran'],['/operator/tagihan','Tagihan Keuangan'],['/operator/akun','Akun']],
 calon:[['/calon','Pendaftaran saya'],['/calon/biaya','Rincian biaya'],['/calon/tagihan','Tagihan'],['/calon/status','Status'],['/calon/akun','Akun']],
};
export function PortalShell({area,children}:{area:PeranPortal;children:ReactNode}){
 const db=useMemo(()=>createPmbClient(),[]),path=usePathname();
 const [akun,setAkun]=useState<Akun|null>(null),[muat,setMuat]=useState(true),[galat,setGalat]=useState('');
 useEffect(()=>{let hidup=true;let urutan=0;async function cek(){const giliran=++urutan;try{const {data,error}=await db.auth.getUser();if(error||!data.user){if(hidup&&giliran===urutan){setAkun(null);setGalat('Silakan masuk untuk membuka halaman ini.')}return}const p=await db.from('pengguna').select('id,nama,peran,aktif').eq('id',data.user.id).single();if(p.error)throw p.error;if(hidup&&giliran===urutan){setAkun({...p.data,email:data.user.email??''} as Akun);setGalat('')}}catch(e){if(hidup&&giliran===urutan){setAkun(null);setGalat(e instanceof Error?e.message:'Tidak dapat memeriksa akses akun.')}}finally{if(hidup&&giliran===urutan)setMuat(false)}}void cek();const fokus=()=>void cek();window.addEventListener('focus',fokus);return()=>{hidup=false;window.removeEventListener('focus',fokus)}},[db,path]);
 async function keluar(){const {error}=await db.auth.signOut();if(error){setGalat(error.message);return}window.location.assign('/masuk')}
 const boleh=akun?.aktif&&akun.peran===area;
 return <div className={`v2 portal portal-${area}`}><header className="v2-header"><Link href={`/${area}`}>UTDI PMB <small>{area==='admin'?'Admin':area==='operator'?'Operator':'Calon mahasiswa'}</small></Link><nav aria-label={`Navigasi ${area}`}>{boleh&&menu[area].map(([url,label])=><Link key={url} aria-current={path===url?'page':undefined} className={path===url?'portal-active':''} href={url}>{label}</Link>)}{akun&&<button onClick={()=>void keluar()}>Keluar</button>}</nav></header>
 {muat?<main className="v2-main"><p>Memeriksa akses…</p></main>:!boleh?<main className="v2-main"><section className="v2-panel"><h1>{akun&&!akun.aktif?'Akses dinonaktifkan':'Halaman khusus '+area}</h1><p>{galat||(!akun?.aktif?'Hubungi admin PMB untuk memeriksa akses akun.':'Akun ini memiliki peran '+akun.peran+'. Gunakan ruang kerja sesuai peran akun.')}</p>{akun?.aktif?<Link className="v2-primary" href={tujuanPortal(akun.peran)}>Buka ruang kerja saya</Link>:!akun&&<Link className="v2-primary" href="/masuk">Masuk</Link>}</section></main>:<AkunContext.Provider value={akun}>{children}</AkunContext.Provider>}
 <footer className="v2-footer"><span>PMB UTDI · {area==='admin'?'Administrasi sistem':area==='operator'?'Layanan admisi':'Ruang calon mahasiswa'}</span><span>Versi {process.env.NEXT_PUBLIC_PMB_VERSION} · build {process.env.NEXT_PUBLIC_PMB_BUILD}</span></footer></div>
}
export function AkunPortal(){const akun=useAkunPortal();return <main className="v2-main"><h1>Akun saya</h1><section className="v2-panel"><dl className="portal-account"><dt>Nama</dt><dd>{akun?.nama||'Belum diisi'}</dd><dt>Email</dt><dd>{akun?.email}</dd><dt>Peran</dt><dd>{akun?.peran}</dd><dt>Akses</dt><dd>{akun?.aktif?'Aktif':'Nonaktif'}</dd></dl><p>Peran dan akses akun dikelola oleh admin PMB.</p></section></main>}

