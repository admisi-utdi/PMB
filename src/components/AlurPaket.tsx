'use client';
import {LabelIsian} from './LabelIsian';
import {useOrbitBusy} from '@/components/OrbitDot';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import {createPmbClient} from '@/lib/supabase';
import {formatNominal} from './InputRupiah';
import {KELAS_PMB,deskripsiKelasPmb,labelKelasPmb} from '@/lib/kelas-pmb';
import type {Paket} from './PengaturanPaket';
import {FormulirAwal} from './FormulirAwal';
import type {AkunPendaftaranAdmin} from '@/lib/pendaftaran-admin';
import {PilihanDasarSeleksi} from './PilihanDasarSeleksi';
import {seleksiTerbuka} from '@/lib/pilihan-pendaftaran';

import {RincianPaket,type Quote} from './PackageDetails';
export {RincianPaket,type Quote} from './PackageDetails';
const rp=(n:number|null|undefined)=>n==null?'Menunggu asesmen':'Rp'+formatNominal(n);
const hasilLabel:Record<string,string>={langsung:'Langsung berlaku',menunggu:'Menunggu hasil',lolos:'Jika lolos',tidak_lolos:'Jika tidak lolos'};
const labelPaket=(p:Paket)=>p.jalur==='rpl'
 ? `${p.kategori_rpl==='internal'?'Dari UTDI':'Luar UTDI'} · Kelas ${labelKelasPmb(p.kelas)} · SPP ${rp(p.biaya_berkala)}/${p.satuan_berkala}`
 : p.nama;

export function PaketPendaftaran({konfigurasi,prodi,halaman,peran,akun,selesai,kelompok,pilihan,pendaftaranAdmin}:{pendaftaranAdmin?:AkunPendaftaranAdmin;konfigurasi:{id:string;status:string;tahun_akademik_mulai:number};prodi:{kode:string;nama:string;jenjang:string}[];halaman:'publik'|'calon';peran:string;akun:string;selesai:(pesan?:string,id?:string)=>Promise<void>;kelompok?:string;pilihan?:{kode:string;kelas:'reguler'|'karyawan'|null;paketId:string[];metodeTutup:string[];prodiKip:string[]}}){
 const db=useMemo(()=>createPmbClient(),[]);const [paket,setPaket]=useState<Paket[]>([]),[gelombang,setGelombang]=useState<string|null>(null),[kode,setKode]=useState(pilihan?.kode??''),[kodeProdi2,setKodeProdi2]=useState(''),[asalRpl,setAsalRpl]=useState(''),[kelasRpl,setKelasRpl]=useState(pilihan?pilihan.kelas??'reguler':''),[dasarSeleksi,setDasarSeleksi]=useState(''),[opsiSeleksi,setOpsiSeleksi]=useState<string[]>([]),[paketId,setPaketId]=useState(''),[harga,setHarga]=useState<Quote|null>(null),[skenario,setSkenario]=useState<Quote[]>([]),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 useEffect(()=>{let aktif=true;void Promise.all([db.from('paket_biaya_pmb').select('*').eq('konfigurasi_id',konfigurasi.id).eq('aktif',true).order('nama'),db.rpc('gelombang_aktif_pmb',{p_konfigurasi:konfigurasi.id})]).then(([p,g])=>{if(!aktif)return;if(p.error||g.error){setGalat(p.error?.message??g.error?.message??'Gagal memuat paket');return}setPaket(p.data??[]);setGelombang(g.data??null)});return()=>{aktif=false}},[db,konfigurasi.id]);
 useEffect(()=>{if(kelompok!=='kip'||!kode||!gelombang)return;const cocok=paket.filter(p=>p.kode_prodi===kode&&p.kelompok==='kip'&&(!pilihan||pilihan.paketId.includes(p.id))&&(p.gelombang_id===null||p.gelombang_id===gelombang)&&p.hasil==='menunggu');setPaketId(cocok.length===1?cocok[0].id:'');},[kelompok,kode,gelombang,paket,pilihan]);
 useEffect(()=>{if(!kode||prodi.find(p=>p.kode===kode)?.jenjang!=='S1'){setOpsiSeleksi([]);setDasarSeleksi('');return}let aktif=true;void db.from('pengaturan_prodi').select('seleksi').eq('konfigurasi_id',konfigurasi.id).eq('kode_prodi',kode).maybeSingle().then(({data,error})=>{if(!aktif)return;if(error){setGalat(error.message);return}const opsi=((data?.seleksi??[]) as string[]).filter(s=>!pilihan?.metodeTutup.includes(s));setOpsiSeleksi(opsi);setDasarSeleksi(seleksiTerbuka(opsi)[0]??'')});return()=>{aktif=false}},[db,konfigurasi.id,kode,prodi,pilihan]);
 useEffect(()=>{setHarga(null);setSkenario([]);if(!paketId)return;let aktif=true;const p=paket.find(x=>x.id===paketId);void db.rpc('hitung_paket_biaya_pmb',{p_paket:paketId,p_sks:null}).then(async r=>{if(!aktif)return;if(r.error){setGalat(r.error.message);return}setHarga(r.data);if(p?.hasil==='menunggu'){const hasil=await Promise.all(paket.filter(x=>x.program===p.program&&x.kode_prodi===p.kode_prodi&&['lolos','tidak_lolos'].includes(x.hasil)).map(x=>db.rpc('hitung_paket_biaya_pmb',{p_paket:x.id,p_sks:null})));if(aktif)setSkenario(hasil.flatMap(x=>x.data?[x.data]:[]))}});return()=>{aktif=false}},[db,paketId,paket]);
 const tersedia=paket.filter(p=>p.kode_prodi===kode&&(!kelompok||p.kelompok===kelompok)&&(!pilihan||pilihan.paketId.includes(p.id))&&(p.gelombang_id===null||p.gelombang_id===gelombang)&&['langsung','menunggu'].includes(p.hasil));
 const rpl=pilihan?paket.some(p=>pilihan.paketId.includes(p.id)&&p.jalur==='rpl'):kelompok==='rpl';
 const asalTersedia=[...new Set(tersedia.filter(p=>p.kelompok==='rpl').map(p=>p.kategori_rpl).filter(Boolean))];
 const kelasTersedia=[...new Set(tersedia.filter(p=>p.kelompok==='rpl'&&p.kategori_rpl===asalRpl).map(p=>p.kelas))];
 const pilihanRpl=tersedia.filter(p=>p.kelompok==='rpl'&&p.kategori_rpl===asalRpl&&p.kelas===kelasRpl);
 useEffect(()=>{
  if(kelompok!=='rpl')return;
  const cocok=paket.filter(p=>p.kode_prodi===kode&&p.kelompok==='rpl'&&p.kategori_rpl===asalRpl&&p.kelas===kelasRpl&&(!pilihan||pilihan.paketId.includes(p.id))&&p.aktif&&(p.gelombang_id===null||p.gelombang_id===gelombang)&&['langsung','menunggu'].includes(p.hasil));
  const next=cocok.length===1?cocok[0].id:'';
  setPaketId(current=>current===next?current:next);
  },[kelompok,kode,asalRpl,kelasRpl,gelombang,paket,pilihan]);
 useEffect(()=>{
  if(!pilihan||kelompok==='rpl'||kelompok==='kip')return;
  const tersedia=paket.filter(p=>pilihan.paketId.includes(p.id));
  if(tersedia.length===1)setPaketId(tersedia[0].id);
 },[pilihan,paket,kelompok]);
 if(!paket.length)return null;
 const simulasi=harga&&<>
  <RincianPaket harga={harga}/>{skenario.length>0&&<div className="paket-skenario"><h3>Kemungkinan setelah hasil keluar</h3>{skenario.map(s=><p key={s.paket_id}><b>{hasilLabel[s.hasil]??s.hasil}:</b> IPI {rp(s.ipi_awal)} sekali, biaya {rp(s.biaya_berkala)}/{s.satuan_berkala}. {s.hasil==='lolos'&&s.kelompok==='kip'?'Semua komponen Rp0.':''}</p>)}</div>}
 </>;
 return <section className="v2-panel paket-publik" id="paket-pmb"><div className="paket-admin-heading"><div><span className="paket-eyebrow">JALUR, KELAS & PEMBIAYAAN</span><h2>{kelompok?({'mandiri':'Mandiri','rpl':'RPL','karyawan':'Kelas Karyawan','kip':'KIP Kuliah','kerjasama':'Kerja sama'} as Record<string,string>)[kelompok]:'RPL, Karyawan, kerja sama, dan KIP'}</h2><p>{kelompok==='kip'?'Pilih program studi untuk melihat biaya dan persyaratan KIP Kuliah.':kelompok==='rpl'?'Pilih asal pendidikan untuk melihat biaya dan syarat RPL.':'Periksa biaya dan persyaratan pilihanmu.'}</p>{kelompok==='kip'&&<div className="paket-kip-info"><strong>Siapa yang dapat mendaftar?</strong><span><strong>Wajib terdaftar dalam DTSEN Desil 1–4.</strong> KIP Kuliah ditujukan bagi lulusan SMA/SMK/MA sederajat tahun {konfigurasi.tahun_akademik_mulai}, {konfigurasi.tahun_akademik_mulai-1}, atau {konfigurasi.tahun_akademik_mulai-2}.</span><span>Jika dinyatakan lolos, pembiayaan mencakup IPI, SPP, dan SKS hingga maksimal 4 tahun sesuai ketentuan KIP Kuliah.</span></div>}</div></div>{galat&&<div className="v2-error" role="alert">{galat}</div>}{pesan&&<div className="v2-success">{pesan}</div>}{!gelombang&&<p>Belum ada gelombang aktif untuk paket ini.</p>}
 <div className="v2-form">
  {!pilihan&&<LabelIsian petunjuk="Pilih jurusan tujuan di UTDI. Untuk KIP, ini menjadi program studi pilihan utama.">{kelompok==='kip'?'Program studi pilihan 1':'Program studi'}
   <select value={kode} onChange={e=>{setKode(e.target.value);setPaketId('');setAsalRpl('');setKelasRpl(prodi.find(p=>p.kode===e.target.value)?.jenjang==='S2'?'reguler':'');if(e.target.value===kodeProdi2)setKodeProdi2('')}}>
    <option value="">Pilih prodi</option>
    {prodi.filter(p=>paket.some(x=>x.kode_prodi===p.kode&&(!kelompok||x.kelompok===kelompok)&&x.aktif&&(x.gelombang_id===null||x.gelombang_id===gelombang)&&['langsung','menunggu'].includes(x.hasil))).map(p=><option key={p.kode} value={p.kode}>{p.jenjang} {p.nama}</option>)}
   </select>
  </LabelIsian>}
  {kelompok==='kip'?<><LabelIsian petunjuk="Pilih jurusan alternatif untuk pengajuan KIP Kuliah. Harus berbeda dari pilihan pertama.">Program studi pilihan 2 <span className="signup-wajib">*</span>
   <select value={kodeProdi2} onChange={e=>setKodeProdi2(e.target.value)} disabled={!kode}><option value="">Pilih prodi kedua</option>{prodi.filter(p=>p.kode!==kode&&(!pilihan||pilihan.prodiKip.includes(p.kode))&&paket.some(x=>x.kode_prodi===p.kode&&x.kelompok==='kip'&&x.hasil==='menunggu'&&x.aktif&&(x.gelombang_id===null||x.gelombang_id===gelombang))).map(p=><option key={p.kode} value={p.kode}>{p.jenjang} {p.nama}</option>)}</select>
  </LabelIsian>{tersedia.length>1&&<LabelIsian petunjuk="Pilih paket pengajuan KIP yang tersedia. Periksa persyaratan dan kemungkinan biaya setelah hasil seleksi pada simulasi.">Pilihan KIP<select value={paketId} onChange={e=>setPaketId(e.target.value)}><option value="">Pilih biaya KIP</option>{tersedia.map(p=><option key={p.id} value={p.id}>{labelPaket(p)}</option>)}</select></LabelIsian>}</>:kelompok==='rpl'?<>
   <LabelIsian petunjuk="Untuk RPL, pilih Dari UTDI jika pendidikan sebelumnya dari UTDI, atau Luar UTDI jika dari kampus lain. Pilihan ini menentukan paket dan persyaratan asesmen.">Asal pendidikan
    <select value={asalRpl} disabled={!kode||!gelombang} onChange={e=>{setAsalRpl(e.target.value);if(!pilihan)setKelasRpl(prodi.find(p=>p.kode===kode)?.jenjang==='S2'?'reguler':'');setPaketId('')}}>
     <option value="">Pilih asal pendidikan</option>
     <option value="internal" disabled={!asalTersedia.includes('internal')}>Dari UTDI</option>
     <option value="eksternal" disabled={!asalTersedia.includes('eksternal')}>Luar UTDI</option>
    </select>
   </LabelIsian>
   {!pilihan&&prodi.find(p=>p.kode===kode)?.jenjang==='S1'&&<LabelIsian petunjuk="Pilih kelas Pagi/Reguler atau Karyawan (malam) sesuai waktu kuliah yang kamu butuhkan. Pilihan mengikuti kelas yang dibuka prodi; ini berbeda dari pembiayaan.">Kelas kuliah
    <select value={kelasRpl} disabled={!asalRpl} onChange={e=>{setKelasRpl(e.target.value);setPaketId('')}}><option value="">Pilih kelas</option><option value="reguler" disabled={!kelasTersedia.includes('reguler')}>{KELAS_PMB.reguler}</option><option value="karyawan" disabled={!kelasTersedia.includes('karyawan')}>{KELAS_PMB.karyawan}</option></select>
   </LabelIsian>}
   <p className="v2-note">{prodi.find(p=>p.kode===kode)?.jenjang==='S2'?'S2 tidak memakai pilihan kelas.':`${kelasRpl?deskripsiKelasPmb(kelasRpl)+' ':''}RPL tanpa IPI. Skema pembayaran dan jumlah bulan pada tagihan awal mengikuti paket yang dipilih.`}</p>
   {pilihanRpl.length>1&&<LabelIsian petunjuk="Pilih skema pembayaran RPL yang tersedia. Bulanan dibayar per bulan, Semesteran per semester, dan Sekaligus dalam satu pembayaran sesuai rincian paket. Periksa tagihan awal pada simulasi.">Pilihan biaya
    <select value={paketId} onChange={e=>setPaketId(e.target.value)}><option value="">Pilih biaya RPL</option>{pilihanRpl.map(p=><option key={p.id} value={p.id}>{labelPaket(p)}</option>)}</select>
   </LabelIsian>}
  </>:pilihan&&tersedia.length===1?null:<LabelIsian petunjuk="Pilih paket sesuai kebutuhanmu. Perhatikan skema pembayaran, komponen biaya, dan syaratnya pada simulasi di bawah.">Paket biaya
   <select value={paketId} disabled={!kode||!gelombang} onChange={e=>setPaketId(e.target.value)}><option value="">Pilih program</option>{tersedia.map(p=><option key={p.id} value={p.id}>{labelPaket(p)}</option>)}</select>
  </LabelIsian>}
 </div>
 {kode&&prodi.find(p=>p.kode===kode)?.jenjang==='S1'&&!rpl&&<div className="v2-form"><PilihanDasarSeleksi opsi={opsiSeleksi} nilai={dasarSeleksi} ubah={setDasarSeleksi}/></div>}
 {kelompok==='rpl'&&kode&&asalRpl&&kelasRpl&&!kelasTersedia.some(k=>k===kelasRpl)&&<p className="v2-note">RPL untuk pilihan ini belum dibuka. Admin dapat menambahkannya pada Pengaturan PMB → Paket Jalur.</p>}
 {kelompok==='karyawan'&&<p className="v2-note">Kelas Karyawan berarti kuliah malam dan memerlukan surat keterangan kerja. Ketersediaan prodi mengikuti Matriks yang dibuka admin. Untuk RPL S1, pilih jalur RPL lalu tentukan asal pendidikan dan kelas.</p>}

 {harga&&<>
 {halaman==='calon'&&(peran==='calon'||!!pendaftaranAdmin)?(prodi.find(p=>p.kode===kode)?.jenjang==='S1'&&!rpl&&!dasarSeleksi?<p className="v2-note">{seleksiTerbuka(opsiSeleksi).length?'Pilih dasar seleksi untuk melanjutkan.':'Pendaftaran tersedia setelah dasar seleksi dibuka.'}</p>:<FormulirAwal simulasi={simulasi} pendaftaranAdmin={pendaftaranAdmin} key={`${kode}:${paketId}:${dasarSeleksi}`} konfigurasiId={konfigurasi.id} kodeProdi={kode} kodeProdi2={kelompok==='kip'?kodeProdi2:undefined} kelompok={kelompok} jenjang={prodi.find(p=>p.kode===kode)?.jenjang??'S1'} jalur={paket.find(p=>p.id===paketId)?.jalur??'non_rpl'} dasarSeleksi={dasarSeleksi||undefined} paketId={paketId} harga={harga} selesai={selesai}/>):<>{simulasi}<Link className="v2-primary" href={akun?(peran==='admin'?'/admin':peran==='operator'?'/operator':'/calon'):'/masuk'}>{akun?'Buka akun saya':'Masuk untuk mendaftar'}</Link></>}</>}
 </section>
}

export function ProsesPaket({pendaftaran,selesai,admin}:{admin:boolean;pendaftaran:{id:string;status:string;konfigurasi_id:string;kode_prodi:string;paket_biaya_id:string|null;hasil_pembiayaan:string;sks_anvullen:number|null;rincian_biaya:Quote};selesai:()=>Promise<void>}){
 const db=useMemo(()=>createPmbClient(),[]);const [paket,setPaket]=useState<Paket[]>([]),[sks,setSks]=useState<number>(pendaftaran.sks_anvullen??0),[hasil,setHasil]=useState(''),[tujuan,setTujuan]=useState(''),[catatan,setCatatan]=useState(''),[sibuk,setSibuk]=useOrbitBusy('Menyimpan pilihan paket…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 useEffect(()=>{if(!pendaftaran.paket_biaya_id)return;void db.from('paket_biaya_pmb').select('*').eq('konfigurasi_id',pendaftaran.konfigurasi_id).eq('kode_prodi',pendaftaran.kode_prodi).then(({data,error})=>{if(error)setGalat(error.message);else setPaket(data??[])})},[db,pendaftaran.konfigurasi_id,pendaftaran.kode_prodi,pendaftaran.paket_biaya_id]);
 const [tarif,setTarif]=useState('');
 if(!pendaftaran.paket_biaya_id)return null;
 const asal=paket.find(p=>p.id===pendaftaran.paket_biaya_id);
 const ulang=pendaftaran.rincian_biaya.verifikasi_tarif_kip==='menunggu';
 const gagalKip=asal?.kelompok==='kip'&&hasil==='tidak_lolos';
 async function aksi(fn:()=>Promise<void>){setSibuk(true);setGalat('');setPesan('');try{await fn();setCatatan('');await selesai();setPesan('Perubahan tersimpan.')}catch(e){setGalat(e instanceof Error?e.message:String(e))}finally{setSibuk(false)}}
 return <div className="paket-proses"><h3>Proses paket: {pendaftaran.rincian_biaya.nama_paket}</h3><p>Hasil pembiayaan: <b>{pendaftaran.hasil_pembiayaan}</b>. {pendaftaran.rincian_biaya.menunggu_asesmen?'Asesmen SKS belum ditetapkan.':''}</p>{galat&&<p className="v2-error">{galat}</p>}{pesan&&<p className="v2-success">{pesan}</p>}
 {pendaftaran.rincian_biaya.jalur==='rpl'&&<div className="v2-toolbar"><label>SKS Anvullen hasil asesmen<input type="number" min="0" max="60" value={sks} onChange={e=>setSks(Number(e.target.value))}/></label><label>Catatan asesmen<input value={catatan} onChange={e=>setCatatan(e.target.value)}/></label><button disabled={sibuk||catatan.trim().length<5} onClick={()=>void aksi(async()=>{const {error}=await db.rpc('tetapkan_sks_anvullen',{p_pendaftaran:pendaftaran.id,p_sks:sks,p_catatan:catatan});if(error)throw Error(error.message)})}>Simpan asesmen</button></div>}
 {ulang&&<section><h4>KIP tidak lolos · Verifikasi tarif</h4>{admin?<div className="v2-toolbar"><label>Tarif setelah verifikasi<select value={tarif} onChange={e=>setTarif(e.target.value)}><option value="">Pilih tarif</option><option value="subsidi">Rp500.000 per bulan</option><option value="normal">Mandiri normal</option></select></label><label>Catatan verifikasi<input value={catatan} onChange={e=>setCatatan(e.target.value)}/></label><button disabled={sibuk||!tarif||catatan.trim().length<5} onClick={()=>void aksi(async()=>{const {error}=await db.rpc('verifikasi_tarif_kip',{p_pendaftaran:pendaftaran.id,p_tarif:tarif,p_catatan:catatan});if(error)throw Error(error.message)})}>Tetapkan tarif</button></div>:<p>Menunggu keputusan tarif oleh admin.</p>}</section>}
 {pendaftaran.hasil_pembiayaan==='menunggu'&&!ulang&&<div className="v2-toolbar"><label>Hasil program<select value={hasil} onChange={e=>{setHasil(e.target.value);setTujuan('')}}><option value="">Pilih hasil</option><option value="lolos">Lolos</option><option value="tidak_lolos">Tidak lolos</option></select></label>{!gagalKip&&<label>Paket hasil<select value={tujuan} onChange={e=>setTujuan(e.target.value)}><option value="">Pilih paket yang berlaku</option>{paket.filter(p=>p.program===asal?.program&&p.hasil===hasil&&p.aktif).map(p=><option key={p.id} value={p.id}>{p.nama}</option>)}</select></label>}<label>Catatan hasil<input value={catatan} onChange={e=>setCatatan(e.target.value)}/></label><button disabled={sibuk||!asal||!gagalKip&&!tujuan||catatan.trim().length<5} onClick={()=>void aksi(async()=>{const {error}=await db.rpc('tetapkan_hasil_paket',{p_pendaftaran:pendaftaran.id,p_hasil:hasil,p_paket_tujuan:gagalKip?null:tujuan,p_catatan:catatan});if(error)throw Error(error.message)})}>Tetapkan hasil</button></div>}
 {pendaftaran.status==='diterima'&&pendaftaran.hasil_pembiayaan!=='menunggu'&&pendaftaran.rincian_biaya.biaya_berkala>0&&pendaftaran.rincian_biaya.satuan_berkala!=='sekali'&&<button disabled={sibuk} onClick={()=>void aksi(async()=>{const {error}=await db.rpc('terbitkan_tagihan_berkala_paket',{p_pendaftaran:pendaftaran.id});if(error)throw Error(error.message)})}>Terbitkan tagihan periode berikutnya</button>}
 </div>
}
