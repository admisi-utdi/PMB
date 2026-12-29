'use client';

import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {bacaBerkasTahap3,type BerkasTahap3} from '@/lib/berkas-calon';
import {formatTanggalWaktuId} from '@/lib/format-tanggal-id';
import type {SeleksiKipCalon as Seleksi} from '@/lib/progres-kip';
import {BerkasTahap3Calon} from './BerkasTahap3';
import {PanduanKipCalon} from './PanduanKipCalon';
import type {PanduanKip} from '@/lib/panduan-kip';

const hasilWawancara:Record<string,string>={belum:'Belum wawancara',pending:'Menunggu hasil',lulus:'Lulus',tidak_lulus:'Tidak lulus'};

export function SeleksiKipCalon(){
  const db=useMemo(createPmbClient,[]),[seleksi,setSeleksi]=useState<Seleksi|null>(null);
  const [berkas,setBerkas]=useState<BerkasTahap3[]>([]),[galat,setGalat]=useState('');
  const [panduan,setPanduan]=useState<PanduanKip|null>(null);
  useEffect(()=>{
    let hidup=true;
    void (async()=>{
      const {data,error}=await db.rpc('status_seleksi_kip_calon_pmb');
      if(error||!data||!hidup)return;
      setSeleksi(data);
      if(!data.mundur&&!data.ditetapkan){
        void db.rpc('panduan_kip_calon_pmb',{p_id:data.id}).then(({data:info,error})=>{
          if(!hidup)return;
          if(error)setGalat('Panduan KIP belum dapat dimuat. Muat ulang untuk mencoba lagi.');
          else if(info?.id===data.id)setPanduan(info);
        });
      }
      if(data.dicalonkan){
        const daftar=await bacaBerkasTahap3(db,data.id,true);
        if(hidup)setBerkas(daftar);
      }
    })().catch(()=>{if(hidup)setGalat('Berkas Khusus KIP belum dapat dimuat. Muat ulang halaman untuk mencoba lagi.');});
    return()=>{hidup=false};
  },[db]);
  useEffect(()=>{
    const tujuan=window.location.hash.slice(1);
    if(!berkas.length||(tujuan!=='berkas-kip'&&!berkas.some(b=>b.jenis===tujuan)))return;
    const frame=requestAnimationFrame(()=>{
      const target=document.getElementById(tujuan);
      (tujuan==='berkas-kip'?target?.querySelector('h2'):target)?.scrollIntoView({block:'center'});
    });
    return()=>cancelAnimationFrame(frame);
  },[berkas.length,panduan]);
  if(!seleksi)return null;
  return <div id="seleksi-kip">
    <section className="v2-panel" aria-label="Perkembangan seleksi KIP">
      <h2>Seleksi KIP Kuliah</h2>
      {seleksi.portal_cocok?<p>NIK Anda <strong>sudah cocok</strong> dengan data KIP Kementerian.</p>:
       <p>Data KIP Kementerian belum cocok. Pastikan Anda sudah mendaftar di portal KIP Kementerian.</p>}
      {seleksi.jadwal_wawancara&&<p>Jadwal wawancara · <strong>{formatTanggalWaktuId(seleksi.jadwal_wawancara)}</strong></p>}
      {seleksi.nilai_tpa!==null&&<p>Nilai TPA · <strong>{seleksi.nilai_tpa}</strong></p>}
      {seleksi.hasil_wawancara&&<p>Wawancara · {hasilWawancara[seleksi.hasil_wawancara]}</p>}
      {seleksi.mundur?<p><strong>Pencalonan KIP ditutup karena mengundurkan diri.</strong></p>:
        seleksi.ditetapkan?<p><strong>Ditetapkan · {seleksi.prodi_dicalonkan}</strong></p>:
        seleksi.dicalonkan?<p><strong>Dicalonkan · {seleksi.prodi_dicalonkan}</strong>{seleksi.bisa_unggah&&' Lengkapi dokumen Khusus KIP di bawah ini.'}</p>:
        <p>Unggahan berkas lanjutan tersedia setelah Anda dicalonkan.</p>}
      {panduan&&<PanduanKipCalon panduan={panduan} diForm/>}
      {galat&&<p className="v2-error" role="alert">{galat}</p>}
      {berkas.length>0&&<BerkasTahap3Calon db={db} id={seleksi.id} data={berkas} ubahData={setBerkas} kip bisaUnggah={seleksi.bisa_unggah}/>}
    </section>
  </div>;
}
