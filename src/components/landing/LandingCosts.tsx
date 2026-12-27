'use client';

import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {createPublicDataClient} from '@/lib/public-data';
import type {Harga,Tarif} from '../PmbV2';
import type {Paket} from '../PengaturanPaket';
import type {Quote} from '../PackageDetails';
import {gelombangUtama,type Gelombang,type TarifGelombang} from '@/lib/landing-wave';
import {labelKomponenPaket,labelRplPublik} from '@/lib/paket-label';
import {PaymentSafetyNotice} from './PaymentSafetyNotice';

const rupiah=(value:number|null|undefined)=>value==null?'Belum ditetapkan':`Rp ${new Intl.NumberFormat('id-ID').format(value)}`;
const labelPotongan=(value:string)=>value.replace(/(\d+(?:\.\d+)?)%/g,(_,number:string)=>`${new Intl.NumberFormat('id-ID',{maximumFractionDigits:2}).format(Number(number))}%`);
const selections:Record<string,string>={rapor:'Rapor',prestasi:'Prestasi',utbk:'UTBK',tka:'TKA',tes:'Tes/Seleksi'};
const methods:Record<string,string>={tatap_muka:'Tatap muka',smart_learning:'Smart Learning',hybrid:'Hybrid'};
const categories:Record<string,string>={reguler:'Reguler Non-RPL',rpl:'RPL',karyawan:'Kelas Karyawan',kerjasama:'Kerja sama',kip:'KIP Kuliah'};
type Props={konfigurasi:{id:string;nama:string}|null;prodi:{kode:string;nama:string;jenjang:string}[];tarif:Tarif[];waves?:Gelombang[];overrides?:TarifGelombang[];maxDiscount?:number;loading:boolean};

export function LandingCosts({konfigurasi,prodi,tarif,waves=[],overrides=[],maxDiscount=0,loading}:Props){
 const db=useMemo(()=>createPublicDataClient(),[]);
 const [kode,setKode]=useState(''),[seleksi,setSeleksi]=useState(''),[cara,setCara]=useState(''),[alumni,setAlumni]=useState(false);
 const [preferred,setPreferred]=useState('reguler'),[preferredSelection,setPreferredSelection]=useState('');
 const [kategori,setKategori]=useState('reguler'),[packages,setPackages]=useState<Paket[]>([]),[wave,setWave]=useState<string|null>(null),[selected,setSelected]=useState('');
 const [quote,setQuote]=useState<Quote|null>(null),[outcomes,setOutcomes]=useState<Quote[]>([]),[packageBusy,setPackageBusy]=useState(false),[packageError,setPackageError]=useState('');
 const [harga,setHarga]=useState<Harga|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 const tersedia=tarif.filter(t=>t.dibuka);
 const aktif=tersedia.find(t=>t.kode_prodi===kode);
 const availablePackages=packages.filter(p=>(p.gelombang_id===null||p.gelombang_id===wave)&&['langsung','menunggu'].includes(p.hasil));
 const availableProdi=prodi.filter(p=>tersedia.some(t=>t.kode_prodi===p.kode)||availablePackages.some(x=>x.kode_prodi===p.kode));
 const choices=['reguler','rpl','karyawan','kerjasama','kip'];
 const categoryAvailable=(choice:string)=>choice==='reguler'?!!aktif:availablePackages.some(p=>p.kode_prodi===kode&&p.kelompok===choice);
 const packageChoices=availablePackages.filter(p=>p.kode_prodi===kode&&p.kelompok===kategori);
 const labelPaket=(p:Paket)=>p.jalur==='rpl'?labelRplPublik(p.kategori_rpl,p.kelas,prodi.find(item=>item.kode===p.kode_prodi)?.jenjang):p.nama;
 useEffect(()=>{let alive=true;setPackages([]);setWave(null);if(!konfigurasi)return;
  void Promise.all([db.from('paket_biaya_pmb').select('*').eq('konfigurasi_id',konfigurasi.id).eq('aktif',true).order('nama'),db.rpc('gelombang_aktif_pmb',{p_konfigurasi:konfigurasi.id})]).then(([p,g])=>{if(!alive)return;if(p.error||g.error)throw Error('Paket biaya belum dapat dimuat.');setPackages(p.data??[]);setWave(g.data??null)}).catch(()=>{if(alive)setPackageError('Paket biaya belum dapat dimuat. Silakan coba lagi.')});
  return()=>{alive=false};
 },[db,konfigurasi?.id,retry]);
 useEffect(()=>{setKode('');setSeleksi('');setCara('');setAlumni(false);setHarga(null);setQuote(null);setKategori('reguler');setPreferred('reguler');setPreferredSelection('');setSelected('')},[konfigurasi?.id]);
 useEffect(()=>{const onPathway=(event:Event)=>{const detail=(event as CustomEvent<{pilihan:string;seleksi:string}>).detail;if(!detail)return;setKode('');setSeleksi('');setCara('');setAlumni(false);setHarga(null);setQuote(null);setOutcomes([]);setSelected('');setPackageError('');setError('');setPreferred(detail.pilihan);setPreferredSelection(detail.seleksi);setKategori(detail.pilihan)};window.addEventListener('pmb:pilih-jalur',onPathway);return()=>window.removeEventListener('pmb:pilih-jalur',onPathway)},[]);
 useEffect(()=>{
  let alive=true;setHarga(null);setError('');setBusy(false);
  if(!konfigurasi||kategori!=='reguler'||!aktif||!seleksi||!cara)return;
  setBusy(true);
  void Promise.resolve(db.rpc('simulasi_potongan_spa',{p_konfigurasi:konfigurasi.id,p_prodi:kode,p_seleksi:seleksi,p_alumni:alumni})).then(({data,error})=>{
   if(!alive)return;if(error||!data?.harga){setError('Perhitungan belum tersedia. Silakan coba lagi.');return}
   setHarga({...data.harga,status_potongan:data.menunggu_verifikasi?'menunggu_verifikasi':undefined});
  }).catch(()=>{if(alive)setError('Koneksi terputus. Silakan coba lagi.')}).finally(()=>{if(alive)setBusy(false)});
  return()=>{alive=false};
 },[db,konfigurasi?.id,kode,seleksi,cara,alumni,aktif,kategori,retry]);
 useEffect(()=>{let alive=true;setQuote(null);setOutcomes([]);setPackageError('');setPackageBusy(false);if(!selected||kategori==='reguler')return;
  setPackageBusy(true);const p=packages.find(p=>p.id===selected);
  const requests=[selected,...(p?.hasil==='menunggu'?packages.filter(x=>x.program===p.program&&x.kode_prodi===p.kode_prodi&&(x.gelombang_id===null||x.gelombang_id===wave)&&['lolos','tidak_lolos'].includes(x.hasil)).map(x=>x.id):[])];
  void Promise.all(requests.map(id=>db.rpc('hitung_paket_biaya_pmb',{p_paket:id,p_sks:null}))).then(results=>{if(!alive)return;if(results.some(r=>r.error||!r.data))throw Error('Biaya paket belum tersedia.');setQuote(results[0].data);setOutcomes(results.slice(1).map(r=>r.data))}).catch(()=>{if(alive)setPackageError('Biaya paket belum dapat dihitung. Silakan coba lagi.')}).finally(()=>{if(alive)setPackageBusy(false)});
  return()=>{alive=false};
 },[db,selected,packages,wave,kategori,retry]);
 function pilih(value:string){const t=tersedia.find(t=>t.kode_prodi===value);const possible=availablePackages.some(p=>p.kode_prodi===value&&p.kelompok===preferred);setHarga(null);setQuote(null);setSelected('');setKode(value);setKategori(preferred!=='reguler'&&possible?preferred:t?'reguler':availablePackages.find(p=>p.kode_prodi===value)?.kelompok??'reguler');setSeleksi(t?.seleksi.includes(preferredSelection)?preferredSelection:t?.seleksi[0]??'');setCara(t?.cara_kuliah[0]??'');setAlumni(false)}
 function reset(){setKode('');setSeleksi('');setCara('');setAlumni(false);setKategori('reguler');setPreferred('reguler');setPreferredSelection('');setSelected('');setHarga(null);setQuote(null);setOutcomes([]);setError('');setPackageError('')}
 const row=(name:string,amount:number|null|undefined,key=name)=><div className="landing-cost-line" key={key}><span>{name}</span><strong>{rupiah(amount)}</strong></div>;
 const currentWave=gelombangUtama(waves);
 const ipiDasar=(t:Tarif)=>currentWave?overrides.find(o=>o.gelombang_id===currentWave.id&&o.kode_prodi===t.kode_prodi)?.ipi??t.ipi:t.ipi;
 const anvullen=(kodeProdi:string)=>{const rates=packages.filter(p=>p.kode_prodi===kodeProdi&&p.kelompok==='rpl'&&p.anvullen_per_sks>0&&(p.gelombang_id===null||p.gelombang_id===currentWave?.id));return {internal:rates.find(p=>p.kategori_rpl==='internal')?.anvullen_per_sks,eksternal:rates.find(p=>p.kategori_rpl==='eksternal')?.anvullen_per_sks}};
 const sppBulanan=(t:Tarif)=>{if(t.kode_prodi==='MTI')return t.spp_bulanan;const rate=packages.find(p=>p.kode_prodi===t.kode_prodi&&p.kelompok==='karyawan'&&p.satuan_berkala==='bulan'&&p.hasil==='langsung');return rate?.biaya_berkala??null};
 return <section id="simulasi" className="landing-costs" aria-labelledby="costs-title"><div className="landing-costs-inner">
  <div className="landing-costs-heading"><h2 id="costs-title">Biaya kuliah <span>jelas sejak awal.</span></h2><p>Bandingkan biaya per prodi, lalu hitung sesuai pilihan pendaftaranmu. Biaya daftar dan tagihan saat diterima dibayar pada waktu berbeda.</p></div>
  <div className="landing-cost-glossary" aria-label="Penjelasan istilah biaya kuliah"><h3>Baru mengenal biaya kuliah?</h3><div className="landing-cost-glossary-grid"><article><h4>IPI</h4><p>Iuran Pengembangan Institusi, biaya masuk yang dibayar satu kali. Potongan atau angsurannya mengikuti ketentuan jalur dan periode.</p></article><article><h4>SPP</h4><p>Biaya perkuliahan yang dibayar berkala, misalnya per semester atau per bulan sesuai program yang dipilih.</p></article><article><h4>SKS</h4><p>Satuan Kredit Semester adalah ukuran beban belajar sebuah mata kuliah. Di SMA kamu mengikuti jadwal kelas; di kuliah setiap mata kuliah memiliki jumlah SKS.</p></article></div><p className="landing-cost-sks-example"><strong>Bagaimana SKS dihitung dan diambil?</strong> Jumlahkan SKS mata kuliah dalam satu semester. Contoh: 6 mata kuliah × 3 SKS = 18 SKS. Jika tarifnya Rp200.000 per SKS, biaya variabelnya 18 × Rp200.000 = Rp3.600.000, lalu ditambah SPP tetap dan komponen lain yang berlaku. Semester pertama mengikuti paket mata kuliah dari prodi; calon tidak perlu memilih SKS sendiri. Semester berikutnya, mata kuliah diambil melalui rencana studi sesuai kurikulum dan ketentuan prodi.</p></div>
  <PaymentSafetyNotice/>
  {loading?<div className="landing-cost-loading" role="status">Memuat periode dan tarif…</div>:!konfigurasi?<p className="landing-cost-notice">Tarif belum diumumkan. Simulasi akan tersedia setelah kampus menerbitkan periode dan biaya.</p>:<>
   <div className="landing-cost-overview"><h3>Komponen biaya per prodi</h3>
    <p>IPI ditampilkan sebelum potongan. SPP bulanan berlaku untuk S2 atau kelas Karyawan yang dibuka; Anvullen berlaku untuk RPL sesuai asesmen.</p>
    <div className="landing-cost-table"><table><caption>Tarif dasar dari konfigurasi PMB terbit. Nominal per gelombang dipakai jika admin menetapkannya.</caption><thead><tr><th>Program studi</th><th>Biaya daftar</th><th>IPI tanpa potongan</th><th>SPP tetap / semester</th><th>SPP variabel / SKS</th><th><span>Anvullen / SKS (RPL)</span><span className="landing-anvullen-pair landing-anvullen-labels"><span>Dari UTDI</span><span>Bukan dari UTDI</span></span></th><th>SPP / bulan (S2/Karyawan)</th></tr></thead><tbody>{tersedia.map(t=>{const p=prodi.find(p=>p.kode===t.kode_prodi);const rates=anvullen(t.kode_prodi);return <tr key={t.kode_prodi}><th scope="row">{p?.jenjang} {p?.nama??t.kode_prodi}</th><td data-label="Biaya daftar">{rupiah(t.biaya_daftar)}</td><td data-label="IPI tanpa potongan">{p?.jenjang==='S2'?'Tidak berlaku':rupiah(ipiDasar(t))}</td><td data-label="SPP tetap / semester">{p?.jenjang==='S2'?'—':rupiah(t.spp_tetap)}</td><td data-label="SPP variabel / SKS">{p?.jenjang==='S2'?'—':rupiah(t.tarif_sks)}</td><td data-label="Anvullen / SKS"><span className="landing-anvullen-pair"><span>{rates.internal==null?'—':rupiah(rates.internal)}</span><span>{rates.eksternal==null?'—':rupiah(rates.eksternal)}</span></span></td><td data-label="SPP / bulan">{sppBulanan(t)==null?'—':rupiah(sppBulanan(t))}</td></tr>})}</tbody></table></div>
    {maxDiscount>0&&<div className="landing-cost-discount"><strong>Tersedia potongan IPI hingga {maxDiscount}%</strong><span>Besarnya mengikuti gelombang, prodi, atau kelayakan calon. Satu potongan berlaku; nominal akhir dan angsuran dihitung pada simulasi setelah pilihan diverifikasi.</span></div>}
    {!tersedia.length&&<p>Belum ada prodi Reguler yang dibuka pada periode ini.</p>}
   </div>
   <p className="landing-a11y-only" role="status" aria-atomic="true">{busy?'Menghitung biaya.':harga?`Hasil perhitungan diperbarui. Tagihan registrasi ${rupiah(harga.tagihan_pertama)}. Total semester pertama ${rupiah(harga.semester_1)}.`:''}</p>
   <div className="landing-cost-workspace"><div className="landing-cost-form" id="paket-pmb"><div className="landing-cost-form-head"><h3>Hitung sesuai pilihanmu</h3><button type="button" onClick={reset}>Mulai ulang</button></div><p>Pilih program studi untuk melihat jalur dan paket biaya yang sedang dibuka.</p>
    <label>Program studi<select value={kode} onChange={e=>pilih(e.target.value)}><option value="">Pilih program studi</option>{availableProdi.map(p=><option key={p.kode} value={p.kode}>{p.jenjang} {p.nama}</option>)}</select></label>
    {kode&&aktif&&preferred!=='reguler'&&kategori==='reguler'&&!availablePackages.some(p=>p.kode_prodi===kode&&p.kelompok===preferred)&&<p className="landing-cost-unavailable" role="status">Paket {categories[preferred]} belum dibuka untuk prodi ini pada gelombang aktif. Simulasi Reguler Non-RPL ditampilkan sebagai pilihan lain.</p>}
    {kode&&<label>Jalur atau paket biaya<select value={kategori} onChange={e=>{setKategori(e.target.value);setPreferred(e.target.value);setSelected('');setQuote(null);setHarga(null);setSeleksi(aktif?.seleksi[0]??'');setAlumni(false)}}>{choices.filter(categoryAvailable).map(c=><option key={c} value={c}>{categories[c]}</option>)}</select><small>Hanya pilihan aktif untuk prodi dan gelombang ini yang ditampilkan.</small></label>}
    {kategori==='reguler'&&aktif&&<><label>Dasar seleksi<select value={seleksi} onChange={e=>{setHarga(null);setSeleksi(e.target.value)}}>{aktif.seleksi.map(s=><option key={s} value={s}>{selections[s]??s}</option>)}</select></label>
    <label>Cara belajar<select value={cara} onChange={e=>{setHarga(null);setCara(e.target.value)}}>{aktif.cara_kuliah.map(s=><option key={s} value={s}>{methods[s]??s}</option>)}</select></label>
    <div className="landing-cost-notice"><strong>Pola pembayaran yang berlaku</strong><p>{prodi.find(p=>p.kode===kode)?.jenjang==='S2'?`SPP bulanan · ${aktif.bulan_semester_1} bulan pada semester 1`:`SPP semesteran · IPI ${aktif.angsuran_ipi.length} kali sesuai jadwal`}</p><small>Pilihan lunas atau pola lain tersedia jika ditetapkan kampus dalam paket biaya.</small></div>
    <label className="landing-cost-check"><input type="checkbox" checked={alumni} onChange={e=>{setHarga(null);setAlumni(e.target.checked)}}/><span>Saya alumni, keluarga inti alumni, atau memiliki hubungan kekerabatan dengan alumni UTDI.</span></label><small>Hubungan dengan alumni perlu diverifikasi sebelum potongan ditetapkan.</small>{aktif.syarat&&<p>{aktif.syarat}</p>}</>}
    {kategori!=='reguler'&&kode&&<label>{kategori==='rpl'?'Asal pendidikan sebelumnya':`Pilih ${categories[kategori]}`}<select value={selected} onChange={e=>setSelected(e.target.value)}><option value="">{kategori==='rpl'?'Pilih asal pendidikan':'Pilih paket'}</option>{packageChoices.map(p=><option key={p.id} value={p.id}>{labelPaket(p)}</option>)}</select></label>}
   </div><div className="landing-cost-result" aria-busy={busy||packageBusy}>
    {kategori!=='reguler'?(packageBusy?<div className="landing-cost-loading" role="status">Menghitung biaya paket…</div>:packageError?<p role="alert">{packageError} <button onClick={()=>setRetry(v=>v+1)}>Coba lagi</button></p>:!quote?<p>{kode?kategori==='rpl'?'Pilih asal pendidikan untuk melihat biaya RPL.':'Pilih paket untuk melihat biaya sesuai prodi dan gelombang.':'Pilih prodi dan jenis paket untuk melihat rincian biaya.'}</p>:<><h3>{quote.jalur==='rpl'?`RPL · ${labelRplPublik(quote.kategori_rpl,quote.kelas,prodi.find(item=>item.kode===kode)?.jenjang)}`:quote.nama_paket}</h3>{quote.hasil==='menunggu'&&<p className="landing-cost-notice">Menunggu hasil seleksi. Biaya akhir mengikuti keputusan yang ditetapkan kampus.</p>}<div className="landing-cost-totals"><article><h3>Biaya pendaftaran</h3><strong>{rupiah(quote.biaya_daftar)}</strong></article><article><h3>IPI</h3><strong>{rupiah(quote.ipi_awal)}</strong><p>{quote.kelompok==='rpl'?'RPL mengikuti ketentuan paket dan asesmen.':'Paket ini tidak mencicil IPI.'}</p></article><article><h3>SPP</h3><strong>{rupiah(quote.biaya_berkala)}</strong><p>Per {quote.satuan_berkala}.</p></article></div><details open><summary>Rincian komponen paket</summary>{quote.rincian.map(r=>row(labelKomponenPaket(r.kode,r.nama,quote.satuan_berkala),r.nominal,r.kode))}{quote.tagihan_pertama!=null&&row('Tagihan kuliah pertama',quote.tagihan_pertama)}</details>{quote.menunggu_asesmen&&<p>Biaya Anvullen menunggu penetapan SKS melalui asesmen.</p>}{outcomes.length>0&&<div className="landing-cost-notice"><h3>Kemungkinan setelah hasil keluar</h3>{outcomes.map(o=><p key={o.paket_id}><strong>{o.hasil==='lolos'?'Jika lolos':'Jika tidak lolos'}:</strong> {o.kelompok==='kip'&&o.hasil==='lolos'?'Seluruh komponen biaya Rp 0.':`IPI ${rupiah(o.ipi_awal)}; SPP ${rupiah(o.biaya_berkala)} per ${o.satuan_berkala}.`}</p>)}</div>}<p className="landing-cost-disclaimer">Perhitungan mengikuti paket yang diterbitkan kampus. Nominal akhir pada tagihan calon dapat berubah setelah verifikasi.</p><Link prefetch={false} className="landing-cost-cta" href="/masuk">Lanjut ke akun pendaftaran</Link></>):busy?<div className="landing-cost-loading" role="status">Menghitung biaya pilihanmu…</div>:error?<p role="alert">{error} <button onClick={()=>setRetry(v=>v+1)}>Coba lagi</button></p>:!harga?<p>Pilih prodi untuk melihat rincian biaya. Nilai yang belum ditetapkan tidak dianggap Rp0.</p>:<>
     {harga.gelombang_nama&&<p>Gelombang: <strong>{harga.gelombang_nama}</strong></p>}
     {harga.ipi_awal!=null&&<div className="landing-cost-ipi-summary"><h3>Perhitungan IPI</h3>{row('IPI sebelum potongan',harga.ipi_awal)}{row(labelPotongan(harga.nama_potongan_khusus??harga.nama_potongan_umum??'Potongan IPI'),harga.potongan_ipi??0)}{row('IPI setelah potongan',harga.ipi_bersih)}<p>Hanya satu potongan IPI yang berlaku. Sistem menyarankan potongan terbesar yang memenuhi syarat; gelombang, seleksi, alumni, dan khusus tidak dijumlahkan. Nilai bersyarat menunggu verifikasi.</p></div>}
     {harga.status_potongan==='menunggu_verifikasi'&&<p className="landing-cost-notice">Estimasi ini memakai potongan bersyarat. Nominal final mengikuti hasil verifikasi.</p>}
     <div className="landing-cost-totals"><article><h3>Biaya pendaftaran</h3><strong>{rupiah(harga.biaya_daftar)}</strong><p>Jatuh tempo 7 hari setelah formulir dikirim.</p></article><article><h3>Tagihan registrasi</h3><strong>{rupiah(harga.tagihan_pertama)}</strong><p>IPI tahap 1 + SPP sesuai skema. Jatuh tempo 30 hari setelah diterima.</p></article><article><h3>Total semester pertama</h3><strong>{rupiah(harga.semester_1)}</strong><p>{prodi.find(p=>p.kode===kode)?.jenjang==='S2'?`Mencakup ${aktif?.bulan_semester_1??0} bulan SPP.`:`Mencakup ${harga.jadwal_ipi?.filter(a=>a.semester===1).length??0} kali angsuran IPI, SPP tetap, dan biaya SKS.`} Biaya daftar terpisah.</p></article></div>
     <details open><summary>Dari mana tagihan registrasi dihitung?</summary>{harga.rincian.filter(r=>r.pertama).map(r=>row(r.nama,r.nominal,r.kode))}{row('Total tagihan registrasi',harga.tagihan_pertama)}</details>
     <details><summary>Perhitungan semester pertama</summary>{harga.rincian.map(r=>row(r.nama,r.nominal,r.kode))}{row('Total semester pertama',harga.semester_1)}</details>
     {!!harga.jadwal_ipi?.length&&<details><summary>Jadwal angsuran IPI</summary><ol className="landing-cost-installments">{harga.jadwal_ipi.map(a=><li key={a.urut}><span>Angsuran {a.urut} · semester {a.semester}<small>{a.persen}% IPI bersih{a.pertama?' · masuk tagihan pertama':''}</small></span><strong>{rupiah(a.nominal)}</strong></li>)}</ol><small>Jadwal ini khusus IPI. Tanggal jatuh tempo angsuran lanjutan mengikuti ketetapan kampus.</small></details>}
     <div className="landing-cost-inclusions"><div><h3>Yang sudah termasuk</h3><p>Komponen yang tercantum dalam rincian semester pertama di atas.</p></div><div><h3>Yang belum termasuk</h3><p>Biaya daftar, biaya hidup, tempat tinggal, dan kebutuhan pribadi. Komponen kampus lain yang belum tercantum perlu dikonfirmasi kepada admisi.</p></div></div>
     <p>{harga.proyeksi_studi!=null?`Proyeksi biaya kuliah selama ${aktif?.lama_bulan??'masa studi yang ditetapkan'} bulan: ${rupiah(harga.proyeksi_studi)}. Di luar biaya daftar.`:'Total empat tahun belum tersedia karena biaya dan jumlah SKS semester berikutnya belum ditetapkan dalam simulasi ini.'}</p>
     <p className="landing-cost-disclaimer">Angka merupakan estimasi berdasarkan konfigurasi terbit. Tagihan dan ketetapan resmi kampus menjadi acuan pembayaran.</p><Link prefetch={false} className="landing-cost-cta" href="/masuk">Lanjut ke akun pendaftaran</Link>
    </>}
   </div></div>
  </>}
 </div></section>;
}

