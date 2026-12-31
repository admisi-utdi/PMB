'use client';
import {useToast} from './Toast';
import {LabelIsian} from './LabelIsian';
import {useOrbitBusy} from '@/components/OrbitDot';
import {useEffect,useMemo,useState} from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import {tujuanPortal} from '@/lib/tujuan-portal';
import {createPmbClient} from '@/lib/supabase';
import {formatNominal} from './InputRupiah';
import {KELAS_PMB,deskripsiKelasPmb,labelKelasPmb} from '@/lib/kelas-pmb';
import type {Paket} from './PengaturanPaket';
import {FormulirAwal} from './FormulirAwal';
import type {AkunPendaftaranAdmin} from '@/lib/pendaftaran-admin';
import {PilihanDasarSeleksi} from './PilihanDasarSeleksi';
import {seleksiTerbuka} from '@/lib/pilihan-pendaftaran';
import {scholarshipOutcomes} from '@/lib/landing-scholarships';

import {RincianPaket,type Quote} from './PackageDetails';
export {RincianPaket,type Quote} from './PackageDetails';
const AksiTidakLolosKip=dynamic(()=>import('./TidakLolosKip').then(m=>m.AksiTidakLolosKip));
const rp=(n:number|null|undefined)=>n==null?'Menunggu asesmen':'Rp'+formatNominal(n);
const hasilLabel:Record<string,string>={langsung:'Langsung berlaku',menunggu:'Menunggu hasil',lolos:'Jika lolos',tidak_lolos:'Jika tidak lolos'};
const labelPaket=(p:Paket)=>p.jalur==='rpl'
 ? `${p.kategori_rpl==='internal'?'Dari UTDI':'Luar UTDI'} · Kelas ${labelKelasPmb(p.kelas)} · SPP ${rp(p.biaya_berkala)}/${p.satuan_berkala}`
 : p.nama;

export function PaketPendaftaran({konfigurasi,prodi,halaman,peran,akun,selesai,kelompok,pilihan,pendaftaranAdmin}:{pendaftaranAdmin?:AkunPendaftaranAdmin;konfigurasi:{id:string;status:string;tahun_akademik_mulai:number};prodi:{kode:string;nama:string;jenjang:string}[];halaman:'publik'|'calon';peran:string;akun:string;selesai:(pesan?:string,id?:string)=>Promise<void>;kelompok?:string;pilihan?:{kode:string;kelas:'reguler'|'karyawan'|null;paketId:string[];metodeTutup:string[];prodiKip:string[]}}){
 const db=useMemo(()=>createPmbClient(),[]);const [paket,setPaket]=useState<Paket[]>([]),[gelombang,setGelombang]=useState<string|null>(null),[kode,setKode]=useState(pilihan?.kode??''),[kodeProdi2,setKodeProdi2]=useState(''),[asalRpl,setAsalRpl]=useState(''),[kelasRpl,setKelasRpl]=useState(pilihan?pilihan.kelas??'reguler':''),[dasarSeleksi,setDasarSeleksi]=useState(''),[opsiSeleksi,setOpsiSeleksi]=useState<string[]>([]),[paketId,setPaketId]=useState(''),[harga,setHarga]=useState<Quote|null>(null),[skenario,setSkenario]=useState<Quote[]>([]),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 useEffect(()=>{let aktif=true;void Promise.all([db.from('paket_biaya_pmb').select('*').eq('konfigurasi_id',konfigurasi.id).eq('aktif',true).order('nama'),db.rpc('gelombang_aktif_pmb',{p_konfigurasi:konfigurasi.id})]).then(([p,g])=>{if(!aktif)return;if(p.error||g.error){setGalat(p.error?.message??g.error?.message??'Gagal memuat paket');return}setPaket(p.data??[]);setGelombang(g.data??null)});return()=>{aktif=false}},[db,konfigurasi.id]);
 useEffect(()=>{if(kelompok!=='kip'||!kode||!gelombang)return;const cocok=paket.filter(p=>p.kode_prodi===kode&&p.kelompok==='kip'&&(!pilihan||pilihan.paketId.includes(p.id))&&(p.gelombang_id===null||p.gelombang_id===gelombang)&&p.hasil==='menunggu');setPaketId(cocok.length===1?cocok[0].id:'');},[kelompok,kode,gelombang,paket,pilihan]);
 const kip=kelompok==='kip'||paket.some(p=>p.id===paketId&&p.kelompok==='kip');
 useEffect(()=>{if(kip||!kode||prodi.find(p=>p.kode===kode)?.jenjang!=='S1'){setOpsiSeleksi([]);setDasarSeleksi('');return}let aktif=true;void db.from('pengaturan_prodi').select('seleksi').eq('konfigurasi_id',konfigurasi.id).eq('kode_prodi',kode).maybeSingle().then(({data,error})=>{if(!aktif)return;if(error){setGalat(error.message);return}const opsi=((data?.seleksi??[]) as string[]).filter(s=>!pilihan?.metodeTutup.includes(s));setOpsiSeleksi(opsi);setDasarSeleksi(seleksiTerbuka(opsi)[0]??'')});return()=>{aktif=false}},[db,konfigurasi.id,kode,prodi,pilihan,kip]);
 useEffect(()=>{
  setHarga(null);setSkenario([]);if(!paketId)return;
  let aktif=true;
  const p=paket.find(x=>x.id===paketId);
  void db.rpc('hitung_paket_biaya_pmb',{p_paket:paketId,p_sks:null}).then(async r=>{
   if(!aktif)return;
   if(r.error){setGalat(r.error.message);return}
   setHarga(r.data);
   if(p?.hasil==='menunggu'){
    const opsi=p.kelompok==='kip'?scholarshipOutcomes(paket,p,gelombang)
     :paket.filter(x=>x.program===p.program&&x.kode_prodi===p.kode_prodi&&['lolos','tidak_lolos'].includes(x.hasil));
    const hasil=await Promise.all(opsi.map(x=>db.rpc('hitung_paket_biaya_pmb',{p_paket:x.id,p_sks:null})));
    if(aktif)setSkenario(hasil.flatMap(x=>x.data?[x.data]:[]));
   }
  });
  return()=>{aktif=false};
 },[db,paketId,paket,gelombang]);
 const tersedia=paket.filter(p=>p.kode_prodi===kode&&(!kelompok||p.kelompok===kelompok)&&(!pilihan||pilihan.paketId.includes(p.id))&&(p.gelombang_id===null||p.gelombang_id===gelombang)&&['langsung','menunggu'].includes(p.hasil));
 const rpl=pilihan?paket.some(p=>pilihan.paketId.includes(p.id)&&p.jalur==='rpl'):kelompok==='rpl';
 const perluDasarSeleksi=prodi.find(p=>p.kode===kode)?.jenjang==='S1'&&!rpl&&!kip;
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
  <RincianPaket harga={harga}/>
  {skenario.length>0&&<div className="paket-skenario"><h3>Kemungkinan setelah hasil keluar</h3>{skenario.map(s=><p key={s.paket_id}>
   <b>{hasilLabel[s.hasil]??s.hasil}</b> · {s.kelompok!=='kip'?<>IPI {rp(s.ipi_awal)} sekali, biaya {rp(s.biaya_berkala)}/{s.satuan_berkala}.</>
    :s.hasil==='lolos'?'Biaya kuliah Rp0.':<>Jika subsidi disetujui, SPP {rp(s.biaya_berkala)} per {s.satuan_berkala}.
     {s.tagihan_pertama!=null&&<> Tagihan pertama <strong>{rp(s.tagihan_pertama)}</strong>
      {s.bulan_awal!=null&&<> (SPP {s.bulan_awal} bulan{s.ipi_awal>0&&<> + IPI {rp(s.ipi_awal)}</>}{s.kemahasiswaan>0&&<> + dana kemahasiswaan {rp(s.kemahasiswaan)}</>})</>}.</>}
    </>}
  </p>)}</div>}
 </>;
 return <section className="v2-panel paket-publik" id="paket-pmb"><div className="paket-admin-heading"><div><span className="paket-eyebrow">JALUR, KELAS & PEMBIAYAAN</span><h2>{kelompok?({'mandiri':'Mandiri','rpl':'RPL','karyawan':'Kelas Karyawan','kip':'KIP Kuliah','kerjasama':'Kerja sama'} as Record<string,string>)[kelompok]:'RPL, Karyawan, kerja sama, dan KIP'}</h2><p>{kelompok==='kip'?'Pilih program studi untuk melihat biaya dan persyaratan KIP Kuliah.':kelompok==='rpl'?'Pilih asal pendidikan untuk melihat biaya dan syarat RPL.':'Periksa biaya dan persyaratan pilihanmu.'}</p>{kelompok==='kip'&&<div className="paket-kip-info"><strong>Siapa yang dapat mendaftar?</strong><span><strong>Wajib mengunggah bukti Desil DTSEN; Desil 5–6 diperiksa Admisi.</strong> KIP Kuliah ditujukan bagi lulusan SMA/SMK/MA sederajat tahun {konfigurasi.tahun_akademik_mulai}, {konfigurasi.tahun_akademik_mulai-1}, atau {konfigurasi.tahun_akademik_mulai-2}.</span><span>Jika dinyatakan lolos, pembiayaan mencakup IPI, SPP, dan SKS hingga maksimal 4 tahun sesuai ketentuan KIP Kuliah.</span></div>}</div></div>{galat&&<div className="v2-error" role="alert">{galat}</div>}{pesan&&<div className="v2-success">{pesan}</div>}{!gelombang&&<p>Belum ada gelombang aktif untuk paket ini.</p>}
 <div className="v2-form">
  {!pilihan&&<LabelIsian petunjuk="Jurusan utama yang ingin kamu ambil di UTDI.">{kelompok==='kip'?'Program studi pilihan 1':'Program studi'}
   <select value={kode} onChange={e=>{setKode(e.target.value);setPaketId('');setAsalRpl('');setKelasRpl(prodi.find(p=>p.kode===e.target.value)?.jenjang==='S2'?'reguler':'');if(e.target.value===kodeProdi2)setKodeProdi2('')}}>
    <option value="">Pilih prodi</option>
    {prodi.filter(p=>paket.some(x=>x.kode_prodi===p.kode&&(!kelompok||x.kelompok===kelompok)&&x.aktif&&(x.gelombang_id===null||x.gelombang_id===gelombang)&&['langsung','menunggu'].includes(x.hasil))).map(p=><option key={p.kode} value={p.kode}>{p.jenjang} {p.nama}</option>)}
   </select>
  </LabelIsian>}
  {kelompok==='kip'?<><LabelIsian petunjuk="Jurusan alternatif KIP, berbeda dari pilihan pertama.">Program studi pilihan 2 <span className="signup-wajib">*</span>
   <select value={kodeProdi2} onChange={e=>setKodeProdi2(e.target.value)} disabled={!kode}><option value="">Pilih prodi kedua</option>{prodi.filter(p=>p.kode!==kode&&(!pilihan||pilihan.prodiKip.includes(p.kode))&&paket.some(x=>x.kode_prodi===p.kode&&x.kelompok==='kip'&&x.hasil==='menunggu'&&x.aktif&&(x.gelombang_id===null||x.gelombang_id===gelombang))).map(p=><option key={p.kode} value={p.kode}>{p.jenjang} {p.nama}</option>)}</select>
  </LabelIsian>{tersedia.length>1&&<LabelIsian petunjuk="Paket pengajuan KIP; hasil dan biaya mengikuti verifikasi.">Pilihan KIP<select value={paketId} onChange={e=>setPaketId(e.target.value)}><option value="">Pilih biaya KIP</option>{tersedia.map(p=><option key={p.id} value={p.id}>{labelPaket(p)}</option>)}</select></LabelIsian>}</>:kelompok==='rpl'?<>
   <LabelIsian petunjuk="Pilih asal kampus sebelumnya: UTDI atau Luar UTDI.">Asal pendidikan
    <select value={asalRpl} disabled={!kode||!gelombang} onChange={e=>{setAsalRpl(e.target.value);if(!pilihan)setKelasRpl(prodi.find(p=>p.kode===kode)?.jenjang==='S2'?'reguler':'');setPaketId('')}}>
     <option value="">Pilih asal pendidikan</option>
     <option value="internal" disabled={!asalTersedia.includes('internal')}>Dari UTDI</option>
     <option value="eksternal" disabled={!asalTersedia.includes('eksternal')}>Luar UTDI</option>
    </select>
   </LabelIsian>
   {!pilihan&&prodi.find(p=>p.kode===kode)?.jenjang==='S1'&&<LabelIsian petunjuk="Pagi/Reguler atau Karyawan (malam), sesuai kelas yang dibuka.">Kelas kuliah
    <select value={kelasRpl} disabled={!asalRpl} onChange={e=>{setKelasRpl(e.target.value);setPaketId('')}}><option value="">Pilih kelas</option><option value="reguler" disabled={!kelasTersedia.includes('reguler')}>{KELAS_PMB.reguler}</option><option value="karyawan" disabled={!kelasTersedia.includes('karyawan')}>{KELAS_PMB.karyawan}</option></select>
   </LabelIsian>}
   <p className="v2-note">{prodi.find(p=>p.kode===kode)?.jenjang==='S2'?'S2 tidak memakai pilihan kelas.':`${kelasRpl?deskripsiKelasPmb(kelasRpl)+' ':''}RPL tanpa IPI. Skema pembayaran dan jumlah bulan pada tagihan awal mengikuti paket yang dipilih.`}</p>
   {pilihanRpl.length>1&&<LabelIsian petunjuk="Pilih Bulanan, Semesteran, atau Sekaligus sesuai paket yang tersedia.">Pilihan biaya
    <select value={paketId} onChange={e=>setPaketId(e.target.value)}><option value="">Pilih biaya RPL</option>{pilihanRpl.map(p=><option key={p.id} value={p.id}>{labelPaket(p)}</option>)}</select>
   </LabelIsian>}
  </>:pilihan&&tersedia.length===1?null:<LabelIsian petunjuk="Pilih paket, lalu periksa biaya pada simulasi.">Paket biaya
   <select value={paketId} disabled={!kode||!gelombang} onChange={e=>setPaketId(e.target.value)}><option value="">Pilih program</option>{tersedia.map(p=><option key={p.id} value={p.id}>{labelPaket(p)}</option>)}</select>
  </LabelIsian>}
 </div>
 {perluDasarSeleksi&&<div className="v2-form"><PilihanDasarSeleksi opsi={opsiSeleksi} nilai={dasarSeleksi} ubah={setDasarSeleksi}/></div>}
 {kelompok==='rpl'&&kode&&asalRpl&&kelasRpl&&!kelasTersedia.some(k=>k===kelasRpl)&&<p className="v2-note">RPL untuk pilihan ini belum dibuka. Admin dapat menambahkannya pada Pengaturan PMB → Paket Jalur.</p>}
 {kelompok==='karyawan'&&<p className="v2-note">Kelas Karyawan berarti kuliah malam dan memerlukan surat keterangan kerja. Ketersediaan prodi mengikuti Matriks yang dibuka admin. Untuk RPL S1, pilih jalur RPL lalu tentukan asal pendidikan dan kelas.</p>}

 {harga&&<>
 {halaman==='calon'&&(peran==='calon'||!!pendaftaranAdmin)?(perluDasarSeleksi&&!dasarSeleksi?<p className="v2-note">{seleksiTerbuka(opsiSeleksi).length?'Pilih dasar seleksi untuk melanjutkan.':'Pendaftaran tersedia setelah dasar seleksi dibuka.'}</p>:<FormulirAwal simulasi={simulasi} pendaftaranAdmin={pendaftaranAdmin} key={`${kode}:${paketId}:${dasarSeleksi}`} konfigurasiId={konfigurasi.id} kodeProdi={kode} kodeProdi2={kelompok==='kip'?kodeProdi2:undefined} kelompok={kelompok} jenjang={prodi.find(p=>p.kode===kode)?.jenjang??'S1'} jalur={paket.find(p=>p.id===paketId)?.jalur??'non_rpl'} dasarSeleksi={perluDasarSeleksi?dasarSeleksi:undefined} paketId={paketId} harga={harga} selesai={selesai}/>):<>{simulasi}<Link className="v2-primary" href={akun?tujuanPortal(peran):'/masuk'}>{akun?'Buka akun saya':'Masuk untuk mendaftar'}</Link></>}</>}
 </section>
}

export function ProsesPaket({pendaftaran,selesai,admin}:{admin:boolean;pendaftaran:{id:string;nama:string;nomor:string;mundur_pada?:string|null;status:string;konfigurasi_id:string;kode_prodi:string;paket_biaya_id:string|null;hasil_pembiayaan:string;sks_anvullen:number|null;rincian_biaya:Quote};selesai:()=>Promise<void>}){
 const toast=useToast();
 const db=useMemo(()=>createPmbClient(),[]);const [paket,setPaket]=useState<Paket[]>([]),[sks,setSks]=useState<number>(pendaftaran.sks_anvullen??0),[hasil,setHasil]=useState(''),[tujuan,setTujuan]=useState(''),[catatan,setCatatan]=useState(''),[sibuk,setSibuk]=useOrbitBusy('Menyimpan pilihan paket…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 const prodiTarif=pendaftaran.rincian_biaya.kelompok==='kip'&&pendaftaran.rincian_biaya.prodi_tarif_kip||pendaftaran.kode_prodi;
 useEffect(()=>{if(!pendaftaran.paket_biaya_id)return;void db.from('paket_biaya_pmb').select('*').eq('konfigurasi_id',pendaftaran.konfigurasi_id).eq('kode_prodi',prodiTarif).then(({data,error})=>{if(error)setGalat(error.message);else setPaket(data??[])})},[db,pendaftaran.konfigurasi_id,prodiTarif,pendaftaran.paket_biaya_id]);
 if(!pendaftaran.paket_biaya_id)return null;
 const asal=paket.find(p=>p.id===pendaftaran.paket_biaya_id);
 const ulang=pendaftaran.rincian_biaya.verifikasi_tarif_kip==='menunggu';
 async function aksi(fn:()=>Promise<void>){setSibuk(true);setGalat('');setPesan('');try{await fn();setCatatan('');await selesai();toast('sukses','Perubahan paket tersimpan.');setPesan('Perubahan tersimpan.')}catch(e){setGalat(e instanceof Error?e.message:String(e))}finally{setSibuk(false)}}
 return <div className="paket-proses"><h3>Proses paket: {pendaftaran.rincian_biaya.nama_paket}</h3><p>Hasil pembiayaan: <b>{ulang?'Menunggu verifikasi tarif':pendaftaran.hasil_pembiayaan.replaceAll('_',' ')}</b>. {pendaftaran.rincian_biaya.menunggu_asesmen?'Asesmen SKS belum ditetapkan.':''}</p>{galat&&<p className="v2-error">{galat}</p>}{pesan&&<p className="v2-success">{pesan}</p>}
 {prodiTarif!==pendaftaran.kode_prodi&&<p className="v2-note">Prodi PMB sudah disesuaikan ke {pendaftaran.kode_prodi}. Tarif KIP tetap mengikuti paket asal ({prodiTarif}).</p>}
 {pendaftaran.rincian_biaya.jalur==='rpl'&&<div className="v2-toolbar"><label>SKS Anvullen hasil asesmen<input type="number" min="0" max="60" value={sks} onChange={e=>setSks(Number(e.target.value))}/></label><label>Catatan asesmen<input value={catatan} onChange={e=>setCatatan(e.target.value)}/></label><button disabled={sibuk||catatan.trim().length<5} onClick={()=>void aksi(async()=>{const {error}=await db.rpc('tetapkan_sks_anvullen',{p_pendaftaran:pendaftaran.id,p_sks:sks,p_catatan:catatan});if(error)throw Error(error.message)})}>Simpan asesmen</button></div>}
 {pendaftaran.hasil_pembiayaan==='menunggu'&&asal?.kelompok==='kip'&&!pendaftaran.mundur_pada&&
   <div className="v2-toolbar">
     {!ulang&&admin&&<Link href="/admin/kip">Penetapan penerima di Kelola KIP</Link>}
     <AksiTidakLolosKip db={db} edit diblokir={sibuk} calon={{
       id:pendaftaran.id,nomor:pendaftaran.nomor,nama:pendaftaran.nama,status_pmb:pendaftaran.status,
       hasil_pembiayaan:pendaftaran.hasil_pembiayaan,verifikasi_tarif_kip:pendaftaran.rincian_biaya.verifikasi_tarif_kip
     }} selesai={pesan=>{
       toast('sukses','Keputusan seleksi KIP disimpan.');
       setPesan(pesan);setGalat('');
       void selesai().catch(()=>setGalat('Keputusan tersimpan. Muat ulang untuk melihat status terbaru.'));
     }}/>
   </div>}
 {pendaftaran.hasil_pembiayaan==='menunggu'&&asal&&asal.kelompok!=='kip'&&<div className="v2-toolbar"><label>Hasil program<select value={hasil} onChange={e=>{setHasil(e.target.value);setTujuan('')}}><option value="">Pilih hasil</option><option value="lolos">Lolos</option><option value="tidak_lolos">Tidak lolos</option></select></label><label>Paket hasil<select value={tujuan} onChange={e=>setTujuan(e.target.value)}><option value="">Pilih paket yang berlaku</option>{paket.filter(p=>p.program===asal?.program&&p.hasil===hasil&&p.aktif).map(p=><option key={p.id} value={p.id}>{p.nama}</option>)}</select></label><label>Catatan hasil<input value={catatan} onChange={e=>setCatatan(e.target.value)}/></label><button disabled={sibuk||!tujuan||catatan.trim().length<5} onClick={()=>void aksi(async()=>{const {error}=await db.rpc('tetapkan_hasil_paket',{p_pendaftaran:pendaftaran.id,p_hasil:hasil,p_paket_tujuan:tujuan,p_catatan:catatan});if(error)throw Error(error.message)})}>Tetapkan hasil</button></div>}
 </div>
}
