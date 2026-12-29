'use client';
import {useEffect,useMemo,useRef,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {formatTanggalWaktuId} from '@/lib/format-tanggal-id';
import {jumlahSlotAuditNim,slotAuditNim,type RekamAuditNim} from '@/lib/audit-nim';
import styles from './AuditNim.module.css';
type Prodi={kode:string;nama:string;jenjang:string};
type Periode={tahun_akademik_mulai:number;status:string};
type Snapshot={prefix:string;rekam:RekamAuditNim[];tahun:number;kode:string;waktu:Date};
const label={terpakai:'Terpakai',kosong:'Kosong',dicadangkan:'Dicadangkan · koreksi',benturan:'Periksa benturan'};
export function AuditNim(){
 const db=useMemo(()=>createPmbClient(),[]),urutan=useRef(0);
 const [prodi,setProdi]=useState<Prodi[]>([]),[periode,setPeriode]=useState<Periode[]>([]),[tahun,setTahun]=useState(0),[kode,setKode]=useState('');
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null),[halaman,setHalaman]=useState(0),[muat,setMuat]=useState(false),[galat,setGalat]=useState(''),[versi,setVersi]=useState(0);
 useEffect(()=>{let hidup=true;void Promise.all([db.from('program_studi').select('kode,nama,jenjang').order('jenjang').order('nama'),db.from('konfigurasi_pmb').select('tahun_akademik_mulai,status').order('tahun_akademik_mulai',{ascending:false})]).then(([p,k])=>{if(!hidup)return;if(p.error||k.error){setGalat('Pilihan prodi dan tahun belum dapat dimuat.');return}const ps=(p.data??[]) as Prodi[],ks=(k.data??[]) as Periode[];setProdi(ps);setPeriode(ks);setKode(before=>ps.some(p=>p.kode===before)?before:ps[0]?.kode??'');setTahun(before=>ks.some(k=>k.tahun_akademik_mulai===before)?before:ks.find(x=>x.status==='terbit')?.tahun_akademik_mulai??ks[0]?.tahun_akademik_mulai??0)});return()=>{hidup=false}},[db,versi]);
 useEffect(()=>{if(!kode||!tahun)return;let hidup=true;const giliran=++urutan.current;setMuat(true);setGalat('');void Promise.resolve(db.rpc('audit_urutan_nim_pmb',{p_tahun:tahun,p_prodi:kode})).then(({data,error})=>{if(!hidup||giliran!==urutan.current)return;if(error){setGalat(error.message);return}setSnapshot({...data,tahun,kode,waktu:new Date()})}).catch(()=>{if(hidup&&giliran===urutan.current)setGalat('Snapshot audit belum dapat dimuat. Coba lagi.')}).finally(()=>{if(hidup&&giliran===urutan.current)setMuat(false)});return()=>{hidup=false}},[db,kode,tahun,versi]);
 const cocok=snapshot?.kode===kode&&snapshot.tahun===tahun;
 const rekam=cocok?snapshot.rekam:[];
 const valid=rekam.filter(r=>r.nim.startsWith(snapshot?.prefix??'')&&/^[0-9]{9}$/.test(r.nim)&&Number(r.nim.slice(-3))>0);
 const anomali=rekam.filter(r=>!valid.includes(r));
 const kapasitas=jumlahSlotAuditNim(valid),slot=Array.from({length:kapasitas},(_,i)=>slotAuditNim(i+1,valid));
 const jumlahHalaman=Math.ceil(kapasitas/20),halamanAktif=Math.min(halaman,jumlahHalaman-1),awal=halamanAktif*20;
 const dipilih=prodi.find(p=>p.kode===kode);
 const daftarTahun=[...new Set(periode.map(p=>p.tahun_akademik_mulai))];
 function pilihProdi(next:string){setKode(next);setHalaman(0)}
 function kelas(nim:string){return dipilih?.jenjang==='S2'?'Tanpa pembagian kelas':nim[5]==='1'?'Karyawan (malam)':nim[5]==='0'?'Pagi':'Kode kelas perlu diperiksa'}
 return <main className={`v2-main ${styles.audit}`}><h1>Audit NIM</h1><p>Peta urutan NIM per prodi dan tahun akademik. Halaman ini hanya membaca data.</p>
 <section className="v2-panel"><div className={styles.toolbar}><label>Tahun akademik<select value={tahun||''} onChange={e=>{setTahun(Number(e.target.value));setHalaman(0)}}>{daftarTahun.map(y=><option key={y} value={y}>{y}/{y+1}</option>)}</select></label><button type="button" disabled={muat} onClick={()=>setVersi(v=>v+1)}>{muat?'Memuat…':'Muat ulang'}</button></div>
 <div className={styles.tabs} role="tablist" aria-label="Program studi audit NIM">{prodi.map((p,i)=><button key={p.kode} id={`audit-tab-${p.kode}`} type="button" role="tab" aria-selected={kode===p.kode} aria-controls="audit-panel" tabIndex={kode===p.kode?0:-1} onClick={()=>pilihProdi(p.kode)} onKeyDown={e=>{const posisi=e.key==='ArrowRight'?(i+1)%prodi.length:e.key==='ArrowLeft'?(i+prodi.length-1)%prodi.length:e.key==='Home'?0:e.key==='End'?prodi.length-1:-1;if(posisi<0)return;e.preventDefault();pilihProdi(prodi[posisi].kode);document.getElementById(`audit-tab-${prodi[posisi].kode}`)?.focus()}}>{p.jenjang} {p.nama}</button>)}</div>
 {galat&&<p className="v2-error" role="alert">{galat} {cocok?'Snapshot sebelumnya tetap ditampilkan.':''}</p>}
 {kode&&<div id="audit-panel" role="tabpanel" aria-labelledby={`audit-tab-${kode}`} aria-busy={muat}>
 <p className="v2-note">20 urutan per halaman · awal 35 urutan · bertambah 10 bila terlampaui. Kelas pagi dan karyawan memakai urutan bersama; nomor kosong belum menetapkan digit kelas.</p>
 {muat&&<p role="status">Memuat snapshot audit NIM…</p>}
 {cocok&&<><p className={styles.summary}>{slot.filter(s=>s.status==='terpakai').length} terpakai · {slot.filter(s=>s.status==='kosong').length} kosong · {slot.filter(s=>s.status==='dicadangkan').length} dicadangkan · {slot.filter(s=>s.status==='benturan').length} perlu diperiksa · {kapasitas} urutan</p><p className="v2-note">Diperbarui {formatTanggalWaktuId(snapshot.waktu)} WIB. Prefix prodi: <b>{snapshot.prefix}</b>.</p>
 {anomali.length>0&&<div className="v2-error" role="alert">Ada NIM di luar format urutan yang perlu diperiksa:<ul>{anomali.map((r,i)=><li key={i}>{r.nim} · {r.nama} · {r.nomor_daftar}</li>)}</ul></div>}
 <div className="v2-scroll"><table className={`portal-responsive-table ${styles.table}`} aria-label="Peta urutan NIM"><thead><tr><th scope="col">Urutan</th><th scope="col">NIM / kelas</th><th scope="col">Pemilik / no. daftar</th><th scope="col">Status</th></tr></thead><tbody>{slot.slice(awal,awal+20).map(s=><tr key={s.urutan}><th scope="row" data-label="Urutan">{String(s.urutan).padStart(3,'0')}</th><td data-label="NIM / kelas">{s.utama.length?s.utama.map((r,i)=><div className={styles.record} key={i}><strong>{r.nim}</strong><small>{kelas(r.nim)}</small></div>):<span>Belum dialokasikan</span>}</td><td data-label="Pemilik / no. daftar">{s.utama.length?s.utama.map((r,i)=><div className={styles.record} key={i}><b>{r.nama}</b><small>No. {r.nomor_daftar}</small></div>):<span>—</span>}{s.riwayat.length>0&&<details><summary>Riwayat ({s.riwayat.length})</summary><ul>{s.riwayat.map((r,i)=><li key={i}>{r.nim} · {r.nama} · No. {r.nomor_daftar} · {r.sumber==='koreksi'?'Dicadangkan setelah koreksi':r.status==='dilepas'?'Dilepas; dapat dipakai ulang':r.diaktivasi_pada?'Aktif':'Terbit; menunggu aktivasi'}{r.dilepas_pada?` · ${formatTanggalWaktuId(r.dilepas_pada)} WIB`:''}</li>)}</ul></details>}</td><td data-label="Status"><strong className={styles.status} data-status={s.status}>{label[s.status]}</strong>{s.status==='kosong'&&s.riwayat.length>0&&<small>Ada riwayat pelepasan</small>}</td></tr>)}</tbody></table></div>
 <div role="navigation" className="nim-pagination" aria-label="Halaman audit NIM"><span role="status">Urutan {awal+1}–{Math.min(awal+20,kapasitas)} dari {kapasitas} · Halaman {halamanAktif+1} dari {jumlahHalaman}</span><div><button disabled={halamanAktif===0} onClick={()=>setHalaman(h=>Math.max(0,h-1))}>Sebelumnya</button><button disabled={halamanAktif+1>=jumlahHalaman} onClick={()=>setHalaman(h=>h+1)}>Berikutnya</button></div></div></>}
 </div>}</section></main>;
}
