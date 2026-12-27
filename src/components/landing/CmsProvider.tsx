'use client';
import {createContext,useContext,useEffect,useMemo,useState,type ReactNode} from 'react';
import {createPublicDataClient} from '@/lib/public-data';
import {DEFAULT_CMS,normalizeCms,type CmsContent} from '@/lib/cms-content';

const Context=createContext<CmsContent>(DEFAULT_CMS);
const PreviewContext=createContext(false);
export const useCms=()=>useContext(Context);
export const useCmsPreview=()=>useContext(PreviewContext);

export function CmsProvider({children}:{children:ReactNode}){
 const publicDb=useMemo(()=>createPublicDataClient(),[]);
 const [{content,preview},setPage]=useState({content:DEFAULT_CMS,preview:false});
 useEffect(()=>{let active=true;const draft=new URLSearchParams(window.location.search).get('cms_preview')==='draft';
  void (async()=>{
   const query=draft
    ?(await import('@/lib/supabase')).createPmbClient().from('konten_web_pmb').select('isi').eq('status','rancangan').limit(1).maybeSingle()
    :publicDb.from('konten_web_pmb').select('isi').eq('status','terbit').limit(1).maybeSingle();
   const {data,error}=await query;
   if(active&&!error&&data)setPage({content:normalizeCms(data.isi),preview:draft})
  })();return()=>{active=false};
 },[publicDb]);
 return <Context.Provider value={content}><PreviewContext.Provider value={preview}>{preview&&<div role="status" className="cms-preview-banner">Pratinjau rancangan konten web · Hanya terlihat oleh Admin</div>}{children}</PreviewContext.Provider></Context.Provider>;
}

