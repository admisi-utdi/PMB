'use client';
import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import type {PeranPortal} from './PortalShell';

export type AkunPetugas = {id:string;nama:string;email:string;peran:PeranPortal;aktif:boolean;terkonfirmasi:boolean;nomor_daftar?:string[]};
function labelAkun(item:AkunPetugas) {
  return [item.nama, item.email, item.peran.replaceAll('_',' ')].filter(Boolean).join(' · ') + (item.aktif ? '' : ' (nonaktif)');
}

export function PilihanAkunPetugas({pilihan,pilih,sibuk}:{pilihan:AkunPetugas|null;pilih:(akun:AkunPetugas|null)=>void;sibuk:boolean}){
  const db=useMemo(createPmbClient,[]);
  const [galat,setGalat]=useState('');
  const [cari, setCari] = useState('');
  const [buka, setBuka] = useState(false);
  const [sorot, setSorot] = useState(-1);
  const [teksAkun, setTeksAkun] = useState('');
  const [memuat, setMemuat] = useState(false);
  const [akun, setAkun] = useState<AkunPetugas[]>([]);
  useEffect(() => {
    if (!buka) return;
    let hidup = true;
    setMemuat(true);setGalat('');
    const timer = window.setTimeout(async () => {
      const {data,error} = await db.rpc('daftar_pengguna_pmb', {p_cari:cari.trim(), p_halaman:0});
      if (!hidup) return;
      setAkun(error ? [] : data?.pengguna ?? []);
      if (error) setGalat('Daftar akun belum tersedia.');
      setMemuat(false);
    }, cari ? 180 : 0);
    return () => { hidup = false; window.clearTimeout(timer); };
  }, [db, cari, buka]);

  function pilihAkun(item:AkunPetugas) {
    pilih(item);
    setTeksAkun('');
    setBuka(false);
    setSorot(-1);
  }

  return <>
    <div className="wilayah-cari">
      <label htmlFor="akun-penugasan">Akun</label>
      <input id="akun-penugasan" role="combobox" autoComplete="off" aria-autocomplete="list"
        aria-expanded={buka} aria-controls="opsi-akun" disabled={sibuk}
        aria-activedescendant={buka && akun[sorot] ? 'akun-'+akun[sorot].id : undefined}
        placeholder="Pilih akun atau ketik nama/email" value={pilihan?labelAkun(pilihan):teksAkun}
        onFocus={e=>{setBuka(true);setCari('');setAkun([]);setSorot(-1);e.target.select();}}
        onClick={()=>setBuka(true)} onBlur={()=>setBuka(false)}
        onChange={e=>{setTeksAkun(e.target.value);setCari(e.target.value);pilih(null);setAkun([]);setSorot(-1);setBuka(true);}}
        onKeyDown={e=>{
          if(e.key==='Escape'){setBuka(false);return;}
          if(e.key==='Enter' && buka){e.preventDefault();if(akun[sorot])pilihAkun(akun[sorot]);return;}
          if(e.key!=='ArrowDown' && e.key!=='ArrowUp')return;
          e.preventDefault();setBuka(true);
          if(!akun.length)return;
          const next=e.key==='ArrowDown'?Math.min(sorot+1,akun.length-1):Math.max(0,sorot-1);
          setSorot(next);document.getElementById('akun-'+akun[next].id)?.scrollIntoView({block:'nearest'});
        }}/>
      <div className="wilayah-cari-popover" hidden={!buka}>
        <ul id="opsi-akun" role="listbox" aria-label="Pilihan akun">{akun.map((item,i)=>
          <li key={item.id} id={'akun-'+item.id} role="option" aria-selected={sorot===i}
            onMouseDown={e=>e.preventDefault()} onClick={()=>pilihAkun(item)}>
            <button type="button" tabIndex={-1}>{labelAkun(item)}</button>
          </li>)}</ul>
        {!akun.length&&<small role="status">{memuat?'Memuat akun…':'Akun tidak ditemukan.'}</small>}
      </div>
    </div>
    {galat&&<p role="alert">{galat}</p>}
  </>;
}
