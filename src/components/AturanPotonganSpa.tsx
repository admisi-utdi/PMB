'use client';
import {PemilihWaktu} from '@/components/PemilihWaktu';
import {useToast} from './Toast';
import {useOrbitBusy} from '@/components/OrbitDot';
import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {InputRupiah} from './InputRupiah';
import {formatNominal} from '@/lib/format-rupiah';

type Prodi={kode:string;nama:string;jenjang:string};
type Aturan={id:string;konfigurasi_id:string;kode_prodi:string;nama:string;dasar:'seleksi'|'alumni';kode_seleksi:string|null;jenis:'persen'|'nominal';nilai:number;syarat:string;mulai:string|null;selesai:string|null;aktif:boolean};
const dasar:[string,string][]=[['rapor','Rapor'],['utbk','UTBK'],['tka','TKA'],['prestasi','Prestasi'],['tes','Tes/seleksi'],['alumni','Alumni']];
const rp=(n:number)=>'Rp'+formatNominal(n??0);
export function AturanPotonganSpa({konfigurasi,prodi}:{konfigurasi:{id:string;status:string};prodi:Prodi[]}){
 const toast=useToast();
 const db=useMemo(()=>createPmbClient(),[]);
 const [aturan,setAturan]=useState<Aturan[]>([]);
 const [form,setForm]=useState<Aturan|null>(null);
 const [sibuk,setSibuk]=useOrbitBusy('Menyimpan pengaturan potongan…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 async function muat(){const {data,error}=await db.from('aturan_potongan_spa').select('*').eq('konfigurasi_id',konfigurasi.id).order('kode_prodi');if(error)throw Error(error.message);setAturan(data??[])}
 useEffect(()=>{void muat().catch(e=>setGalat(e.message))},[db,konfigurasi.id]);
 async function aksi(fn:()=>Promise<void>){setSibuk(true);setGalat('');setPesan('');try{await fn()}catch(e){setGalat(e instanceof Error?e.message:String(e))}finally{setSibuk(false)}}
 function buka(kodeProdi:string,kodeDasar:string){const ditemukan=aturan.find(a=>a.kode_prodi===kodeProdi&&(kodeDasar==='alumni'?a.dasar==='alumni':a.dasar==='seleksi'&&a.kode_seleksi===kodeDasar));setForm(ditemukan??{id:'',konfigurasi_id:konfigurasi.id,kode_prodi:kodeProdi,nama:`Potongan ${dasar.find(x=>x[0]===kodeDasar)?.[1]}`,dasar:kodeDasar==='alumni'?'alumni':'seleksi',kode_seleksi:kodeDasar==='alumni'?null:kodeDasar,jenis:'persen',nilai:0,syarat:'',mulai:null,selesai:null,aktif:true})}
 return <div className="v2-spa-rules"><h2>Aturan potongan berdasarkan kelayakan</h2><p>Setiap sel mewakili satu aturan pada satu prodi. Potongan berlaku terhadap IPI/SPA dan harus diverifikasi sebelum calon diterima. Jika lebih dari satu aturan cocok, sistem menyarankan nilai rupiah terbesar.</p>
 {galat&&<div className="v2-error" role="alert">{galat}</div>}{pesan&&<div className="v2-success" role="status">{pesan}</div>}
 <div className="v2-scroll"><table><thead><tr><th>Program studi</th>{dasar.map(([k,l])=><th key={k}>{l}</th>)}</tr></thead><tbody>{prodi.filter(x=>x.jenjang==='S1').map(x=><tr key={x.kode}><th>{x.nama}</th>{dasar.map(([k])=>{const a=aturan.find(r=>r.kode_prodi===x.kode&&(k==='alumni'?r.dasar==='alumni':r.kode_seleksi===k));return <td key={k}><button type="button" className="v2-rule-cell" disabled={konfigurasi.status!=='rancangan'} onClick={()=>buka(x.kode,k)}>{a?(a.aktif?(a.jenis==='persen'?`${a.nilai}%`:rp(a.nilai)):'Nonaktif'):'+'}</button></td>})}</tr>)}</tbody></table></div>
 {konfigurasi.status!=='rancangan'&&<p className="v2-note">Buat rancangan dari versi terbit untuk mengubah aturan. Aturan versi terbit tetap berlaku bagi pendaftar pada versi tersebut.</p>}
 {form&&<div className="v2-rule-editor"><h3>{prodi.find(x=>x.kode===form.kode_prodi)?.nama} · {form.dasar==='alumni'?'Alumni':dasar.find(x=>x[0]===form.kode_seleksi)?.[1]}</h3><div className="v2-form"><label>Nama aturan<input value={form.nama} onChange={e=>setForm({...form,nama:e.target.value})}/></label><label>Jenis potongan<select value={form.jenis} onChange={e=>setForm({...form,jenis:e.target.value as Aturan['jenis'],nilai:0})}><option value="persen">Persentase IPI</option><option value="nominal">Nominal rupiah</option></select></label><label>Nilai{form.jenis==='nominal'?<InputRupiah label="Nilai potongan SPA" nilai={form.nilai} ubah={n=>setForm({...form,nilai:n??0})}/>:<input type="number" min="0.01" max="100" step="0.01" value={form.nilai} onChange={e=>setForm({...form,nilai:Number(e.target.value)})}/>}</label><label>Syarat dan bukti yang diperiksa<input value={form.syarat} onChange={e=>setForm({...form,syarat:e.target.value})} placeholder="Contoh: nilai rata-rata rapor minimal 80"/></label><label>Mulai berlaku<PemilihWaktu type="date" value={form.mulai??''} onChange={e=>setForm({...form,mulai:e.target.value||null})}/></label><label>Akhir berlaku<PemilihWaktu type="date" value={form.selesai??''} onChange={e=>setForm({...form,selesai:e.target.value||null})}/></label><label className="v2-check"><input type="checkbox" checked={form.aktif} onChange={e=>setForm({...form,aktif:e.target.checked})}/>Aktif</label></div><div className="v2-toolbar"><button className="v2-primary" disabled={sibuk||konfigurasi.status!=='rancangan'||form.nilai<=0||form.nama.trim().length<3} onClick={()=>void aksi(async()=>{const {error}=await db.rpc('simpan_aturan_potongan_spa',{p_id:form.id||null,p_konfigurasi:konfigurasi.id,p_prodi:form.kode_prodi,p_nama:form.nama,p_dasar:form.dasar,p_seleksi:form.kode_seleksi,p_jenis:form.jenis,p_nilai:form.nilai,p_syarat:form.syarat,p_mulai:form.mulai,p_selesai:form.selesai,p_aktif:form.aktif});if(error)throw Error(error.message);setForm(null);await muat();toast('sukses','Rancangan potongan diperbarui.');setPesan('Aturan potongan tersimpan pada rancangan.')})}>Simpan aturan</button><button type="button" disabled={sibuk} onClick={()=>setForm(null)}>Batal</button></div></div>}
 </div>
}
