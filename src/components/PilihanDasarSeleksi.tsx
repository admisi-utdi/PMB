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
  <LabelIsian petunjuk={nilai==='rapor'?'Seleksi menggunakan nilai rapor, yaitu laporan nilai dari sekolah. Siapkan halaman rapor sesuai persyaratan berkas di bawah.':nilai==='utbk'?'Seleksi menggunakan hasil Ujian Tulis Berbasis Komputer (UTBK). Pilih jika kamu memiliki dokumen hasil UTBK yang diminta.':nilai==='tka'?'Seleksi menggunakan hasil Tes Kemampuan Akademik (TKA). Siapkan dokumen hasil TKA milikmu sesuai persyaratan.':nilai==='prestasi'?'Seleksi menggunakan bukti prestasi. Siapkan sertifikat atau dokumen pencapaian sesuai persyaratan di bawah.':'Pilih dasar penilaian untuk pengajuanmu: Rapor (nilai sekolah), UTBK, TKA, atau Prestasi sesuai yang tersedia. Tes Seleksi belum dapat dipilih.'}>Dasar seleksi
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
