'use client';

import {useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {kabarkanPerkembanganCalon} from '@/lib/perkembangan-calon';
import {ConfirmDialog} from './ConfirmDialog';
import {useOrbitBusy} from './OrbitDot';
import {useToast} from './Toast';

type Tawaran={id:string;status:string;rincian_biaya:{verifikasi_tarif_kip?:string;persetujuan_subsidi_kip?:string;biaya_berkala?:number;tagihan_pertama?:number;bulan_awal?:number}|null};
const rupiah=(nilai:number)=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(nilai);

export function PersetujuanSubsidiKipCalon({pendaftaran:p}:{pendaftaran:Tawaran}){
 const db=createPmbClient();
 const toast=useToast();
 const [pilihan,setPilihan]=useState<boolean|null>(null),[sibuk,setSibuk]=useOrbitBusy('Menyimpan jawaban Subsidi 500…');
 const [galat,setGalat]=useState('');
 const rincian=p.rincian_biaya;
 if(p.status==='diterima'||rincian?.verifikasi_tarif_kip!=='subsidi')return null;
 const jawaban=rincian.persetujuan_subsidi_kip;
 if(!['menunggu','setuju','ditolak'].includes(jawaban??''))return null;
 async function simpan(){
  if(pilihan===null||sibuk)return;
  setSibuk(true);setGalat('');
  const {error}=await db.rpc('jawab_subsidi_kip',{p_pendaftaran:p.id,p_setuju:pilihan});
  setSibuk(false);
  if(error){setGalat(error.message);return}
  setPilihan(null);
  toast('sukses',pilihan?'Kesediaan menerima Subsidi 500 tersimpan.':'Penolakan Subsidi 500 tersimpan.');
  kabarkanPerkembanganCalon();
 }
 return <section className="v2-panel" aria-labelledby="subsidi-kip-judul">
  <h2 id="subsidi-kip-judul">Penawaran Subsidi 500</h2>
  <p>Anda tidak lolos seleksi KIP Kuliah. Admisi menawarkan pembiayaan <strong>{rupiah(Number(rincian.biaya_berkala??0))} per bulan</strong>.</p>
  {Number.isFinite(rincian.tagihan_pertama)&&<p>Perkiraan tagihan registrasi pertama: <strong>{rupiah(Number(rincian.tagihan_pertama))}</strong>{rincian.bulan_awal?` (termasuk ${rincian.bulan_awal} bulan awal)` : ''}. Tagihan terbit setelah keputusan penerimaan PMB.</p>}
  {jawaban==='menunggu'?<><p>Pilih apakah Anda bersedia. Keputusan penerimaan PMB menunggu jawaban Anda.</p>
    <div className="v2-toolbar"><button type="button" className="v2-primary" onClick={()=>setPilihan(true)}>Saya bersedia</button>
      <button type="button" onClick={()=>setPilihan(false)}>Tidak bersedia</button></div></>:
    <p role="status"><strong>{jawaban==='setuju'?'Anda bersedia menerima Subsidi 500.':'Anda tidak bersedia menerima Subsidi 500.'}</strong> {jawaban==='setuju'?'Tunggu keputusan penerimaan resmi dari Admisi.':'Admisi akan meninjau pilihan pembiayaan berikutnya.'}</p>}
  {galat&&<p role="alert" className="v2-error">{galat}</p>}
  <ConfirmDialog open={pilihan!==null} title={pilihan?'Terima penawaran Subsidi 500?':'Tolak penawaran Subsidi 500?'}
    description={pilihan?'Anda menyatakan bersedia dengan tarif yang ditampilkan. Penerimaan PMB dan tagihan diproses setelah Admisi mengambil keputusan.':'Admisi akan meninjau pilihan pembiayaan lain. Penolakan ini dicatat dalam riwayat pendaftaran.'}
    confirmLabel={pilihan?'Ya, saya bersedia':'Ya, saya tidak bersedia'} danger={pilihan===false} busy={sibuk}
    onCancel={()=>setPilihan(null)} onConfirm={()=>void simpan()}/>
 </section>;
}

