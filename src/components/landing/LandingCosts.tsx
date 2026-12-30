'use client';

import {lazy,Suspense,useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {createPublicDataClient} from '@/lib/public-data';
import type {Harga,Tarif} from '../PmbV2';
import type {Paket} from '../PengaturanPaket';
import type {Quote} from '../PackageDetails';
import {gelombangUtama,type Gelombang,type TarifGelombang} from '@/lib/landing-wave';
import {scholarshipOutcomes} from '@/lib/landing-scholarships';


import type {BarisMatriks} from '@/lib/matriks-pilihan';
import {PaymentSafetyNotice} from './PaymentSafetyNotice';
import {PilihanPendaftaran} from '../PilihanPendaftaran';
import {PilihanDasarSeleksi} from '../PilihanDasarSeleksi';
import {opsiPendaftaran,paketUntukPilihan,seleksiTerbuka,labelTesBelumDibuka,labelSkemaBayar,labelRincianBiaya,type JenjangPmb,type OpsiPendaftaran,type SkemaBayarPmb} from '@/lib/pilihan-pendaftaran';

const rupiah=(value:number|null|undefined)=>value==null?'Belum ditetapkan':`Rp ${new Intl.NumberFormat('id-ID').format(value)}`;
const labelPotongan=(value:string)=>value.replace(/(\d+(?:\.\d+)?)%/g,(_,number:string)=>`${new Intl.NumberFormat('id-ID',{maximumFractionDigits:2}).format(Number(number))}%`);

const methods:Record<string,string>={tatap_muka:'Tatap muka',smart_learning:'Smart Learning',hybrid:'Hybrid'};
const categories:Record<string,string>={mandiri:'Mandiri',reguler:'Non-RPL · Reguler (kuliah pagi)',rpl:'RPL',karyawan:'Kelas Karyawan (kuliah malam)',kerjasama:'Kerja sama',kip:'KIP Kuliah'};
const LandingPackageQuote=lazy(()=>import('./LandingPackageQuote'));
const LandingCostHelp=lazy(()=>import('./LandingCostHelp'));
type Props={konfigurasi:{id:string;nama:string;beasiswa?:string;semester_masuk?:'ganjil'|'genap'}|null;prodi:{kode:string;nama:string;jenjang:string}[];tarif:Tarif[];waves?:Gelombang[];overrides?:TarifGelombang[];maxDiscount?:number;loading:boolean};

export function LandingCosts({konfigurasi,prodi,tarif,waves=[],overrides=[],maxDiscount=0,loading}:Props){
 const db=useMemo(()=>createPublicDataClient(),[]);
 const [kode,setKode]=useState(''),[seleksi,setSeleksi]=useState(''),[cara,setCara]=useState(''),[alumni,setAlumni]=useState(false);
 const [preferred,setPreferred]=useState('reguler'),[preferredSelection,setPreferredSelection]=useState('');
 const [jenjang,setJenjang]=useState<JenjangPmb>('S1');
 const [pilihan,setPilihan]=useState<OpsiPendaftaran|null>(null);
 const [skemaBayar,setSkemaBayar]=useState<SkemaBayarPmb>('bulanan');
 const [packages,setPackages]=useState<Paket[]>([]),[wave,setWave]=useState<string|null>(null),[selected,setSelected]=useState('');
 const [matriks,setMatriks]=useState<BarisMatriks[]>([]),[metodeTutup,setMetodeTutup]=useState<string[]>([]);
 const kategori=pilihan?.kelompok??'reguler';
 const [quote,setQuote]=useState<Quote|null>(null),[outcomes,setOutcomes]=useState<Quote[]>([]),[packageBusy,setPackageBusy]=useState(false),[packageError,setPackageError]=useState('');
 const [harga,setHarga]=useState<Harga|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[retry,setRetry]=useState(0);
 const tersedia=tarif.filter(t=>t.dibuka);
 const aktif=tersedia.find(t=>t.kode_prodi===kode);
 const opsi=useMemo(()=>opsiPendaftaran(prodi,tarif,packages,wave,konfigurasi?.semester_masuk).filter(o=>matriks.some(r=>r.buka&&r.kode===o.prodi.kode&&r.paket_id===o.paketId)),[prodi,tarif,packages,wave,konfigurasi?.semester_masuk,matriks]);
 const skemaS2=matriks.filter(r=>r.kode===kode&&r.paket_id===null&&r.buka).map(r=>r.bayar);

 const paketSesuai=new Set(paketUntukPilihan(opsi,pilihan).map(o=>o.paketId));
 const packageChoices=packages.filter(p=>paketSesuai.has(p.id));
 const selectedProdi=pilihan?.prodi;
 useEffect(()=>{if(selectedProdi?.jenjang==='S2'&&skemaS2.length&&!skemaS2.includes(skemaBayar))setSkemaBayar(skemaS2[0] as SkemaBayarPmb)},[kode,matriks,skemaBayar,selectedProdi?.jenjang]);
 const effectiveSelected=packageChoices.length===1?packageChoices[0].id:packageChoices.some(p=>p.id===selected)?selected:'';
 const selectedPackage=packageChoices.find(p=>p.id===effectiveSelected);
 const labelPaket=(p:Paket)=>p.jalur==='rpl'
  ?`${p.kategori_rpl==='internal'?'Dari UTDI':'Luar UTDI'} · ${p.satuan_berkala==='sekali'?'Sekaligus':p.satuan_berkala==='bulan'?'Bulanan':'Semesteran'}`
  :p.nama;
 useEffect(()=>{let alive=true;setPackages([]);setMatriks([]);setMetodeTutup([]);setWave(null);if(!konfigurasi)return;
  void Promise.all([db.from('paket_biaya_pmb').select('*').eq('konfigurasi_id',konfigurasi.id).eq('aktif',true).order('nama'),db.rpc('gelombang_aktif_pmb',{p_konfigurasi:konfigurasi.id})]).then(async([p,g])=>{if(!alive)return;if(p.error||g.error)throw Error('Paket biaya belum dapat dimuat.');
 if(!g.data){setWave(null);setPackages([]);setMatriks([]);return}
 const [m,w]=await Promise.all([db.rpc('matriks_pilihan_pmb',{p_gelombang:g.data}),db.from('gelombang_pmb').select('seleksi_tutup').eq('id',g.data).maybeSingle()]);
 if(!alive)return;if(m.error||w.error)throw Error('Pilihan Matriks belum dapat dimuat.');
 setMatriks(m.data??[]);setMetodeTutup(w.data?.seleksi_tutup??[]);setPackages(p.data??[]);setWave(g.data);
 }).catch(()=>{if(alive)setPackageError('Paket biaya belum dapat dimuat. Silakan coba lagi.')});
  return()=>{alive=false};
 },[db,konfigurasi?.id,retry]);
 useEffect(()=>{setKode('');setSeleksi('');setCara('');setAlumni(false);setHarga(null);setQuote(null);setPilihan(null);setJenjang('S1');setSkemaBayar('bulanan');setPreferred('reguler');setPreferredSelection('');setSelected('')},[konfigurasi?.id]);
 useEffect(()=>{const onPathway=(event:Event)=>{const detail=(event as CustomEvent<{pilihan:string;seleksi:string}>).detail;if(!detail)return;setKode('');setSeleksi('');setCara('');setAlumni(false);setHarga(null);setQuote(null);setOutcomes([]);setSelected('');setPackageError('');setError('');setPilihan(null);setJenjang(detail.pilihan==='s2'?'S2':'S1');setSkemaBayar('bulanan');setPreferred(detail.pilihan);setPreferredSelection(detail.seleksi)};window.addEventListener('pmb:pilih-jalur',onPathway);return()=>window.removeEventListener('pmb:pilih-jalur',onPathway)},[]);
 useEffect(()=>{
  let alive=true;setHarga(null);setError('');setBusy(false);
  if(!konfigurasi||kategori!=='reguler'||!aktif||!cara||(selectedProdi?.jenjang!=='S2'&&!seleksi))return;
  setBusy(true);
  const s2=selectedProdi?.jenjang==='S2';
  const simulasi=s2?db.rpc('hitung_biaya_s2',{p_konfigurasi:konfigurasi.id,p_prodi:kode,p_cara_bayar:skemaBayar,p_kategori:'umum'}):
   db.rpc('simulasi_potongan_spa',{p_konfigurasi:konfigurasi.id,p_prodi:kode,p_seleksi:seleksi,p_alumni:alumni});
  void Promise.resolve(simulasi).then(({data,error})=>{
   if(!alive)return;if(error||!(s2?data:data?.harga)){setError('Perhitungan belum tersedia. Silakan coba lagi.');return}
   setHarga(s2?data:{...data.harga,status_potongan:data.menunggu_verifikasi?'menunggu_verifikasi':undefined});
  }).catch(()=>{if(alive)setError('Koneksi terputus. Silakan coba lagi.')}).finally(()=>{if(alive)setBusy(false)});
  return()=>{alive=false};
 },[db,konfigurasi?.id,kode,seleksi,cara,alumni,aktif,kategori,retry,skemaBayar,selectedProdi?.jenjang]);
 useEffect(()=>{let alive=true;setQuote(null);setOutcomes([]);setPackageError('');setPackageBusy(false);if(!effectiveSelected||kategori==='reguler')return;
  setPackageBusy(true);const p=packages.find(p=>p.id===effectiveSelected);
  const opsi=p?.kelompok==='kip'?scholarshipOutcomes(packages,p,wave)
   :p?.hasil==='menunggu'?packages.filter(x=>x.program===p.program&&x.kode_prodi===p.kode_prodi&&(x.gelombang_id===null||x.gelombang_id===wave)&&['lolos','tidak_lolos'].includes(x.hasil)):[];
  const requests=[effectiveSelected,...opsi.map(x=>x.id)];
  void Promise.all(requests.map(id=>db.rpc('hitung_paket_biaya_pmb',{p_paket:id,p_sks:null}))).then(results=>{if(!alive)return;if(results.some(r=>r.error||!r.data))throw Error('Biaya paket belum tersedia.');setQuote(results[0].data);setOutcomes(results.slice(1).map(r=>r.data))}).catch(()=>{if(alive)setPackageError('Biaya paket belum dapat dihitung. Silakan coba lagi.')}).finally(()=>{if(alive)setPackageBusy(false)});
  return()=>{alive=false};
 },[db,effectiveSelected,packages,wave,kategori,retry]);
 function pilihOpsi(value:OpsiPendaftaran|null){
  const t=tersedia.find(t=>t.kode_prodi===value?.prodi.kode);
  setHarga(null);setQuote(null);setSelected('');setPilihan(value);setKode(value?.prodi.kode??'');
  const dasar=seleksiTerbuka((t?.seleksi??[]).filter(s=>!metodeTutup.includes(s)));
  setSeleksi(dasar.includes(preferredSelection)?preferredSelection:dasar[0]??'');
  setCara(t?.cara_kuliah[0]??'');setAlumni(false);setSkemaBayar('bulanan');
 }
 function pilihProdi(kode:string){
  const tersedia=opsi.filter(o=>o.prodi.kode===kode);
  pilihOpsi(tersedia.find(o=>o.kelompok===preferred)??tersedia[0]??null);
 }
 function reset(){
  pilihOpsi(null);setJenjang('S1');setPreferred('reguler');setPreferredSelection('');
  setOutcomes([]);setError('');setPackageError('');
 }
 const row=(name:string,amount:number|null|undefined,key=name,total=false)=><div className={`landing-cost-line${total?' landing-cost-line--total':''}`} key={key}><span>{name}</span><strong>{rupiah(amount)}</strong></div>;
 const currentWave=gelombangUtama(waves);
 const ipiDasar=(t:Tarif)=>currentWave?overrides.find(o=>o.gelombang_id===currentWave.id&&o.kode_prodi===t.kode_prodi)?.ipi??t.ipi:t.ipi;
 const anvullen=(kodeProdi:string)=>{const rates=packages.filter(p=>p.kode_prodi===kodeProdi&&p.kelompok==='rpl'&&p.anvullen_per_sks>0&&(p.gelombang_id===null||p.gelombang_id===currentWave?.id));return {internal:rates.find(p=>p.kategori_rpl==='internal')?.anvullen_per_sks,eksternal:rates.find(p=>p.kategori_rpl==='eksternal')?.anvullen_per_sks}};
 const sppBulanan=(t:Tarif)=>{if(t.kode_prodi==='MTI')return t.spp_bulanan;const rate=packages.find(p=>p.kode_prodi===t.kode_prodi&&p.kelompok==='karyawan'&&p.satuan_berkala==='bulan'&&p.hasil==='langsung');return rate?.biaya_berkala??null};
 return <section id="simulasi" tabIndex={-1} className="landing-costs" aria-labelledby="costs-title"><div className="landing-costs-inner">
  <div className="landing-costs-heading"><h2 id="costs-title">Biaya kuliah <span>jelas sejak awal.</span></h2><p>Bandingkan biaya per prodi, lalu gunakan simulasi sesuai pilihanmu. Jika dikenakan, biaya daftar ditagihkan setelah formulir dikirim. Tagihan registrasi terbit setelah kamu diterima, sesuai skema pembiayaan.</p></div>
  <section className="landing-cost-glossary" aria-labelledby="cost-glossary-title">
   <h3 id="cost-glossary-title">Kenali komponen biaya kuliah</h3>
   <div className="landing-cost-glossary-grid">
    <article>
     <h4>IPI <span>Iuran Pengembangan Institusi</span></h4>
     <p>Uang pengembangan kampus. Totalnya ditetapkan satu kali untuk masa studi pada jalur yang mengenakan IPI. Angsuran dan potongan mengikuti ketentuan jalur pendaftaran.</p>
    </article>
    <article>
     <h4>SPP <span>Sumbangan Pengembangan Pendidikan</span></h4>
     <p>Uang kuliah yang dibayar rutin, per bulan atau per semester sesuai program. Pada S1 Reguler Non-RPL, <strong>SPP tetap</strong> mengikuti tarif per semester dan <strong>SPP variabel</strong> mengikuti jumlah SKS yang kamu ambil.</p>
    </article>
    <article>
     <h4>SKS <span>Satuan Kredit Semester</span></h4>
     <p>Satuan untuk mengukur porsi belajar di setiap mata kuliah, termasuk waktu kuliah dan tugas. Makin besar SKS sebuah mata kuliah, makin banyak waktu belajar yang perlu kamu siapkan setiap minggu.</p>
    </article>
   </div>
   <div className="landing-cost-sks-example">
    <h4>Contoh menghitung SPP variabel S1 Reguler</h4>
    <p>Jika kamu mengambil 6 mata kuliah dan masing-masing bernilai 3 SKS, total beban belajarmu <strong>18 SKS</strong> dalam satu semester.</p>
    <p className="landing-cost-sks-formula">18 SKS × Rp200.000 = <strong>Rp3.600.000</strong></p>
    <p>Ini ilustrasi SPP variabel. Rincian tagihan prodi dapat mencakup SPP tetap dan angsuran IPI sesuai pilihan pendaftaran.</p>
   </div>
  </section>
  <PaymentSafetyNotice/>
  {loading?<div className="landing-cost-loading" role="status">Memuat periode dan tarif…</div>:!konfigurasi?<p className="landing-cost-notice">Tarif belum diumumkan. Simulasi akan tersedia setelah kampus menerbitkan periode dan biaya.</p>:<>
   <div className="landing-cost-overview"><h3>Komponen biaya per prodi</h3>
    <p>IPI sebelum potongan. SPP bulanan berlaku untuk S2, kelas Karyawan (malam), dan RPL S1 termasuk kelas Reguler (pagi); Anvullen mengikuti asesmen.</p>
    <div className="landing-cost-table"><table><caption>Tarif dasar dari konfigurasi PMB terbit. Nominal per gelombang dipakai jika admin menetapkannya.</caption><thead><tr><th>Program studi</th><th>Biaya daftar</th><th>IPI tanpa potongan</th><th>SPP tetap / semester</th><th>SPP variabel / SKS</th><th><span>Anvullen / SKS (RPL)</span><span className="landing-anvullen-pair landing-anvullen-labels"><span>Dari UTDI</span><span>Bukan dari UTDI</span></span></th><th>SPP / bulan (S2/RPL/Karyawan)</th></tr></thead><tbody>{tersedia.map(t=>{const p=prodi.find(p=>p.kode===t.kode_prodi);const rates=anvullen(t.kode_prodi);return <tr key={t.kode_prodi}><th scope="row">{p?.jenjang} {p?.nama??t.kode_prodi}</th><td data-label="Biaya daftar">{rupiah(t.biaya_daftar)}</td><td data-label="IPI tanpa potongan">{p?.jenjang==='S2'?'Tidak berlaku':rupiah(ipiDasar(t))}</td><td data-label="SPP tetap / semester">{p?.jenjang==='S2'?'—':rupiah(t.spp_tetap)}</td><td data-label="SPP variabel / SKS">{p?.jenjang==='S2'?'—':rupiah(t.tarif_sks)}</td><td data-label="Anvullen / SKS"><span className="landing-anvullen-pair"><span>{rates.internal==null?'—':rupiah(rates.internal)}</span><span>{rates.eksternal==null?'—':rupiah(rates.eksternal)}</span></span></td><td data-label="SPP / bulan">{sppBulanan(t)==null?'—':rupiah(sppBulanan(t))}</td></tr>})}</tbody></table></div>
    {maxDiscount>0&&<div className="landing-cost-discount"><strong>Tersedia potongan IPI hingga {maxDiscount}%</strong><span>Besarnya mengikuti gelombang, prodi, atau kelayakan calon. Satu potongan berlaku; nominal akhir dan angsuran dihitung pada simulasi setelah pilihan diverifikasi.</span></div>}
    {!tersedia.length&&<p>Belum ada prodi Non-RPL kelas Reguler (pagi) yang dibuka pada periode ini.</p>}
   </div>
   <p className="landing-a11y-only" role="status" aria-atomic="true">{busy?'Menghitung biaya.':harga?`Hasil perhitungan diperbarui. Tagihan registrasi ${rupiah(harga.tagihan_pertama)}. Total semester pertama ${rupiah(harga.semester_1)}.`:''}</p>
   <div className="landing-cost-workspace"><div className="landing-cost-form" id="paket-pmb"><div className="landing-cost-form-head"><h3>Hitung sesuai pilihanmu</h3><button type="button" onClick={reset}>Mulai ulang</button></div><p>Pilih prodi untuk melihat biaya.</p>
    <PilihanPendaftaran opsi={opsi}
     jenjang={opsi.length&&!opsi.some(o=>o.jenjang===jenjang)?opsi[0].jenjang:jenjang}
     pilihan={pilihan}
     ubahJenjang={value=>{setJenjang(value);setPreferred('reguler');setPreferredSelection('');pilihOpsi(null)}}
     ubahProdi={pilihProdi}
     ubahPilihan={value=>{setPreferred(value.kelompok);pilihOpsi(value)}}/>
    {pilihan&&<Suspense fallback={null}><LandingCostHelp kind="category" category={kategori} jenjang={selectedProdi?.jenjang}/></Suspense>}
    {kategori==='reguler'&&aktif&&<>{selectedProdi?.jenjang!=='S2'&&<><PilihanDasarSeleksi opsi={aktif.seleksi.filter(s=>!metodeTutup.includes(s))} nilai={seleksi} ubah={value=>{setHarga(null);setSeleksi(value)}}/>{seleksi&&<Suspense fallback={null}><LandingCostHelp kind="selection" selection={seleksi}/></Suspense>}</>}
    <label>Cara belajar<select value={cara} onChange={e=>{setHarga(null);setCara(e.target.value)}}>{aktif.cara_kuliah.map(s=><option key={s} value={s}>{methods[s]??s}</option>)}</select></label><Suspense fallback={null}><LandingCostHelp kind="method" method={cara}/></Suspense>
    {selectedProdi?.jenjang==='S2'?<label>Cara bayar<select value={skemaBayar} onChange={e=>{setHarga(null);setSkemaBayar(e.target.value as SkemaBayarPmb)}}>
     {Object.entries(labelSkemaBayar).filter(([value])=>skemaS2.includes(value)).map(([value,label])=><option key={value} value={value}>{label}</option>)}
    </select></label>:<>
     <div className="landing-cost-notice"><strong>Cara bayar SPP</strong><p>Semesteran · IPI {aktif.angsuran_ipi.length} kali sesuai jadwal.</p></div>
     <label className="landing-cost-check"><input type="checkbox" checked={alumni} onChange={e=>{setHarga(null);setAlumni(e.target.checked)}}/><span>Saya alumni, keluarga inti alumni, atau memiliki hubungan kekerabatan dengan alumni UTDI.</span></label>
     <small>Hubungan dengan alumni perlu diverifikasi sebelum potongan ditetapkan.</small>
    </>}{aktif.syarat&&<p>{aktif.syarat}</p>}</>}
    {kategori!=='reguler'&&packageChoices.length>1&&<label>{kategori==='rpl'?'Asal pendidikan RPL':'Paket biaya'}
     <select value={selected} onChange={e=>{setQuote(null);setSelected(e.target.value)}}>
      <option value="">{kategori==='rpl'?'Pilih asal pendidikan':'Pilih paket'}</option>
      {packageChoices.map(p=><option key={p.id} value={p.id}>{labelPaket(p)}</option>)}
     </select></label>}
    {kategori!=='reguler'&&kategori!=='rpl'&&selectedProdi?.jenjang==='S1'&&tarif.find(t=>t.kode_prodi===kode)?.seleksi.includes('tes')&&<small>{labelTesBelumDibuka}</small>}
    {selectedPackage&&<Suspense fallback={null}><LandingCostHelp kind="package" category={kategori} jenjang={selectedProdi?.jenjang} selectedPackage={selectedPackage}/></Suspense>}
   </div><div className="landing-cost-result" aria-busy={busy||packageBusy}>
    {kategori!=='reguler'?(
     packageBusy?<div className="landing-cost-loading" role="status">Menghitung biaya paket…</div>:
     packageError?<p role="alert">{packageError} <button onClick={()=>setRetry(v=>v+1)}>Coba lagi</button></p>:
     !quote?<p>{kode?kategori==='rpl'?'Pilih asal pendidikan untuk melihat biaya RPL.':kategori==='kip'?'Memuat rincian KIP Kuliah.':'Pilih paket untuk melihat biaya sesuai prodi dan gelombang.':'Pilih program studi, jalur masuk, dan pembiayaan untuk melihat rincian biaya.'}</p>:
     <Suspense fallback={<div className="landing-cost-loading" role="status">Menyiapkan rincian paket…</div>}><LandingPackageQuote key={quote.paket_id} quote={quote} outcomes={outcomes} prodiName={selectedProdi?.nama} jenjang={selectedProdi?.jenjang} beasiswa={konfigurasi?.beasiswa}/></Suspense>):busy?<div className="landing-cost-loading" role="status">Menghitung biaya pilihanmu…</div>:error?<p role="alert">{error} <button onClick={()=>setRetry(v=>v+1)}>Coba lagi</button></p>:!harga?<p>{selectedProdi?.jenjang==='S1'&&aktif&&!seleksi?'Simulasi tersedia setelah dasar seleksi dibuka.':'Pilih prodi untuk melihat rincian biaya. Nilai yang belum ditetapkan tidak dianggap Rp0.'}</p>:<>
     {harga.gelombang_nama&&<p>Gelombang: <strong>{harga.gelombang_nama}</strong></p>}
     {selectedProdi?.jenjang!=='S2'&&harga.ipi_awal!=null&&<div className="landing-cost-ipi-summary"><h3>Perhitungan IPI</h3>{row('IPI sebelum potongan',harga.ipi_awal)}{row(labelPotongan(harga.nama_potongan_khusus??harga.nama_potongan_umum??'Potongan IPI'),harga.potongan_ipi??0)}{row('IPI setelah potongan',harga.ipi_bersih)}<p>Hanya satu potongan IPI yang berlaku. Sistem menyarankan potongan terbesar yang memenuhi syarat; gelombang, seleksi, alumni, dan khusus tidak dijumlahkan. Nilai bersyarat menunggu verifikasi.</p></div>}
     {harga.status_potongan==='menunggu_verifikasi'&&<p className="landing-cost-notice">Estimasi ini memakai potongan bersyarat. Nominal final mengikuti hasil verifikasi.</p>}
     <div className="landing-cost-totals"><article><h3>Biaya pendaftaran</h3><strong>{rupiah(harga.biaya_daftar)}</strong><p>Jatuh tempo 7 hari setelah formulir dikirim.</p></article><article><h3>Tagihan registrasi</h3><strong>{rupiah(harga.tagihan_pertama)}</strong><p>{selectedProdi?.jenjang==='S2'?'SPP sesuai cara bayar.':'IPI tahap 1 + SPP sesuai skema.'} Jatuh tempo 30 hari setelah diterima.</p></article><article><h3>Total semester pertama</h3><strong>{rupiah(harga.semester_1)}</strong><p>{prodi.find(p=>p.kode===kode)?.jenjang==='S2'?`Mencakup ${aktif?.bulan_semester_1??0} bulan SPP.`:`Mencakup ${harga.jadwal_ipi?.filter(a=>a.semester===1).length??0} kali angsuran IPI, SPP tetap, dan biaya SKS.`} Biaya daftar terpisah.</p></article></div>
     <details open><summary>Dari mana tagihan registrasi dihitung?</summary>{harga.rincian.filter(r=>r.pertama).map(r=>row(labelRincianBiaya(r.kode,r.nama),r.nominal,r.kode))}{row('Total tagihan registrasi',harga.tagihan_pertama,'tagihan_registrasi',true)}</details>
     <details><summary>Perhitungan semester pertama</summary>{harga.rincian.map(r=>row(labelRincianBiaya(r.kode,r.nama),r.nominal,r.kode))}{row('Total semester pertama',harga.semester_1,'total_semester_1',true)}</details>
     {!!harga.jadwal_ipi?.length&&<details><summary>Jadwal angsuran IPI</summary><ol className="landing-cost-installments">{harga.jadwal_ipi.map(a=><li key={a.urut}><span>Angsuran {a.urut} · semester {a.semester}<small>{a.persen}% IPI bersih{a.pertama?' · masuk tagihan pertama':''}</small></span><strong>{rupiah(a.nominal)}</strong></li>)}</ol><small>Jadwal ini khusus IPI. Tanggal jatuh tempo angsuran lanjutan mengikuti ketetapan kampus.</small></details>}
     <div className="landing-cost-inclusions"><div><h3>Yang sudah termasuk</h3><p>Komponen yang tercantum dalam rincian semester pertama di atas.</p></div><div><h3>Yang belum termasuk</h3><p>Biaya daftar, biaya hidup, tempat tinggal, dan kebutuhan pribadi. Komponen kampus lain yang belum tercantum perlu dikonfirmasi kepada admisi.</p></div></div>
     <p>{harga.proyeksi_studi!=null?`Proyeksi biaya kuliah selama ${aktif?.lama_bulan??'masa studi yang ditetapkan'} bulan: ${rupiah(harga.proyeksi_studi)}. Di luar biaya daftar.`:'Total empat tahun belum tersedia karena biaya dan jumlah SKS semester berikutnya belum ditetapkan dalam simulasi ini.'}</p>
     <p className="landing-cost-disclaimer">Angka merupakan estimasi berdasarkan konfigurasi terbit. Tagihan dan ketetapan resmi kampus menjadi acuan pembayaran.</p><Link prefetch={false} className="landing-cost-cta" href="/masuk">Lanjut ke akun pendaftaran</Link>
    </>}
   </div></div>
  </>}
 </div></section>;
}
