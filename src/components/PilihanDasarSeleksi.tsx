'use client';

import {useId} from 'react';
import {LabelIsian} from './LabelIsian';
import {labelMetodeSeleksi,labelTesBelumDibuka,seleksiTerbuka} from '@/lib/pilihan-pendaftaran';

type Props={opsi:string[];nilai:string;ubah:(nilai:string)=>void};

export function PilihanDasarSeleksi({opsi,nilai,ubah}:Props){
 const catatanId=useId();
 const tersedia=seleksiTerbuka(opsi);
 const adaTes=opsi.includes('tes');

 return <div>
  <LabelIsian petunjuk={nilai==='rapor'?'Seleksi berdasarkan nilai rapor sekolah.':nilai==='utbk'?'Gunakan hasil Ujian Tulis Berbasis Komputer (UTBK).':nilai==='tka'?'Gunakan hasil Tes Kemampuan Akademik (TKA).':nilai==='prestasi'?'Gunakan sertifikat atau bukti prestasi.':'Pilih dasar penilaian sesuai bukti yang kamu miliki.'}>Dasar seleksi
   <select value={tersedia.includes(nilai)?nilai:''} disabled={tersedia.length===0} aria-describedby={adaTes?catatanId:undefined} onChange={event=>{
    const pilihan=event.currentTarget.value;
    if(pilihan!==nilai&&tersedia.includes(pilihan))ubah(pilihan);
   }}>
    <option value="" disabled>Pilih dasar seleksi</option>
    {opsi.map(dasar=><option key={dasar} value={dasar} disabled={dasar==='tes'}>{dasar==='tes'?labelTesBelumDibuka:labelMetodeSeleksi[dasar]??dasar}</option>)}
   </select>
  </LabelIsian>
  {adaTes&&<small id={catatanId}>{labelTesBelumDibuka}</small>}
 </div>;
}
