'use client';

import {createContext,useContext,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {usePathname} from 'next/navigation';
import {createPmbClient} from '@/lib/supabase';
import {registrasiTerverifikasi} from '@/lib/pembayaran-pmb';
import {sisaTagihan} from '@/lib/sisa-tagihan';
import {labelTarifPenggantiKip,menggunakanProgresKip,progresKip} from '@/lib/progres-kip';
import {bacaBerkasTahap3,type BerkasTahap3} from '@/lib/berkas-calon';
import type {PanduanKip} from '@/lib/panduan-kip';
import {agendaKip,SeleksiBersama,useStatusSeleksiKip} from './JadwalKipCalon';
import {usePembaruanCalon} from './usePembaruanCalon';
import {useToast} from './Toast';
import styles from './PemberitahuanCalon.module.css';

type Pendaftaran={id:string;nomor:string;nama:string;kode_prodi:string;status:string;hasil_pembiayaan:string;mundur_pada:string|null;rincian_biaya:{tagihan_pertama?:number;biaya_daftar?:number;biaya_berkala?:number;bulan_awal?:number;kelompok?:string;verifikasi_tarif_kip?:string;persetujuan_subsidi_kip?:string}|null};
type Tagihan={kredit_pengalihan?:number;jenis:string;nominal:number;status:string;pembayar:string};
type Ringkasan={pendaftaran:Pendaftaran|null;prodi:string;biayaDaftar:number;biayaDaftarLunas:boolean;tagihanLunas:boolean;suratTersedia:boolean;nimTerbit:boolean;nimSudahDiterbitkan:boolean;nimAktif:boolean;nomorNim:string|null;perbaikan?:Pick<BerkasTahap3,'jenis'|'nama'|'catatan'|'revisi'>[];galatBerkas?:boolean;perluBayar?:number;berkasKip?:BerkasTahap3[]};

function bacaanTerakhir(kunci:string){
 try{return localStorage.getItem(kunci)??''}catch{return ''}
}

// Satu pembacaan untuk Beranda, progres dan penanda navigasi. Tidak memuat ulang formulir.
function useRingkasan(penggunaId:string){
 const path=usePathname();
 const toast=useToast();
 const db=useMemo(()=>createPmbClient(),[]);
 const [panduan,setPanduan]=useState<PanduanKip|null>(null);
 const [galatKip,setGalatKip]=useState(false);
 const [ringkasan,setRingkasan]=useState<Ringkasan|null>(null),[muat,setMuat]=useState(true),[galat,setGalat]=useState('');
 const refresh=usePembaruanCalon();
 useEffect(()=>{let hidup=true;setGalat('');void (async()=>{
  const {data:p,error}=await db.from('pendaftaran').select('id,nomor,nama,kode_prodi,status,hasil_pembiayaan,mundur_pada,rincian_biaya').eq('pengguna_id',penggunaId).order('dikirim_pada',{ascending:false}).limit(1);
  if(error)throw error;
  const calon=(p?.[0]??null) as Pendaftaran|null;
  if(!calon){if(hidup)setRingkasan({pendaftaran:null,prodi:'',biayaDaftar:0,biayaDaftarLunas:false,tagihanLunas:false,suratTersedia:false,nimTerbit:false,nimSudahDiterbitkan:false,nimAktif:false,nomorNim:null});return}
  const perluPanduan=calon.rincian_biaya?.kelompok==='kip'&&calon.hasil_pembiayaan==='menunggu'&&
   !calon.mundur_pada&&calon.status!=='ditolak'&&calon.rincian_biaya.verifikasi_tarif_kip!=='menunggu';
  const [prodi,tagihan,surat,nim,identitasNim,berkasTahap3,kip]=await Promise.all([
   path==='/calon'?db.from('program_studi').select('nama,jenjang').eq('kode',calon.kode_prodi).maybeSingle():null,
   db.from('tagihan').select('jenis,urutan,nominal,status,pembayar,kredit_pengalihan').eq('pendaftaran_id',calon.id),
   path==='/calon'||!menggunakanProgresKip(calon)
    ?db.from('surat_penerimaan_pmb').select('id_drive').eq('pendaftaran_id',calon.id).maybeSingle():null,
   db.rpc('status_nim_pmb',{p_pendaftaran:calon.id}),
   path==='/calon'?db.from('penerbitan_nim_pmb').select('nim').eq('pendaftaran_id',calon.id).eq('status_nim','berlaku').not('diaktivasi_pada','is',null).maybeSingle():null,
   calon.status==='diterima'&&!calon.mundur_pada
    ?db.rpc('berkas_tahap3_pmb',{p_id:calon.id}).select('jenis,nama,status,catatan,revisi').eq('status','perbaiki'):null,
   perluPanduan?db.rpc('panduan_kip_calon_pmb',{p_id:calon.id}):null
  ]);
  if(!hidup)return;
  if(prodi?.error||tagihan.error||surat?.error||nim.error)throw prodi?.error??tagihan.error??surat?.error??nim.error;
  const info=kip?.data as PanduanKip|null;
  const berkasKip=info?.dicalonkan?await bacaBerkasTahap3(db,calon.id,true).catch(()=>undefined):undefined;
  if(!hidup)return;
  setPanduan(info??null);setGalatKip(!!kip?.error);
  const semua=(tagihan.data??[]) as Tagihan[],daftar=semua.filter(t=>t.jenis==='pendaftaran'&&t.nominal>0);
  const biayaDaftar=daftar.reduce((jumlah,t)=>jumlah+t.nominal,0)||Number(calon.rincian_biaya?.biaya_daftar??0);
  const lunas=biayaDaftar===0||daftar.length>0&&daftar.every(t=>t.status==='lunas');
  const perluBayar=semua.filter(t=>sisaTagihan(t)>0&&t.pembayar==='calon'&&t.status!=='menunggu'&&
   (t.jenis==='pendaftaran'||t.jenis==='ipi'||calon.status==='diterima'&&lunas&&['kuliah_pertama','berkala'].includes(t.jenis))).length;
  // Di luar Beranda, progres KIP tidak meminta surat. Pertahankan tanda baca lama
  // (kolom ke-6) agar berpindah halaman tidak dianggap perubahan status.
  const suratDibaca=!surat&&bacaanTerakhir('pmb-status-dilihat-'+calon.id).split(':')[5]==='true';
  setRingkasan(lama=>{
   const sebelumnya=lama?.pendaftaran?.id===calon.id?lama:null;
   return {berkasKip,perluBayar,pendaftaran:calon,
   prodi:prodi?.data?`${prodi.data.jenjang} ${prodi.data.nama}`:sebelumnya?.prodi??calon.kode_prodi,biayaDaftar,
   perbaikan:Array.isArray(berkasTahap3?.data)?berkasTahap3.data.filter(b=>b.status==='perbaiki'):[],galatBerkas:!!berkasTahap3?.error,
   biayaDaftarLunas:lunas,
   tagihanLunas:calon.status==='diterima'&&registrasiTerverifikasi(calon,semua),
   suratTersedia:calon.status==='diterima'&&(surat?!!surat.data?.id_drive:sebelumnya?.suratTersedia??suratDibaca),
   nimTerbit:!!nim.data?.[0]?.ada_pdf,nimSudahDiterbitkan:!!nim.data?.[0]?.terbit,nimAktif:!!nim.data?.[0]?.aktif,
   nomorNim:nim.data?.[0]?.aktif?(identitasNim?identitasNim.data?.nim:sebelumnya?.nomorNim)??null:null};
  });
 })().catch(e=>{if(hidup)setGalat(e instanceof Error?e.message:'Ringkasan belum dapat dibaca.')}).finally(()=>{if(hidup)setMuat(false)});return()=>{hidup=false}},[penggunaId,db,refresh,path]);
 const p=ringkasan?.pendaftaran;
 const kipMenunggu=p?.hasil_pembiayaan==='menunggu'&&p.rincian_biaya?.kelompok==='kip';
 const penerimaKip=p?.hasil_pembiayaan==='lolos'&&p.rincian_biaya?.kelompok==='kip'&&p.rincian_biaya.tagihan_pertama===0&&!p.mundur_pada&&p.status!=='ditolak';
 const verifikasiKip=kipMenunggu&&p?.rincian_biaya?.verifikasi_tarif_kip==='menunggu';
 const tarifPengganti=labelTarifPenggantiKip(p?.rincian_biaya?.verifikasi_tarif_kip,p?.rincian_biaya?.biaya_berkala);
 const perluJadwal=kipMenunggu&&!verifikasiKip&&!p?.mundur_pada&&p?.status!=='ditolak';
 const jadwal=useStatusSeleksiKip(db,perluJadwal);
 const {seleksi,galat:galatJadwal}=jadwal;
 const seleksiAktif=seleksi?.id===p?.id?seleksi:null;
 const mundurKip=!!seleksiAktif?.mundur;
 const panduanAktif=kipMenunggu&&!verifikasiKip&&!mundurKip&&!p?.mundur_pada&&p?.status!=='ditolak'&&panduan?.id===p?.id?panduan:null;
 const agenda=agendaKip(seleksiAktif);
 const koreksi=panduanAktif?.dicalonkan?panduanAktif.syarat.filter(b=>b.status==='perbaiki'):[];
 const perbaikan=koreksi.length?koreksi:ringkasan?.perbaikan??[];
 const urlPerbaikan=koreksi.length?'/calon/pendaftaran#':'/calon/registrasi#tahap3-';
 const revisiPerbaikan=perbaikan.map(b=>b.revisi??b.jenis).join('|');
 const kunciPemberitahuan=p ? 'pmb-status-dilihat-'+p.id : null;
 const statusPemberitahuan=p&&ringkasan&&!jadwal.memuat ? [
  p.status,p.kode_prodi,p.hasil_pembiayaan,verifikasiKip,ringkasan.biayaDaftarLunas,ringkasan.suratTersedia,
  ringkasan.tagihanLunas,ringkasan.nimTerbit,ringkasan.nimAktif,!!p.mundur_pada,
  ...(mundurKip?['mundur_kip']:[]),...(tarifPengganti?[tarifPengganti,p.rincian_biaya?.persetujuan_subsidi_kip??'']:[]),
  ...(panduanAktif?[panduanAktif.dicalonkan,!!panduanAktif.tautan]:[]),
  ...agenda.map(a=>a.nama+a.waktu)
 ].join(':') : null;

 const [telahDibaca,setTelahDibaca]=useState('');
 useEffect(()=>{
  if(!kunciPemberitahuan)return;
  const muatBacaan=()=>setTelahDibaca(bacaanTerakhir(kunciPemberitahuan));
  muatBacaan();
  window.addEventListener('storage',muatBacaan);
  return ()=>window.removeEventListener('storage',muatBacaan);
 },[kunciPemberitahuan]);
 const [statusLama,...dibaca]=telahDibaca.split('|');
 const jumlahBaru=statusPemberitahuan?Number(statusLama!==statusPemberitahuan)+
  perbaikan.filter(b=>!dibaca.includes(b.revisi??b.jenis)).length:0;
 function bacaPemberitahuan(){
  if(!kunciPemberitahuan||!statusPemberitahuan)return;
  const nilai=statusPemberitahuan+'|'+revisiPerbaikan;
  setTelahDibaca(nilai);
  try{localStorage.setItem(kunciPemberitahuan,nilai)}catch{/* Gunakan status sesi ini saja. */}
 }

 const berhenti=!!p?.mundur_pada||p?.status==='ditolak'||mundurKip;
 const siapAktivasi=ringkasan?.tagihanLunas&&ringkasan.nimTerbit&&!ringkasan.nimAktif;
 const koreksiRegistrasi=koreksi.length?0:perbaikan.length;
 const jumlah:Record<string,number>={
  '/calon':jumlahBaru,
  '/calon/pendaftaran':koreksi.length,
  '/calon/registrasi':berhenti?0:koreksiRegistrasi||Number(!!siapAktivasi),
  '/calon/tagihan':berhenti?0:ringkasan?.perluBayar??0,
 };
 const sebelumnya=useRef<{id:string;status:string;revisi:string;pesan:string}|null>(null);
 const pesan=berhenti?'Status pendaftaran diperbarui. Buka Beranda untuk rinciannya.':
  ringkasan?.nimAktif?'NIM Anda sudah aktif.':siapAktivasi?'NIM telah terbit. Lengkapi registrasi untuk mengaktifkannya.':
  ringkasan?.tagihanLunas?'Pembayaran registrasi sudah lunas.':
  p?.status==='diterima'?'Anda diterima di PMB. Periksa Beranda untuk langkah berikutnya.':
  penerimaKip?'Anda telah ditetapkan sebagai penerima KIP Kuliah.':
  panduanAktif?.dicalonkan?'Anda dicalonkan untuk KIP. Periksa syarat di Pendaftaran.':
  agenda.length?'Jadwal seleksi KIP diperbarui. Lihat di Pendaftaran.':
  'Status pendaftaran diperbarui. Lihat pemberitahuan di Beranda.';
 useEffect(()=>{
  // Pembacaan pertama dan pemuatan ulang tanpa perubahan tidak memunculkan toast.
  if(!p||!statusPemberitahuan||galat||galatKip||galatJadwal||ringkasan?.galatBerkas)return;
  const lalu=sebelumnya.current;
  sebelumnya.current={id:p.id,status:statusPemberitahuan,revisi:revisiPerbaikan,pesan};
  if(!lalu||lalu.id!==p.id)return;
  if(revisiPerbaikan.split('|').some(r=>r&&!lalu.revisi.split('|').includes(r))){
   toast('info','Ada berkas yang perlu diperbaiki. Lihat catatan Admisi di Beranda.');
  }else if(lalu.status!==statusPemberitahuan){
   toast('info',lalu.pesan===pesan?'Ada pembaruan pendaftaran. Lihat pemberitahuan di Beranda.':pesan);
  }
 },[p,statusPemberitahuan,revisiPerbaikan,pesan,galat,galatKip,galatJadwal,ringkasan?.galatBerkas,toast]);

 const complete=!berhenti&&!!ringkasan?.nimAktif;
 const step=berhenti?3:complete||ringkasan?.tagihanLunas?6:p?.status==='diterima'&&(ringkasan?.suratTersedia||ringkasan?.nimSudahDiterbitkan)?5:p?.status==='diterima'?4:ringkasan?.biayaDaftarLunas?3:2;
 const progress=!ringkasan?null:!p?{step:1,complete:false,status:'Belum mendaftar'}:
  menggunakanProgresKip(p)?progresKip(p,ringkasan.biayaDaftarLunas,
   {aktif:ringkasan.nimAktif,terbit:ringkasan.nimSudahDiterbitkan,ada_pdf:ringkasan.nimTerbit},
   seleksiAktif,ringkasan.berkasKip??[]):
  {step,complete,status:berhenti?p.mundur_pada?'Mengundurkan diri':'Tidak diterima':complete?'Selesai':'Tahap '+step+' dari 6'};
 return {progress,jumlah,ringkasan,muat,galat,galatKip,p,kipMenunggu,penerimaKip,verifikasiKip,tarifPengganti,
  jadwal:perluJadwal?jadwal:null,
  seleksiAktif,galatJadwal,mundurKip,panduanAktif,agenda,koreksi,perbaikan,urlPerbaikan,
  statusBaru:jumlahBaru>0,bacaPemberitahuan};
}

const Konteks=createContext<ReturnType<typeof useRingkasan>|null>(null);
export function PemberitahuanCalon({penggunaId,children}:{penggunaId:string;children:ReactNode}){
 const info=useRingkasan(penggunaId);
 return <Konteks.Provider value={info}>
  <SeleksiBersama.Provider value={info.jadwal}>{children}</SeleksiBersama.Provider>
 </Konteks.Provider>;
}
export function useInfoCalon(){
 const info=useContext(Konteks);
 if(!info)throw Error('Ringkasan hanya tersedia di portal calon.');
 return info;
}

export function BadgeCalon({url}:{url:string}){
 const {jumlah,koreksi,perbaikan}=useInfoCalon();
 const n=jumlah[url];
 if(!n)return null;
 const merah=url==='/calon/pendaftaran'?!!koreksi.length:url==='/calon/registrasi'&&!!perbaikan.length;
 const arti=merah?'berkas perlu diperbaiki':url==='/calon'?'pemberitahuan baru':url==='/calon/tagihan'?'tagihan belum lunas':'aktivasi NIM menunggu';
 return <span className={styles.angka+(merah?' '+styles.perbaikan:'')} aria-label={n+' '+arti} title={n+' '+arti}>{n>99?'99+':n}</span>;
}

