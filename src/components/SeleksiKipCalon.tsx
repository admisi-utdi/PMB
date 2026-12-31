'use client';

import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {bacaBerkasTahap3,type BerkasTahap3} from '@/lib/berkas-calon';
import {JadwalKipCalon} from './JadwalKipCalon';
import type {SeleksiKipCalon as Seleksi} from '@/lib/progres-kip';
import {BerkasTahap3Calon} from './BerkasTahap3';
import {PanduanKipCalon} from './PanduanKipCalon';
import type {PanduanKip} from '@/lib/panduan-kip';

const hasilWawancara:Record<string,string>={belum:'Belum wawancara',pending:'Perlu wawancara ulang',lulus:'Layak dicalonkan',tidak_lulus:'Tidak layak'};

export function SeleksiKipCalon({seleksi,galatJadwal}:{seleksi:Seleksi;galatJadwal:boolean}){
  const db=useMemo(createPmbClient,[]);
  const [berkas,setBerkas]=useState<BerkasTahap3[]>([]),[galat,setGalat]=useState('');
  const [panduan,setPanduan]=useState<PanduanKip|null>(null);
  const id=seleksi?.id,dicalonkan=seleksi?.dicalonkan,ditetapkan=seleksi?.ditetapkan,mundur=seleksi?.mundur;
  useEffect(()=>{
    if(!id||mundur)return;
    let hidup=true;
    void (async()=>{
      if(!ditetapkan){
        void db.rpc('panduan_kip_calon_pmb',{p_id:id}).then(({data:info,error})=>{
          if(!hidup)return;
          if(error)setGalat('Panduan KIP belum dapat dimuat. Muat ulang untuk mencoba lagi.');
          else if(info?.id===id)setPanduan(info);
        });
      }
      if(dicalonkan){
        const daftar=await bacaBerkasTahap3(db,id,true);
        if(hidup)setBerkas(daftar);
      }
    })().catch(()=>{if(hidup)setGalat('Berkas Khusus KIP belum dapat dimuat. Muat ulang halaman untuk mencoba lagi.');});
    return()=>{hidup=false};
  },[db,id,dicalonkan,ditetapkan,mundur]);
  useEffect(()=>{
    const tujuan=window.location.hash.slice(1);
    if(!berkas.length||(tujuan!=='berkas-kip'&&!berkas.some(b=>b.jenis===tujuan)))return;
    const frame=requestAnimationFrame(()=>{
      const target=document.getElementById(tujuan);
      (tujuan==='berkas-kip'?target?.querySelector('h2'):target)?.scrollIntoView({block:'center'});
    });
    return()=>cancelAnimationFrame(frame);
  },[berkas.length,panduan]);
  return <div id="seleksi-kip">
    <section className="v2-panel" aria-label="Perkembangan seleksi KIP">
      <h2>Seleksi KIP Kuliah</h2>
      {seleksi.portal_cocok?<p>NIK Anda <strong>sudah cocok</strong> dengan data KIP Kementerian.</p>:
       <p>Data KIP Kementerian belum cocok. Pastikan Anda sudah mendaftar di portal KIP Kementerian.</p>}
      <JadwalKipCalon seleksi={seleksi} galat={galatJadwal}/>
      {seleksi.nilai_tpa!==null&&<p>Nilai TPA · <strong>{seleksi.nilai_tpa}</strong></p>}
      {seleksi.hasil_wawancara&&<p>Wawancara · {hasilWawancara[seleksi.hasil_wawancara]}</p>}
      {seleksi.mundur?<p><strong>Pencalonan KIP ditutup karena mengundurkan diri.</strong></p>:
        seleksi.ditetapkan?<p><strong>Ditetapkan · {seleksi.prodi_dicalonkan}</strong></p>:
        seleksi.dicalonkan?<p><strong>Dicalonkan · {seleksi.prodi_dicalonkan}</strong>{seleksi.bisa_unggah&&' Lengkapi dokumen Khusus KIP di bawah ini.'}</p>:
        <p>Unggahan berkas lanjutan tersedia setelah Anda dicalonkan.</p>}
      {!mundur&&!ditetapkan&&panduan&&<PanduanKipCalon panduan={panduan} diForm/>}
      {!mundur&&galat&&<p className="v2-error" role="alert">{galat}</p>}
      {!mundur&&dicalonkan&&berkas.length>0&&<BerkasTahap3Calon db={db} id={seleksi.id} data={berkas} ubahData={setBerkas} kip bisaUnggah={seleksi.bisa_unggah}/>}
    </section>
  </div>;
}

