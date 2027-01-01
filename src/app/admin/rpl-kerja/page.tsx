'use client';

import {useState} from 'react';
import {RplWorkspace} from '@/components/rpl/RplWorkspace';
import {KaprodiAccessAdmin} from '@/components/rpl/KaprodiAccessAdmin';
import styles from './page.module.css';
import {RplCatalogAdmin} from '@/components/rpl/RplCatalogAdmin';
import {RplDocRulesAdmin} from '@/components/rpl/RplDocRulesAdmin';
type Tab='pengajuan'|'akun'|'katalog'|'aturan';
const tabs: [Tab,string][]=[['pengajuan','Pengajuan'],['akun','Akun dan penugasan'],
  ['katalog','Katalog kurikulum'],['aturan','Aturan berkas']];

export default function Page() {
  const [tab,setTab]=useState<Tab>('pengajuan');
  return <>
    <div className="v2-main"><div role="tablist" aria-label="Kelola RPL" className="v2-tabs kip-tabs">
      {tabs.map(([key,title])=><button key={key} type="button" role="tab" id={`tab-rpl-${key}`}
        aria-selected={tab===key} aria-controls={`panel-rpl-${key}`} tabIndex={tab===key?0:-1}
        className={tab===key?'aktif':''} onClick={()=>setTab(key)}>{title}</button>)}
    </div></div>
    {tabs.map(([key])=><div key={key} role="tabpanel" id={`panel-rpl-${key}`}
      aria-labelledby={`tab-rpl-${key}`} hidden={tab!==key}>
      {tab===key&&(key==='pengajuan'?<RplWorkspace peran="admisi"/>:
        <div className={`v2-main ${styles.setup}`}>
          {key==='akun'?<KaprodiAccessAdmin/>:key==='katalog'?<RplCatalogAdmin/>:<RplDocRulesAdmin/>}
        </div>)}
    </div>)}
  </>;
}

