'use client';

import {pindahTabDenganKeyboard} from '@/lib/tab-keyboard';
import {useSlidingPill} from './useSlidingPill';

export const bagianPengaturan = [
 {id:'matriks',label:'Matriks pilihan',bantuan:'Atur prodi untuk satu periode, lalu buka kombinasi jalur, kelas, pembiayaan, dan cara bayar per gelombang.'},
 {id:'biaya',label:'Tarif Prodi',bantuan:'Isi tarif dasar S1 reguler dan S2, termasuk biaya daftar dan komponen kuliah sesuai jenjang.'},
 {id:'angsuran',label:'Angsuran IPI S1',bantuan:'Bagi IPI S1 ke beberapa semester dan pilih komponen yang ditagih pertama kali setelah calon diterima.'},
 {id:'paket',label:'Paket Jalur',bantuan:'Lengkapi biaya kombinasi yang dicentang di Matriks; prodi, jalur, kelas, pembiayaan, dan skema bayar mengikuti Matriks.'},
 {id:'potongan',label:'Potongan',bantuan:'Atur potongan IPI S1 serta potongan alumni, lulusan terbaik, dan pembayaran sekaligus untuk S2, termasuk yang boleh digabung.'},
 {id:'beasiswa',label:'Informasi KIP',bantuan:'Tulis panduan KIP untuk calon. Jika naskah KIP di Kelola Konten Web diterbitkan, naskah itu yang tampil.'},
 {id:'informasi',label:'Periode & Gelombang',bantuan:'Atur tahun akademik, semester masuk, tanggal buka dan tutup, serta potongan IPI tiap gelombang.'},
 {id:'syarat',label:'Persyaratan Berkas',bantuan:'Tentukan dokumen yang harus diunggah calon sesuai pilihan pendaftarannya.'},
 {id:'pratinjau',label:'Pratinjau Biaya',bantuan:'Pilih prodi untuk memeriksa simulasi biaya dari pengaturan yang sudah disimpan sebelum diterbitkan.'},
] as const;

export function TabPengaturanPmb({aktif,pilih,terkunci=false}:{aktif:string;pilih:(id:string)=>void;terkunci?:boolean}){
 const pill=useSlidingPill<HTMLDivElement>(aktif);
 return <>
 <div ref={pill.ref} className="v2-tabs v2-config-tabs sliding-pill-track" role="tablist" aria-label="Bagian pengaturan PMB" onKeyDown={pindahTabDenganKeyboard}>
  <span className="sliding-pill-indicator" style={pill.style} aria-hidden="true"/>
  {bagianPengaturan.map(item=><button key={item.id} id={`tab-pmb-${item.id}`} type="button" disabled={terkunci&&aktif!==item.id} role="tab" aria-selected={aktif===item.id} title={item.bantuan} aria-describedby={`bantuan-pmb-${item.id}`} aria-controls="panel-pengaturan-pmb" tabIndex={aktif===item.id?0:-1} className={aktif===item.id?'aktif':''} onClick={()=>pilih(item.id)}>{item.label}</button>)}
 </div>
 {bagianPengaturan.map(item=><p key={item.id} id={`bantuan-pmb-${item.id}`} hidden={aktif!==item.id} className="v2-note">{item.bantuan}</p>)}
 </>;
}
