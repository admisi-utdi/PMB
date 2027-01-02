'use client';

import {useEffect,useState} from 'react';
import {RplWorkspace} from '@/components/rpl/RplWorkspace';
import {RplAdminOverview} from '@/components/rpl/RplAdminOverview';
import styles from './page.module.css';
import {RplCatalogAdmin} from '@/components/rpl/RplCatalogAdmin';
import {RplDocRulesAdmin} from '@/components/rpl/RplDocRulesAdmin';
type Tab='pengajuan'|'pemeriksaan'|'katalog'|'aturan';
const tabs: [Tab,string][]=[['pengajuan','Seluruh pengajuan'],['pemeriksaan','Pemeriksaan Admisi dan registrasi'],
  ['katalog','Katalog kurikulum'],['aturan','Aturan berkas']];

export default function Page() {
  const [tab,setTab]=useState<Tab>('pengajuan');
  useEffect(()=>{
    function bukaPenugasan(){
      if(window.location.hash==='#tab-rpl-akun')window.location.replace('/admin/pengguna#penugasan');
    }
    bukaPenugasan();
    window.addEventListener('hashchange',bukaPenugasan);
    return ()=>window.removeEventListener('hashchange',bukaPenugasan);
  },[]);
  const [pengajuanId,setPengajuanId]=useState('');
  const [versi,setVersi]=useState(0);
  return <>
    <div className="v2-main"><div role="tablist" aria-label="Kelola RPL" className="v2-tabs kip-tabs" onKeyDown={event=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
      const buttons=Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
      const current=buttons.indexOf(event.target as HTMLButtonElement);
      if(current<0)return;event.preventDefault();
      const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:
        (current+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;
      buttons[next]?.click();buttons[next]?.focus();
    }}>
      {tabs.map(([key,title])=><button key={key} type="button" role="tab" id={`tab-rpl-${key}`}
        aria-selected={tab===key} aria-controls={`panel-rpl-${key}`} tabIndex={tab===key?0:-1}
        disabled={key==='pemeriksaan'&&!pengajuanId}
        className={tab===key?'aktif':''} onClick={()=>setTab(key)}>{title}</button>)}
    </div></div>
    {tabs.map(([key])=><div key={key} role="tabpanel" id={`panel-rpl-${key}`}
      aria-labelledby={`tab-rpl-${key}`} hidden={tab!==key}>
      {tab===key&&(key==='pengajuan'?<RplAdminOverview buka={id=>{setPengajuanId(id);setTab('pemeriksaan')}}/>:
        key==='pemeriksaan'?<><div className="v2-main"><div className="v2-toolbar"><button type="button" onClick={()=>setTab('pengajuan')}>← Kembali ke seluruh pengajuan</button>
          <button type="button" onClick={()=>setVersi(v=>v+1)}>Muat ulang pemeriksaan</button></div></div>
          <RplWorkspace key={`${pengajuanId}-${versi}`} peran="admisi" pengajuanId={pengajuanId}/></>:
        <div className={`v2-main ${styles.setup}`}>
          {key==='katalog'?<RplCatalogAdmin/>:<RplDocRulesAdmin/>}
        </div>)}
    </div>)}
  </>;
}
