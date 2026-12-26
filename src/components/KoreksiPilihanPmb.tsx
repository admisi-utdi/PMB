'use client';
import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {useOrbitBusy} from './OrbitDot';
import {ConfirmDialog} from './ConfirmDialog';

type Calon={id:string;nama:string;telepon:string;asal_sekolah:string;kode_prodi:string;dasar_seleksi:string;cara_kuliah:string;paket_biaya_id:string|null;konfigurasi_id:string;status:string;rincian_biaya?:unknown};
type Prodi={kode:string;nama:string;jenjang:string};
type Tarif={kode_prodi:string;dibuka:boolean;seleksi:string[];cara_kuliah:string[]};
type Paket={id:string;kode_prodi:string;nama:string;kelompok:string;jalur:string;kelas:string;cara_kuliah:string;aktif:boolean};

export function KoreksiPilihanPmb({calon,prodi,selesai}:{calon:Calon;prodi:Prodi[];selesai:()=>Promise<void>}){
 const db=useMemo(()=>createPmbClient(),[]);
 const [terbuka,setTerbuka]=useState(false),[tarif,setTarif]=useState<Tarif[]>([]),[paket,setPaket]=useState<Paket[]>([]);
 const [kode,setKode]=useState(calon.kode_prodi),[seleksi,setSeleksi]=useState(calon.dasar_seleksi),[kuliah,setKuliah]=useState(calon.cara_kuliah),[paketId,setPaketId]=useState(calon.paket_biaya_id??''),[alasan,setAlasan]=useState('');
 const [nama,setNama]=useState(calon.nama),[telepon,setTelepon]=useState(calon.telepon),[sekolah,setSekolah]=useState(calon.asal_sekolah);
 const [konfirmasi,setKonfirmasi]=useState(false),[sibuk,setSibuk]=useOrbitBusy('Menyimpan koreksi pilihan…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 useEffect(()=>{setKode(calon.kode_prodi);setSeleksi(calon.dasar_seleksi);setKuliah(calon.cara_kuliah);setPaketId(calon.paket_biaya_id??'')},[calon.kode_prodi,calon.dasar_seleksi,calon.cara_kuliah,calon.paket_biaya_id]);
 useEffect(()=>{setNama(calon.nama);setTelepon(calon.telepon);setSekolah(calon.asal_sekolah)},[calon.nama,calon.telepon,calon.asal_sekolah]);
 useEffect(()=>{if(!terbuka)return;let hidup=true;void Promise.all([
  db.from('pengaturan_prodi').select('kode_prodi,dibuka,seleksi,cara_kuliah').eq('konfigurasi_id',calon.konfigurasi_id),
  db.from('paket_biaya_pmb').select('id,kode_prodi,nama,kelompok,jalur,kelas,cara_kuliah,aktif').eq('konfigurasi_id',calon.konfigurasi_id).eq('aktif',true)
 ]).then(([t,p])=>{if(!hidup)return;if(t.error||p.error)setGalat(t.error?.message??p.error?.message??'Pilihan belum dapat dibaca.');else{setTarif((t.data??[]) as Tarif[]);setPaket((p.data??[]) as Paket[])}});return()=>{hidup=false}},[db,calon.konfigurasi_id,terbuka]);
 if(['diterima','ditolak'].includes(calon.status))return null;
 const awal=prodi.find(p=>p.kode===calon.kode_prodi);
 const tarifTujuan=tarif.find(t=>t.kode_prodi===kode&&t.dibuka);
 const paketAwal=paket.find(p=>p.id===calon.paket_biaya_id);
 const hargaLama=(calon.rincian_biaya??{}) as {kelompok?:string;jalur?:string};
 const kandidatPaket=paket.filter(p=>p.kelompok===(paketAwal?.kelompok??hargaLama.kelompok)&&p.jalur===(paketAwal?.jalur??hargaLama.jalur)&&prodi.find(x=>x.kode===p.kode_prodi)?.jenjang===awal?.jenjang);
 const kandidatProdi=prodi.filter(p=>p.jenjang===awal?.jenjang&&tarif.some(t=>t.kode_prodi===p.kode&&t.dibuka));
 function pilihProdi(value:string){const t=tarif.find(row=>row.kode_prodi===value);setKode(value);setSeleksi(prodi.find(p=>p.kode===value)?.jenjang==='S2'?'seleksi_s2':t?.seleksi[0]??'');setKuliah(t?.cara_kuliah[0]??'')}
 function pilihPaket(value:string){const p=paket.find(row=>row.id===value);setPaketId(value);if(p){setKode(p.kode_prodi);setKuliah(p.cara_kuliah)}}
 async function simpan(){setSibuk(true);setGalat('');setPesan('');try{const {error}=await db.rpc('koreksi_pilihan_pmb',{p_pendaftaran:calon.id,p_prodi:kode,p_seleksi:seleksi,p_kuliah:kuliah,p_paket:calon.paket_biaya_id?paketId:null,p_nama:nama.trim(),p_telepon:telepon.trim(),p_sekolah:sekolah.trim(),p_alasan:alasan.trim()});if(error)throw error;await selesai();setTerbuka(false);setAlasan('');setPesan('Data pendaftaran diperbarui dan alasan koreksi tersimpan. Jika pilihan berubah, perkiraan biaya dan verifikasi dihitung ulang.')}catch(e){setGalat(e instanceof Error?e.message:'Koreksi belum dapat disimpan.')}finally{setSibuk(false);setKonfirmasi(false)}}
 return <section className="v2-verifikasi"><h3>Koreksi data pendaftaran</h3><p>Admin dan operator dapat membetulkan biodata serta pilihan sebelum keputusan penerimaan. Alasan perubahan disimpan dalam riwayat.</p>
  {!terbuka?<button type="button" onClick={()=>setTerbuka(true)}>Koreksi data</button>:<div className="v2-form">
   <label>Nama lengkap<input value={nama} maxLength={180} onChange={e=>setNama(e.target.value)}/></label>
   <label>Nomor kontak<input value={telepon} maxLength={30} onChange={e=>setTelepon(e.target.value)}/></label>
   <label>Asal sekolah atau perguruan tinggi<input value={sekolah} maxLength={180} onChange={e=>setSekolah(e.target.value)}/></label>
   {calon.paket_biaya_id?<label>Paket tujuan<select value={paketId} onChange={e=>pilihPaket(e.target.value)}>{kandidatPaket.map(p=><option key={p.id} value={p.id}>{prodi.find(x=>x.kode===p.kode_prodi)?.nama??p.kode_prodi} · {p.nama} · {p.kelas}</option>)}</select></label>:<><label>Program studi<select value={kode} onChange={e=>pilihProdi(e.target.value)}>{kandidatProdi.map(p=><option key={p.kode} value={p.kode}>{p.jenjang} {p.nama}</option>)}</select></label>{awal?.jenjang!=='S2'&&<label>Dasar seleksi<select value={seleksi} onChange={e=>setSeleksi(e.target.value)}>{(tarifTujuan?.seleksi??[]).map(s=><option key={s} value={s}>{s.replaceAll('_',' ')}</option>)}</select></label>}<label>Cara kuliah<select value={kuliah} onChange={e=>setKuliah(e.target.value)}>{(tarifTujuan?.cara_kuliah??[]).map(s=><option key={s} value={s}>{s.replaceAll('_',' ')}</option>)}</select></label></>}
   <label>Alasan koreksi *<textarea value={alasan} minLength={10} maxLength={1000} onChange={e=>setAlasan(e.target.value)} placeholder="Contoh: prodi awal tidak menyetujui; calon dialihkan sesuai hasil pemeriksaan"/></label>
   <p className="v2-note">Biaya dihitung ulang dari pengaturan periode. Dokumen wajib prodi tujuan harus tersedia. Jika biaya daftar sudah diproses dengan nominal berbeda, koreksi memerlukan rekonsiliasi Keuangan.</p>
   <div className="v2-toolbar"><button type="button" className="v2-primary" disabled={sibuk||!kode||!kuliah||nama.trim().length<3||telepon.trim().length<8||sekolah.trim().length<2||alasan.trim().length<10} onClick={()=>setKonfirmasi(true)}>Simpan koreksi</button><button type="button" disabled={sibuk} onClick={()=>{setTerbuka(false);setGalat('')}}>Batal</button></div>
  </div>}
  {galat&&<p className="v2-error" role="alert">{galat}</p>}{pesan&&<p className="v2-success" role="status">{pesan}</p>}
  <ConfirmDialog open={konfirmasi} title="Simpan koreksi pendaftaran?" description="Perubahan pilihan akan menghitung ulang biaya dan membutuhkan pemeriksaan ulang kelayakan. Alasan koreksi dicatat untuk audit." confirmLabel="Ya, simpan koreksi" busy={sibuk} onCancel={()=>setKonfirmasi(false)} onConfirm={()=>void simpan()}/>
 </section>;
}
