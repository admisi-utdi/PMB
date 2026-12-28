'use client';

import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {labelTesBelumDibuka} from '@/lib/pilihan-pendaftaran';

type Status='siswa'|'lulusan'|'kuliah'|'bekerja';
const statuses=[['siswa','Siswa kelas 12'],['lulusan','Sudah lulus SMA/SMK'],['kuliah','Pernah kuliah / lulusan D3–S1'],['bekerja','Sudah bekerja']] as const;

export function LandingFinder(){
 const [status,setStatus]=useState<Status|''>('');
 const [rapor,setRapor]=useState('');
 const [bukti,setBukti]=useState('');
 const [hasil,setHasil]=useState<{utama:string;alternatif:string;kode:string;alasan:string}|null>(null);
 const [pesan,setPesan]=useState('');
 const form=useRef<HTMLFormElement>(null);
 const [touched,setTouched]=useState<Record<string,boolean>>({});
 const errors={status:touched.status&&!status,rapor:touched.rapor&&!rapor,bukti:touched.bukti&&!bukti};
 useEffect(()=>{
  const params=new URLSearchParams(window.location.search);
  const s=params.get('status'),r=params.get('rapor'),b=params.get('bukti');
  if(statuses.some(([value])=>value===s)&&['ya','tidak','belum'].includes(r??'')&&['ya','tidak'].includes(b??'')){
   setStatus(s as Status);setRapor(r!);setBukti(b!);hitung(s as Status,r!,b!);
  }
 },[]);
 function hitung(statusJawaban:Status|''=status,raporJawaban=rapor,buktiJawaban=bukti){
  const status=statusJawaban,rapor=raporJawaban,bukti=buktiJawaban;
  if(!status||!rapor||!bukti){setTouched({status:true,rapor:true,bukti:true});setPesan('Lengkapi jawaban yang ditandai.');const missing=!status?'status':!rapor?'rapor':'bukti';requestAnimationFrame(()=>form.current?.querySelector<HTMLSelectElement>(`#finder-${missing}`)?.focus());return}
  const next=status==='kuliah'
   ?{utama:'Pertimbangkan RPL',alternatif:'Non-RPL',kode:'rpl',alasan:'Riwayat pendidikan dapat menjadi bahan asesmen. Pengakuan SKS ditentukan melalui pemeriksaan kampus.'}
   :status==='bekerja'
   ?{utama:'Pertimbangkan kelas Karyawan (kuliah malam)',alternatif:'RPL, jika pengalaman memenuhi ketentuan',kode:'karyawan',alasan:'Periksa kelas malam pada prodi yang tersedia dan siapkan surat keterangan kerja. Pengalaman kerja juga dapat menjadi bahan asesmen RPL.'}
   :rapor==='ya'||bukti==='ya'
   ?{utama:rapor==='ya'&&bukti==='ya'?'Periksa seleksi Rapor, Prestasi, atau UTBK':rapor==='ya'?'Periksa seleksi Rapor':'Periksa seleksi Prestasi atau UTBK',alternatif:'Dasar seleksi Non-RPL lain yang dibuka prodi',kode:rapor==='ya'?'rapor':'prestasi',alasan:'Nilai atau bukti yang kamu miliki dapat digunakan untuk memeriksa pilihan seleksi. Ambang nilai serta syarat resmi mengikuti periode yang dibuka.'}
   :{utama:'Periksa pilihan Non-RPL yang dibuka',alternatif:'Hubungi Admisi untuk memeriksa pilihan yang sesuai',kode:'reguler',alasan:'Mulai dari pilihan Non-RPL, lalu periksa dasar seleksi dan syarat prodi yang tersedia.'};
  setHasil(next);setPesan('');
  const url=new URL(window.location.href);url.searchParams.set('jalur',next.kode);url.searchParams.set('status',status);url.searchParams.set('rapor',rapor);url.searchParams.set('bukti',bukti);url.hash='cek-jalur';window.history.replaceState(null,'',url);
 }
 return <section id="cek-jalur" className="landing-finder" aria-labelledby="finder-title">
  <div className="landing-finder-inner"><div className="landing-finder-heading"><h2 id="finder-title">Mulai dari <span>kondisimu.</span></h2><p>Jawab tiga pertanyaan untuk mengenali pilihan awal. Saran ini bukan keputusan penerimaan atau jaminan beasiswa.</p></div>
   <div className="landing-finder-content"><div className="landing-finder-interactive"><form ref={form} noValidate onSubmit={event=>{event.preventDefault();hitung()}} className="landing-finder-form">
    <div><label htmlFor="finder-status">1. Kondisimu sekarang</label><select id="finder-status" required aria-invalid={!!errors.status} aria-describedby={errors.status?'finder-status-error':undefined} onBlur={()=>setTouched(v=>({...v,status:true}))} value={status} onChange={e=>{setStatus(e.target.value as Status);setHasil(null);setPesan('')}}><option value="">Pilih kondisi</option>{statuses.map(([value,label])=><option key={value} value={value}>{label}</option>)}</select>{errors.status&&<small className="landing-field-error" id="finder-status-error">Pilih kondisimu sekarang.</small>}</div>
    <div><label htmlFor="finder-rapor">2. Rata-rata rapor semester 5 di atas 85?</label><select id="finder-rapor" required aria-invalid={!!errors.rapor} aria-describedby={`finder-rapor-hint${errors.rapor?' finder-rapor-error':''}`} onBlur={()=>setTouched(v=>({...v,rapor:true}))} value={rapor} onChange={e=>{setRapor(e.target.value);setHasil(null);setPesan('')}}><option value="">Pilih jawaban</option><option value="ya">Ya</option><option value="tidak">Tidak</option><option value="belum">Belum tahu / tidak relevan</option></select><small id="finder-rapor-hint">Pertanyaan untuk panduan awal; bukan ambang kelulusan resmi.</small>{errors.rapor&&<small className="landing-field-error" id="finder-rapor-error">Pilih jawaban tentang nilai rapor.</small>}</div>
    <div><label htmlFor="finder-bukti">3. Punya sertifikat UTBK atau bukti prestasi lomba?</label><select id="finder-bukti" required aria-invalid={!!errors.bukti} aria-describedby={errors.bukti?'finder-bukti-error':undefined} onBlur={()=>setTouched(v=>({...v,bukti:true}))} value={bukti} onChange={e=>{setBukti(e.target.value);setHasil(null);setPesan('')}}><option value="">Pilih jawaban</option><option value="ya">Ya</option><option value="tidak">Tidak</option></select>{errors.bukti&&<small className="landing-field-error" id="finder-bukti-error">Pilih apakah kamu memiliki bukti tersebut.</small>}</div>
    {pesan&&<p role="status">{pesan}</p>}<button className="lp-button lp-button-primary lp-button-lg" type="submit">Lihat saran pilihan</button>
   </form>
   {hasil&&<div className="landing-finder-result" role="status"><span>Saran awal untukmu</span><h3>{hasil.utama}</h3><p>{hasil.alasan}</p><p><strong>Alternatif:</strong> {hasil.alternatif}</p>{(status==='siswa'||status==='lulusan')&&<p>{labelTesBelumDibuka}</p>}<p>Biaya pendaftaran mengikuti prodi dan paket aktif. Periksa nominalnya sebelum mendaftar.</p><div><Link prefetch={false} href="#simulasi">Periksa pilihan & biaya</Link><button type="button" onClick={async()=>{try{await navigator.clipboard.writeText(window.location.href);setPesan('Tautan hasil disalin.')}catch{setPesan('Salin alamat halaman dari browser untuk membagikan hasil.')}}}>Salin tautan hasil</button></div></div>}</div><div className="landing-finder-visual"><img src="/images/finder-student.webp" srcSet="/images/finder-student-360.webp 360w, /images/finder-student.webp 700w" sizes="(max-width: 760px) 230px, 390px" alt="Mahasiswa dengan ponsel dan berkas" width={700} height={933} loading="lazy"/></div></div>
  </div>
 </section>;
}
