import Link from 'next/link';
import {MessageCircle,ArrowUpRight} from 'lucide-react';
import {statusBerkasTahap3} from '@/lib/berkas-calon';
import {aturanBuktiKip,aturanPdfKip,grupBelumAda,labelSyaratKip,petunjukKip,tautanGrupKip,type PanduanKip} from '@/lib/panduan-kip';
import styles from './PanduanKip.module.css';

export function TombolGrupKip({tautan}:{tautan:string|null}){
 const grup=tautanGrupKip(tautan);
 return grup?<a className={styles.gabung} href={grup} target="_blank" rel="noopener noreferrer">
  <MessageCircle size={17} aria-hidden/>Gabung grup WhatsApp<ArrowUpRight size={15} aria-hidden/>
 </a>:null;
}

export function PanduanKipCalon({panduan,diForm=false}:{panduan:PanduanKip;diForm?:boolean}){
 const {syarat,dicalonkan}=panduan;
 const grup=tautanGrupKip(panduan.tautan);
 const perbaikan=syarat.filter(b=>b.status==='perbaiki');
 const lainnya=syarat.filter(b=>b.status!=='perbaiki');
 const ringkasanTerpisah=dicalonkan&&!diForm;
 const pengantar=<>
  <div className={styles.judul}>
   <h2>{dicalonkan?(diForm?'Berkas pencalonan KIP':'Status berkas pencalonan KIP'):'Siapkan berkas KIP'} {syarat.length>0&&<span>({syarat.length})</span>}</h2>
   {ringkasanTerpisah&&<Link href="/calon/pendaftaran#berkas-kip">Buka formulir unggah →</Link>}
  </div>
  {!syarat.length?<p>Daftar berkas akan tersedia setelah diterbitkan oleh Admisi.</p>:
   <p>{dicalonkan?!diForm&&<><strong>Ringkasan pemeriksaan.</strong> Unggah atau ganti berkas melalui tombol “Buka formulir unggah”. </>:<><strong>Unggah setelah dicalonkan.</strong> </>}{aturanPdfKip} {syarat.some(b=>b.prioritas_kip!=null)&&aturanBuktiKip}</p>}
 </>;
 const daftar=syarat.length>0&&<ul className={styles.daftar}>
  {[...perbaikan,...lainnya].map(b=><li key={b.jenis} data-status={b.status}>
   <div className={styles.baris}>
    <strong>{b.nama}</strong><small>{labelSyaratKip(b)}</small>
   </div>
   <p>{petunjukKip(b)}</p>
   {dicalonkan&&<div className={styles.baris}>
    <strong>{statusBerkasTahap3[b.status]}</strong>
    {b.status==='perbaiki'&&<Link href={'/calon/pendaftaran#'+b.jenis} aria-label={'Unggah ulang '+b.nama}>Unggah ulang</Link>}
   </div>}
   {b.status==='perbaiki'&&b.catatan&&<p className={styles.catatan}>Catatan Admisi · {b.catatan}</p>}
  </li>)}
 </ul>;
 return <section className={`${styles.panel}${diForm||ringkasanTerpisah?'':' v2-panel'}`} aria-label="Panduan pendaftar KIP">
  {(diForm||!grup)&&<div className={styles.grup}>
   <div><h2>Grup WhatsApp KIP</h2><p>{grup?'Gabung untuk mengikuti informasi seleksi dari Admisi.':grupBelumAda}</p></div>
   <TombolGrupKip tautan={grup}/>
  </div>}
  {(!diForm||!dicalonkan)&&(ringkasanTerpisah?<>
   <div className={`v2-panel ${styles.ringkasan}`}>{pengantar}</div>
   {daftar&&<div className={`v2-panel ${styles.daftarKartu}`}>{daftar}</div>}
  </>:<>{pengantar}{daftar}</>)}
 </section>;
}
