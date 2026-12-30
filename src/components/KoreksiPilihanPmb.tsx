'use client';
import {useToast} from './Toast';

import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {useOrbitBusy} from './OrbitDot';
import {ConfirmDialog} from './ConfirmDialog';
import {labelKelasPmb} from '@/lib/kelas-pmb';
import {labelJalurPmb,labelMetodeSeleksi} from '@/lib/pilihan-pendaftaran';
import styles from './KoreksiPilihanPmb.module.css';

type Jalur='non_rpl'|'rpl';
type Kelas='reguler'|'karyawan';
const daftarKelas:Kelas[]=['reguler','karyawan'];
type Calon={id:string;nama:string;telepon:string;asal_sekolah:string;kode_prodi:string;dasar_seleksi:string;cara_kuliah:string;paket_biaya_id:string|null;konfigurasi_id:string;status:string;klaim_biaya_s2?:string|null;rincian_biaya?:unknown;sks_anvullen?:number|null};
type Prodi={kode:string;nama:string;jenjang:string};
type Tarif={kode_prodi:string;dibuka:boolean;seleksi:string[];cara_kuliah:string[]};
type Paket={id:string;kode_prodi:string;nama:string;kelompok:string;jalur:Jalur;kelas:Kelas;cara_kuliah:string;kategori_rpl:string|null;gelombang_id:string|null;hasil:string;aktif:boolean;ipi_saat_daftar:boolean;pembayar:string;tunggu_hasil:boolean;sumber_pembiayaan:string;satuan_berkala:string};
type Syarat={jenis:string;nama:string;wajib:boolean};
type Pemeriksaan={id:string;syarat:Syarat[];biayaDaftar?:number;tagihanAwal?:number;galat?:string};

const uang=new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0});

export function KoreksiPilihanPmb({calon,prodi,berkasTersedia,admin,kipDitetapkan,selesai}:{calon:Calon;prodi:Prodi[];berkasTersedia:string[];admin:boolean;kipDitetapkan:boolean;selesai:()=>Promise<void>}){
 const toast=useToast();
 const db=useMemo(()=>createPmbClient(),[]);
 const [terbuka,setTerbuka]=useState(false),[gelombangAktif,setGelombangAktif]=useState<string|null>(null);
 const [tarif,setTarif]=useState<Tarif[]>([]),[paket,setPaket]=useState<Paket[]>([]),[siap,setSiap]=useState(false);
 const [kode,setKode]=useState(calon.kode_prodi),[seleksi,setSeleksi]=useState(calon.dasar_seleksi),[kuliah,setKuliah]=useState(calon.cara_kuliah);
 const [paketId,setPaketId]=useState(calon.paket_biaya_id??''),[jalurPilihan,setJalurPilihan]=useState<Jalur>(),[alasan,setAlasan]=useState('');
 const [kelasPilihan,setKelasPilihan]=useState<Kelas>();
 const [nama,setNama]=useState(calon.nama),[telepon,setTelepon]=useState(calon.telepon),[sekolah,setSekolah]=useState(calon.asal_sekolah);
 const [konfirmasi,setKonfirmasi]=useState(false),[sibuk,setSibuk]=useOrbitBusy('Menyimpan koreksi pilihan…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 const [pemeriksaan,setPemeriksaan]=useState<Pemeriksaan|null>(null),[validasiBerkas,setValidasiBerkas]=useState(false);

 const setelahDiterima=calon.status==='diterima';
 const [pratinjau,setPratinjau]=useState<{sidik:string;berubah_pilihan:boolean;tersedia:number;dialihkan:number;kekurangan:number;kelebihan:number;nim_lama?:string;nim_baru?:string;tagihan_sebelumnya?:{jenis:string;nominal:number}[];tagihan:{jenis:string;nominal:number;kredit_pengalihan:number;status:string}[]}|null>(null),[setujuPengalihan,setSetujuPengalihan]=useState(false),[sksKoreksi,setSksKoreksi]=useState('');
 const awal=prodi.find(p=>p.kode===calon.kode_prodi);
 const paketAwal=paket.find(p=>p.id===calon.paket_biaya_id);
 const hargaLama=(calon.rincian_biaya??{}) as {kelompok?:string;jalur?:string;kelas?:Kelas;kategori_rpl?:string;biaya_daftar?:number};
 const kelompokAwal=paketAwal?.kelompok??hargaLama.kelompok??'reguler';
 const jalurAwal:Jalur=(paketAwal?.jalur??hargaLama.jalur)==='rpl'?'rpl':'non_rpl';
 const jalur=jalurPilihan??jalurAwal;
 const bisaPindah=!kipDitetapkan&&admin&&(awal?.jenjang==='S1'||setelahDiterima&&awal?.jenjang==='S2')&&['reguler','karyawan','rpl'].includes(kelompokAwal);
 const pindah=jalur!==jalurAwal;
 const kelasAwal=paketAwal?.kelas??hargaLama.kelas??'reguler';
 const kelas=kelasPilihan??kelasAwal;
 const pindahKelas=bisaPindah&&kelas!==kelasAwal;
 const ubahJalurKelas=pindah||pindahKelas;
 const tarifTujuan=tarif.find(t=>t.kode_prodi===kode);
 const paketTujuan=paket.find(p=>p.id===paketId&&p.kode_prodi===kode);
 const targetLangsung=(p:Paket)=>p.aktif&&p.jalur===jalur&&['rpl','karyawan'].includes(p.kelompok)
  &&p.hasil==='langsung'&&!p.tunggu_hasil&&!p.ipi_saat_daftar&&p.pembayar==='calon'
  &&(!p.gelombang_id||p.gelombang_id===gelombangAktif);
 const cocokAsal=(p:Paket)=>pindah||p.jalur!=='rpl'||p.kelas===kelasAwal||
  p.kategori_rpl===(paketAwal?.kategori_rpl??hargaLama.kategori_rpl);
 const kandidatPaket=paket.filter(p=>p.aktif&&prodi.some(x=>x.kode===p.kode_prodi&&x.jenjang===awal?.jenjang)
  && (bisaPindah?p.kode_prodi===kode&&p.kelas===kelas&&targetLangsung(p)&&cocokAsal(p)
   :p.jalur===jalurAwal&&p.kelompok===kelompokAwal&&p.kelas===kelasAwal));
 const kandidatProdi=prodi.filter(p=>p.jenjang===awal?.jenjang&&tarif.some(t=>t.kode_prodi===p.kode&&t.dibuka));
 const kandidatProdiTujuan=prodi.filter(p=>p.jenjang===awal?.jenjang&&(
  jalur==='non_rpl'&&kandidatProdi.some(t=>t.kode===p.kode)
  ||paket.some(x=>x.kode_prodi===p.kode&&targetLangsung(x)&&cocokAsal(x))
 ));
 const opsiKelas=daftarKelas.filter(k=>(
  k==='reguler'&&jalur==='non_rpl'&&!!tarifTujuan?.dibuka
 )||paket.some(p=>p.kode_prodi===kode&&p.kelas===k&&targetLangsung(p)&&cocokAsal(p)));
 const perluPaket=bisaPindah?(jalur==='rpl'||kelas==='karyawan'):!!calon.paket_biaya_id;
 const tanpaPaket=bisaPindah&&jalur==='non_rpl'&&kelas==='reguler';
 const seleksiTujuan=jalur==='rpl'?'asesmen_rpl':awal?.jenjang==='S2'?(paketId?'paket_khusus':'seleksi_s2'):seleksi;
 const kuliahTujuan=paketTujuan?.cara_kuliah??kuliah;
 const pilihanBerubah=ubahJalurKelas||kode!==calon.kode_prodi||seleksi!==calon.dasar_seleksi||kuliah!==calon.cara_kuliah||paketId!==(calon.paket_biaya_id??'');
 const pilihanSiap=(!kipDitetapkan||!pilihanBerubah)&&!!kode&&(!perluPaket||!!paketId)&&(!ubahJalurKelas||jalur==='rpl'||!!seleksi)
  &&(!tanpaPaket||!pilihanBerubah||!!tarifTujuan?.dibuka)
  &&(!bisaPindah||!pilihanBerubah||opsiKelas.includes(kelas));
 const sksTujuan=setelahDiterima&&sksKoreksi!==''?Number(sksKoreksi):pindah||kode!==calon.kode_prodi?null:calon.sks_anvullen??null;
 const kunciPilihan=[kode,paketId,seleksiTujuan,calon.konfigurasi_id,calon.klaim_biaya_s2??'',ubahJalurKelas,kelas,sksTujuan].join('|');
 const hasil=pemeriksaan?.id===kunciPilihan?pemeriksaan:null;
 const syaratMuat=terbuka&&pilihanBerubah&&pilihanSiap&&!hasil;
 const berkasKurang=hasil?.syarat.filter(s=>s.wajib&&!berkasTersedia.includes(s.jenis))??[];
 const perluSeleksi=jalur==='non_rpl'&&awal?.jenjang!=='S2'&&(bisaPindah||!calon.paket_biaya_id);

 useEffect(()=>{
  if(!terbuka)return;
  let hidup=true;
  void Promise.all([
   db.from('pengaturan_prodi').select('kode_prodi,dibuka,seleksi,cara_kuliah').eq('konfigurasi_id',calon.konfigurasi_id),
   db.from('paket_biaya_pmb').select('id,kode_prodi,nama,kelompok,jalur,kelas,cara_kuliah,kategori_rpl,gelombang_id,hasil,aktif,ipi_saat_daftar,pembayar,tunggu_hasil,sumber_pembiayaan,satuan_berkala').eq('konfigurasi_id',calon.konfigurasi_id),
   db.rpc('gelombang_aktif_pmb',{p_konfigurasi:calon.konfigurasi_id})
  ]).then(([t,p,g])=>{
   if(!hidup)return;
   if(t.error||p.error||g.error)setGalat('Pilihan pendaftaran belum dapat dibaca.');
   else{setTarif((t.data??[]) as Tarif[]);setPaket((p.data??[]) as Paket[]);setGelombangAktif(g.data??null);setSiap(true)}
  });
  return()=>{hidup=false};
 },[db,calon.konfigurasi_id,terbuka]);

 useEffect(()=>{
  if(!terbuka||!pilihanSiap||!pilihanBerubah)return;
  let hidup=true;
  const syarat=db.rpc('persyaratan_untuk_pilihan_klaim',{p_konfigurasi:calon.konfigurasi_id,p_prodi:kode,
   p_paket:paketId||null,p_seleksi:seleksiTujuan,p_klaim_s2:calon.klaim_biaya_s2??'umum'});
  const biaya=ubahJalurKelas?(paketId?db.rpc('hitung_paket_biaya_pmb',{p_paket:paketId,p_sks:sksTujuan}):
   db.rpc('hitung_biaya_pmb',{p_konfigurasi:calon.konfigurasi_id,p_prodi:kode})):null;
  void Promise.all([syarat,biaya]).then(([s,b])=>{
   if(!hidup)return;
   const nominal=b?.data?.biaya_daftar;
   const galat=s.error?'Persyaratan tujuan belum dapat diperiksa.':
    ubahJalurKelas&&(b?.error||typeof nominal!=='number')?'Biaya tujuan belum dapat dihitung.':undefined;
   setPemeriksaan({id:kunciPilihan,syarat:(s.data??[]) as Syarat[],biayaDaftar:nominal,tagihanAwal:b?.data?.tagihan_pertama??undefined,galat});
  });
  return()=>{hidup=false};
 },[db,terbuka,pilihanSiap,pilihanBerubah,ubahJalurKelas,paketId,kode,seleksiTujuan,kunciPilihan,sksTujuan,calon.konfigurasi_id,calon.klaim_biaya_s2]);

 useEffect(()=>{setPratinjau(null);setSetujuPengalihan(false)},[kode,seleksi,kuliah,paketId,jalurPilihan,kelasPilihan,nama,telepon,sekolah,alasan,validasiBerkas,sksKoreksi]);
 function buka(){
  setKode(calon.kode_prodi);setSeleksi(calon.dasar_seleksi);setKuliah(calon.cara_kuliah);
  setPaketId(calon.paket_biaya_id??'');setJalurPilihan(undefined);setKelasPilihan(undefined);setAlasan('');
  setNama(calon.nama);setTelepon(calon.telepon);setSekolah(calon.asal_sekolah);
  setPemeriksaan(null);setValidasiBerkas(false);setGalat('');setPesan('');setSiap(false);setTerbuka(true);
 }
 function pilihJalur(value:Jalur){
  setJalurPilihan(value);setKelasPilihan(value===jalurAwal?undefined:'reguler');setValidasiBerkas(false);
  setKode(calon.kode_prodi);setPaketId(value===jalurAwal?calon.paket_biaya_id??'':'');
  const t=tarif.find(row=>row.kode_prodi===calon.kode_prodi);
  setSeleksi(value===jalurAwal?calon.dasar_seleksi:t?.seleksi[0]??'');
  setKuliah(value===jalurAwal?calon.cara_kuliah:t?.cara_kuliah[0]??'');
 }
 function pilihProdi(value:string){
  const t=tarif.find(row=>row.kode_prodi===value);
  setKode(value);setSeleksi(t?.seleksi[0]??'');setKuliah(t?.cara_kuliah[0]??'');
  setPaketId('');setValidasiBerkas(false);
 }
 function pilihKelas(value:Kelas){
  setKelasPilihan(value);setValidasiBerkas(false);
  const sebelumnya=kode===calon.kode_prodi&&jalur===jalurAwal&&value===kelasAwal;
  const paketKelas=paket.filter(p=>p.kode_prodi===kode&&p.kelas===value&&targetLangsung(p)&&cocokAsal(p));
  setPaketId(sebelumnya?calon.paket_biaya_id??'':paketKelas.length===1?paketKelas[0].id:'');
 }
 function pilihPaket(value:string){
  const p=paket.find(row=>row.id===value);
  setPaketId(value);setValidasiBerkas(false);
  if(p&&!bisaPindah){
   const t=tarif.find(row=>row.kode_prodi===p.kode_prodi);
   if(p.kode_prodi!==kode&&p.jalur==='non_rpl'&&awal?.jenjang==='S1'&&seleksi!=='paket_khusus'){
    setSeleksi(t?.seleksi.includes(seleksi)?seleksi:t?.seleksi[0]??'');
   }
   setKode(p.kode_prodi);setKuliah(p.cara_kuliah);
  }
 }
 function dataKoreksi(){return {p_pendaftaran:calon.id,p_prodi:kode,p_seleksi:pilihanBerubah?seleksiTujuan:calon.dasar_seleksi,p_kuliah:pilihanBerubah?kuliahTujuan:calon.cara_kuliah,p_paket:paketId||null,p_nama:nama.trim(),p_telepon:telepon.trim(),p_sekolah:sekolah.trim(),p_alasan:alasan.trim(),p_ubah_jalur:ubahJalurKelas,p_validasi_berkas:validasiBerkas,p_sks:sksTujuan,p_konfirmasi_pengalihan:setujuPengalihan};}
 async function bukaPratinjau(){setSibuk(true);setGalat('');try{const {data,error}=await db.rpc('koreksi_penerimaan_pmb',{p_data:dataKoreksi(),p_pratinjau:true,p_sidik:null});if(error)throw error;setPratinjau(data);setSetujuPengalihan(false)}catch(e){setGalat(e&&typeof e==='object'&&'message'in e?String(e.message):'Pratinjau belum dapat dibaca.')}finally{setSibuk(false)}}
 async function simpan(){
  setSibuk(true);setGalat('');setPesan('');
  try{
   const data={p_pendaftaran:calon.id,p_prodi:kode,p_seleksi:pilihanBerubah?seleksiTujuan:calon.dasar_seleksi,
    p_kuliah:pilihanBerubah?kuliahTujuan:calon.cara_kuliah,p_paket:paketId||null,
    p_nama:nama.trim(),p_telepon:telepon.trim(),p_sekolah:sekolah.trim(),p_alasan:alasan.trim()};
   if(setelahDiterima){const {error}=await db.rpc('koreksi_penerimaan_pmb',{p_data:dataKoreksi(),p_pratinjau:false,p_sidik:pratinjau?.sidik??null});if(error)throw error;const {data:{session}}=await db.auth.getSession();if(session)void fetch('/api/berkas/rapikan',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({pendaftaran_id:calon.id})}).catch(()=>{});await selesai();setTerbuka(false);setPratinjau(null);toast('sukses','Koreksi penerimaan tersimpan.');setPesan('Koreksi tersimpan. Riwayat pembayaran tetap tersimpan; surat dan bukti NIM diperbarui melalui antrean.');return;}
   const {error}=ubahJalurKelas?await db.rpc('koreksi_jalur_pmb',{...data,p_validasi_berkas:validasiBerkas}):
    await db.rpc('koreksi_pilihan_pmb',data);
   if(error)throw error;
   await selesai();setTerbuka(false);
   toast('sukses','Koreksi pendaftaran tersimpan.');
   setPesan(ubahJalurKelas?'Pilihan pendaftaran dan biaya daftar telah diperbarui. Alasan tersimpan di riwayat.':
    'Data pendaftaran diperbarui dan alasan koreksi tersimpan.');
  }catch(e){
   setGalat(e&&typeof e==='object'&&'message'in e&&typeof e.message==='string'?e.message:'Koreksi belum dapat disimpan.');
  }finally{setSibuk(false);setKonfirmasi(false)}
 }

 if(!['dikirim','diperiksa','diterima'].includes(calon.status)||setelahDiterima&&!admin)return null;
 const jenisPilihan=bisaPindah&&jalur==='rpl'?'Asal pendidikan dan paket RPL':'Paket tujuan';
 const pilihanProdi=bisaPindah?kandidatProdiTujuan:kandidatProdi;
 const paketTampil=bisaPindah?perluPaket:!!calon.paket_biaya_id;
 const sumberPaket=paketTujuan??(!pilihanBerubah?paketAwal:undefined);
 const pembiayaan=sumberPaket?.kelompok==='kip'&&sumberPaket.hasil!=='tidak_lolos'?'KIP Kuliah':sumberPaket?.sumber_pembiayaan?.toLowerCase()==='mandiri'?'Mandiri':sumberPaket?.sumber_pembiayaan||'Mandiri';
 const labelPaket=(p:Paket)=>[bisaPindah?'':prodi.find(x=>x.kode===p.kode_prodi)?.nama,
  p.jalur==='rpl'&&bisaPindah?(p.kategori_rpl==='internal'?'Dari UTDI':'Luar UTDI'):p.nama,
  bisaPindah?'':labelKelasPmb(p.kelas,awal?.jenjang)
 ].filter(Boolean).join(' · ');
 const batal=()=>{setTerbuka(false);setGalat('')};
 return <section className={`v2-verifikasi ${styles.koreksi}`}>
  <h3>{setelahDiterima?'Koreksi setelah diterima · Admin':'Koreksi data pendaftaran'}</h3>
  <p>{kipDitetapkan?
    'KIP sudah ditetapkan. Anda hanya dapat mengoreksi nama, nomor kontak, dan asal sekolah. Prodi, paket, serta biaya terkunci.'+(setelahDiterima?' Surat diterbitkan ulang setelah koreksi.':''):
    setelahDiterima?'Koreksi nama, prodi, atau jalur melalui pratinjau. Pembayaran dialihkan ke tagihan baru; transaksi asli tetap tersimpan. Surat diterbitkan ulang setelah koreksi.':'Perubahan dapat dilakukan sebelum keputusan penerimaan. Alasan perubahan disimpan dalam riwayat.'}</p>
  {!terbuka?<button type="button" onClick={()=>{setPratinjau(null);setSetujuPengalihan(false);setSksKoreksi('');buka()}}>{setelahDiterima?'Koreksi penerimaan':'Koreksi data'}</button>:<div className="v2-form">
   <label>Nama lengkap<input value={nama} maxLength={180} onChange={e=>setNama(e.target.value)}/></label>
   <label>Nomor kontak<input value={telepon} maxLength={30} onChange={e=>setTelepon(e.target.value)}/></label>
   <label>Asal sekolah atau perguruan tinggi<input value={sekolah} maxLength={180} onChange={e=>setSekolah(e.target.value)}/></label>
   {!kipDitetapkan&&<>
   {(bisaPindah||!calon.paket_biaya_id)&&<label>Program studi<select value={kode} disabled={!siap||sibuk} onChange={e=>pilihProdi(e.target.value)}>
    <option value="">Pilih program studi</option>{!pilihanProdi.some(p=>p.kode===kode)&&kode&&<option value={kode} disabled>{prodi.find(p=>p.kode===kode)?.nama??kode} · tidak tersedia pada tujuan</option>}
    {pilihanProdi.map(p=><option key={p.kode} value={p.kode}>{p.jenjang} {p.nama}</option>)}
   </select></label>}
   {bisaPindah&&<>
    <label>Jalur masuk<select value={jalur} disabled={!siap||sibuk} onChange={e=>pilihJalur(e.target.value as Jalur)}>
     <option value="non_rpl">Non-RPL</option><option value="rpl">RPL</option>
    </select></label>
    {awal?.jenjang==='S1'&&<label>Kelas kuliah<select value={kelas} disabled={!siap||sibuk} onChange={e=>pilihKelas(e.target.value as Kelas)}>
     {!opsiKelas.includes(kelas)&&<option value={kelas} disabled>{labelKelasPmb(kelas)} · tidak tersedia</option>}
     {opsiKelas.map(k=><option key={k} value={k}>{labelKelasPmb(k)}</option>)}
    </select></label>}
   </>}
   {paketTampil&&<label>{jenisPilihan}<select value={paketId} disabled={!siap||sibuk} onChange={e=>pilihPaket(e.target.value)}>
    <option value="">Pilih paket</option>
    {!ubahJalurKelas&&paketId&&!kandidatPaket.some(p=>p.id===paketId)&&<option value={paketId}>{paketAwal?.nama??'Paket saat ini'}</option>}
    {kandidatPaket.map(p=><option key={p.id} value={p.id}>{labelPaket(p)}</option>)}
   </select></label>}
   {siap&&(!perluPaket||sumberPaket)&&<p className="v2-note">Pembiayaan <strong>{pembiayaan}</strong>
    {sumberPaket&&<> · Periode tagihan {sumberPaket.satuan_berkala==='bulan'?'bulanan':sumberPaket.satuan_berkala==='semester'?'semesteran':'tahunan'}</>}
   </p>}
   {perluSeleksi&&<label>Dasar seleksi<select value={seleksi} disabled={!siap||sibuk} onChange={e=>{setSeleksi(e.target.value);setValidasiBerkas(false)}}>
    <option value="">Pilih dasar seleksi</option>{(tarifTujuan?.seleksi??[]).map(s=><option key={s} value={s}>{labelMetodeSeleksi[s]??s.replaceAll('_',' ')}</option>)}
   </select></label>}
   {!perluPaket&&jalur==='non_rpl'&&<label>Cara kuliah<select value={kuliah} disabled={!siap||sibuk} onChange={e=>setKuliah(e.target.value)}>
    {(tarifTujuan?.cara_kuliah??[]).map(s=><option key={s} value={s}>{s.replaceAll('_',' ')}</option>)}
   </select></label>}
   {ubahJalurKelas&&hasil?.biayaDaftar!==undefined&&<p className={`v2-note ${styles.lebar}`}>Biaya daftar tujuan <strong>{uang.format(hasil.biayaDaftar)}</strong>
    {hargaLama.biaya_daftar!==undefined&&<> · Sebelumnya {uang.format(hargaLama.biaya_daftar)}</>}.
    {hasil.tagihanAwal!==undefined&&<> Perkiraan tagihan registrasi <strong>{uang.format(hasil.tagihanAwal)}</strong>.</>}
    <> Tarif mengikuti gelombang aktif.</>{jalur==='rpl'&&hasil.tagihanAwal===undefined&&<> Biaya kuliah mengikuti hasil asesmen RPL.</>}
   </p>}
   {ubahJalurKelas&&<p className={`v2-note ${styles.lebar}`}>Jika tagihan sudah diproses atau sudah diberi nomor Keuangan, perubahan nominal harus direkonsiliasi oleh Keuangan.</p>}
   {syaratMuat?<p className="v2-note">Memeriksa syarat pilihan tujuan…</p>:hasil?.galat?<p className="v2-error" role="alert">{hasil.galat}</p>:
    berkasKurang.length>0&&<div className={`v2-note ${styles.lebar}`}>
     <p>Berkas wajib tujuan yang belum tersimpan di portal</p><ul>{berkasKurang.map(s=><li key={s.jenis}>{s.nama}</li>)}</ul>
     <label className={styles.pemeriksaan}><input type="checkbox" checked={validasiBerkas} onChange={e=>setValidasiBerkas(e.target.checked)}/>
      Saya sudah memeriksa berkas tersebut. Hasil pemeriksaan saya catat dalam alasan koreksi.
     </label>
    </div>}
   {setelahDiterima&&pilihanBerubah&&jalur==='rpl'&&<label>SKS Anvullen hasil asesmen<input type="number" min="0" max="60" value={sksKoreksi} onChange={e=>setSksKoreksi(e.target.value)}/><small>Isi hasil asesmen Admin, termasuk 0 jika tidak ada.</small></label>}
   {setelahDiterima&&pilihanBerubah&&<label className={`v2-check ${styles.lebar} ${styles.centang}`}><input type="checkbox" checked={validasiBerkas} onChange={e=>setValidasiBerkas(e.target.checked)}/><span>Saya sudah memeriksa kelayakan, berkas, dan hasil seleksi tujuan.</span></label>}
   </>}
   <label className={styles.lebar}>Alasan koreksi <span className="signup-wajib">*</span><textarea value={alasan} minLength={10} maxLength={1000}
    onChange={e=>setAlasan(e.target.value)} placeholder="Jelaskan alasan perubahan dan hasil pemeriksaan berkas."/></label>
   {setelahDiterima&&pratinjau&&<div className={`${styles.lebar} ${styles.preview}`} role="region" aria-label="Pratinjau koreksi penerimaan">
    <h4>Pratinjau koreksi penerimaan</h4><p>{calon.nama} → {nama.trim()} · {prodi.find(p=>p.kode===calon.kode_prodi)?.nama} → {prodi.find(p=>p.kode===kode)?.nama}</p>
    {pratinjau.berubah_pilihan&&pratinjau.tagihan_sebelumnya&&<section aria-label="Perbandingan nominal tagihan"><h4>Perubahan nominal tagihan</h4><dl>{pratinjau.tagihan.map(t=>{const lama=pratinjau.tagihan_sebelumnya!.filter(x=>x.jenis===t.jenis).reduce((n,x)=>n+Number(x.nominal),0),selisih=Number(t.nominal)-lama;return <div key={t.jenis}><dt>{t.jenis==='pendaftaran'?'Biaya daftar':'Registrasi'}</dt><dd>{uang.format(lama)} → {uang.format(t.nominal)} · <strong>{selisih===0?'Tetap':`${selisih>0?'Naik':'Turun'} ${uang.format(Math.abs(selisih))}`}</strong></dd></div>})}</dl><p>Selisih nominal ini adalah perubahan tagihan, bukan kelebihan pembayaran atau refund. Pengalihan dan sisa bayar ditampilkan di bawah.</p></section>}
    {pratinjau.berubah_pilihan&&<><dl>{pratinjau.tagihan.map(t=><div key={t.jenis}><dt>{t.jenis==='pendaftaran'?'Biaya daftar':'Registrasi'}</dt><dd>{uang.format(t.nominal)} · pengalihan {uang.format(t.kredit_pengalihan)} · sisa {uang.format(Math.max(0,t.nominal-t.kredit_pengalihan))}</dd></div>)}</dl><p>Pembayaran tersedia: <strong>{uang.format(pratinjau.tersedia)}</strong> · Dialihkan: <strong>{uang.format(pratinjau.dialihkan)}</strong></p><p>Kekurangan: <strong>{uang.format(pratinjau.kekurangan)}</strong> · Kelebihan untuk keputusan Keuangan: <strong>{uang.format(pratinjau.kelebihan)}</strong></p><label className={`v2-check ${styles.centang}`}><input type="checkbox" checked={setujuPengalihan} onChange={e=>setSetujuPengalihan(e.target.checked)}/><span>Saya sudah merekonsiliasi dengan Keuangan dan memastikan nomor pembayaran lama dinonaktifkan jika ada. Ini pengalihan pencatatan, bukan refund tunai.</span></label></>}
    {pratinjau.nim_lama&&<p>NIM {pratinjau.nim_lama} → {pratinjau.nim_baru}. Bukti lama diganti; aktivasi ulang diperlukan bila nomor berubah.</p>}
    <button type="button" className="v2-primary" disabled={sibuk||pratinjau.berubah_pilihan&&!setujuPengalihan} onClick={()=>void simpan()}>Simpan koreksi dan terbitkan ulang</button>
   </div>}
   <div className={`v2-toolbar ${styles.lebar} ${styles.tindakan}`}>
    <button type="button" className={setelahDiterima&&pratinjau?undefined:'v2-primary'} disabled={sibuk||!siap||!pilihanSiap||syaratMuat||!!hasil?.galat||
     (berkasKurang.length>0&&!validasiBerkas)||(setelahDiterima&&pilihanBerubah&&!validasiBerkas)||!kuliahTujuan||nama.trim().length<3||telepon.trim().length<8||
     sekolah.trim().length<2||alasan.trim().length<10} onClick={()=>setelahDiterima?void bukaPratinjau():setKonfirmasi(true)}>{setelahDiterima?'Pratinjau koreksi':'Simpan koreksi'}</button>
    <button type="button" disabled={sibuk} onClick={batal}>Batal</button>
   </div>
  </div>}
  {galat&&<p className="v2-error" role="alert">{galat}</p>}{pesan&&<p className="v2-success" role="status">{pesan}</p>}
  <ConfirmDialog open={konfirmasi} title={pindah?'Ubah jalur masuk?':pindahKelas?'Ubah kelas kuliah?':'Simpan koreksi pendaftaran?'}
   description={pindah?labelJalurPmb[jalurAwal]+' → '+labelJalurPmb[jalur]+'. Syarat dan biaya daftar mengikuti pilihan tujuan.':pindahKelas?labelKelasPmb(kelasAwal)+' → '+labelKelasPmb(kelas)+'. Syarat dan biaya daftar mengikuti pilihan tujuan.':
    'Perubahan dan alasan koreksi akan tercatat dalam riwayat pendaftaran.'}
   confirmLabel={pindah?'Ya, ubah jalur':pindahKelas?'Ya, ubah kelas':'Ya, simpan koreksi'} busy={sibuk} onCancel={()=>setKonfirmasi(false)} onConfirm={()=>void simpan()}/>
 </section>;
}
