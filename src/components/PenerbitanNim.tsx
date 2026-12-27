'use client';
import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {useOrbitBusy} from '@/components/OrbitDot';
import {formatTanggalWaktuId} from '@/lib/format-tanggal-id';
import {labelKelasPmb} from '@/lib/kelas-pmb';

type Calon={id:string;nomor:string;nama:string;kode_prodi:string;paket_biaya_id:string|null;hasil_pembiayaan:string|null;rincian_biaya:{biaya_daftar?:number}|null};
type Terbit={pendaftaran_id:string;nim:string;id_drive:string|null;diaktivasi_pada:string|null;wa_nim_status:string;wa_nim_galat:string|null;status_nim:string;dilepas_pada:string|null;alasan_pelepasan:string|null};
type Tagihan={pendaftaran_id:string;jenis:string;nominal:number;status:string;pembayar:string};

export function PenerbitanNim(){
 const db=useMemo(()=>createPmbClient(),[]);
 const [calon,setCalon]=useState<Calon[]>([]),[terbit,setTerbit]=useState<Record<string,Terbit>>({}),[prodi,setProdi]=useState<Record<string,string>>({}),[jenjang,setJenjang]=useState<Record<string,string>>({}),[kelas,setKelas]=useState<Record<string,string>>({}),[admin,setAdmin]=useState(false);
 const [pilih,setPilih]=useState(''),[saran,setSaran]=useState(''),[catatan,setCatatan]=useState(''),[konfirmasi,setKonfirmasi]=useState(false),[alasan,setAlasan]=useState(''),[konfirmasiLepas,setKonfirmasiLepas]=useState(false);
 const [sibuk,setSibuk]=useOrbitBusy('Memproses NIM…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 async function muat(){
  const [{data:{user}},{data:p,error:ep},{data:n,error:en},{data:pr},{data:pk},{data:t,error:et}]=await Promise.all([
   db.auth.getUser(),db.from('pendaftaran').select('id,nomor,nama,kode_prodi,paket_biaya_id,hasil_pembiayaan,rincian_biaya').eq('status','diterima').is('mundur_pada',null).order('diterima_pada',{ascending:false}),
   db.from('penerbitan_nim_pmb').select('pendaftaran_id,nim,id_drive,diaktivasi_pada,wa_nim_status,wa_nim_galat,status_nim,dilepas_pada,alasan_pelepasan'),
   db.from('program_studi').select('kode,nama,jenjang'),db.from('paket_biaya_pmb').select('id,kelas'),
   db.from('tagihan').select('pendaftaran_id,jenis,nominal,status,pembayar').in('jenis',['pendaftaran','kuliah_pertama'])]);
  if(ep||en||et)throw Error(ep?.message??en?.message??et?.message??'Data NIM belum dapat dibaca.');
  const catatanNim=Object.fromEntries(((n??[]) as Terbit[]).map(x=>[x.pendaftaran_id,x]));
  const tagihan=(t??[]) as Tagihan[];
  const layak=(p??[] as Calon[]).filter(x=>{
   const biaya=Number(x.rincian_biaya?.biaya_daftar??0);
   const daftar=tagihan.filter(b=>b.pendaftaran_id===x.id&&b.jenis==='pendaftaran'&&b.pembayar==='calon'&&b.nominal>0);
   const kuliah=tagihan.filter(b=>b.pendaftaran_id===x.id&&b.jenis==='kuliah_pertama'&&b.pembayar==='calon'&&b.nominal>0);
   return (biaya===0&&daftar.length===0||daftar.length>0&&daftar.every(b=>b.status==='lunas'))&&
    (kuliah.length>0&&kuliah.every(b=>b.status==='lunas')||x.hasil_pembiayaan==='lolos'&&kuliah.length===0);
  });
  setCalon(layak);setTerbit(catatanNim);
  setProdi(Object.fromEntries((pr??[]).map(x=>[x.kode,`${x.nama} - ${x.jenjang}`])));
  setJenjang(Object.fromEntries((pr??[]).map(x=>[x.kode,x.jenjang])));
  setKelas(Object.fromEntries((pk??[]).map(x=>[x.id,x.kelas])));
  if(user){const {data:a}=await db.from('pengguna').select('peran').eq('id',user.id).maybeSingle();setAdmin(a?.peran==='admin')}
 }
 useEffect(()=>{void muat().catch(e=>setGalat(e instanceof Error?e.message:'Data belum tersedia.'))},[db]);
 async function token(){const {data:{session}}=await db.auth.getSession();if(!session)throw Error('Silakan masuk kembali.');return session.access_token}
 async function buka(id:string){setPilih(id);setSaran('');setGalat('');setPesan('');setCatatan('');setAlasan('');setKonfirmasi(false);setKonfirmasiLepas(false);
  if(terbit[id])return;
  try{const res=await fetch(`/api/nim?pendaftaran_id=${encodeURIComponent(id)}`,{method:'PUT',headers:{Authorization:`Bearer ${await token()}`}});const body=await res.json();if(!res.ok)throw Error(body.pesan??'Saran NIM belum tersedia.');setSaran(body.nim)}catch(e){setGalat(e instanceof Error?e.message:'Saran NIM belum tersedia.')}
 }
 async function terbitkan(ulangWa=false){if(!pilih)return;setSibuk(true);setGalat('');setPesan('');try{
  const res=await fetch('/api/nim',{method:'POST',headers:{Authorization:`Bearer ${await token()}`,'Content-Type':'application/json'},body:JSON.stringify({pendaftaran_id:pilih,catatan:catatan||'Melanjutkan pembuatan bukti NIM',konfirmasi_pembayaran:konfirmasi||!!terbit[pilih],kirim_wa:ulangWa})});
  const body=await res.json();if(!res.ok)throw Error(body.pesan??'NIM belum dapat diterbitkan.');await muat();setPesan(`NIM ${body.nim} tercatat. ${body.pesan_wa??''}`);
 }catch(e){setGalat(e instanceof Error?e.message:'Penerbitan gagal.')}finally{setSibuk(false)}}
 async function lepas(){if(!pilih)return;setSibuk(true);setGalat('');setPesan('');try{
  const res=await fetch('/api/nim/lepas',{method:'POST',headers:{Authorization:`Bearer ${await token()}`,'Content-Type':'application/json'},body:JSON.stringify({pendaftaran_id:pilih,alasan,konfirmasi:konfirmasiLepas})});
  const body=await res.json();if(!res.ok)throw Error(body.pesan??'NIM belum dapat dilepas.');await muat();setPesan(`NIM ${body.nim} dilepas. Nomor dapat dialokasikan kembali; bukti lama tidak sah.`);setKonfirmasiLepas(false);
 }catch(e){setGalat(e instanceof Error?e.message:'Pelepasan gagal.')}finally{setSibuk(false)}}
 async function unduh(){try{const res=await fetch(`/api/nim?pendaftaran_id=${encodeURIComponent(pilih)}`,{headers:{Authorization:`Bearer ${await token()}`}});if(!res.ok)throw Error('Bukti NIM belum dapat diunduh.');const url=URL.createObjectURL(await res.blob());const a=document.createElement('a');a.href=url;a.download='Bukti Registrasi dan NIM.pdf';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch(e){setGalat(e instanceof Error?e.message:'Bukti belum tersedia.')}}
 const dipilih=calon.find(x=>x.id===pilih),hasil=terbit[pilih];
 return <main className="v2-main"><h1>Penerbitan NIM</h1><p>Hanya calon diterima dengan biaya daftar dan pembayaran kuliah pertama yang sudah dinyatakan lunas oleh Keuangan yang muncul di sini. Sistem memilih nomor terendah yang tersedia; kelas pagi dan malam memakai urutan yang sama dalam prodi.</p>
 {galat&&<p className="v2-error" role="alert">{galat}</p>}{pesan&&<p className="v2-success" role="status">{pesan}</p>}
 <section className="v2-panel"><h2>Calon diterima</h2><div className="v2-scroll"><table><thead><tr><th>Nomor pendaftaran</th><th>Nama</th><th>Program studi</th><th>Kelas</th><th>NIM</th><th>Tindakan</th></tr></thead><tbody>
 {calon.map(x=>{const n=terbit[x.id];return <tr key={x.id}><td>{x.nomor}</td><td>{x.nama}</td><td>{prodi[x.kode_prodi]??x.kode_prodi}</td><td>{labelKelasPmb(x.paket_biaya_id?kelas[x.paket_biaya_id]??'reguler':'reguler',jenjang[x.kode_prodi])}</td><td>{n?n.status_nim==='dilepas'?`${n.nim} · dilepas`:n.nim:'Belum terbit'}</td><td><button type="button" onClick={()=>void buka(x.id)}>{n?'Lihat detail':'Berikan NIM'}</button></td></tr>})}
 </tbody></table></div>{!calon.length&&<p>Belum ada calon yang memenuhi syarat penerbitan NIM.</p>}</section>
 {dipilih&&<section className="v2-panel"><h2>{dipilih.nama} · {dipilih.nomor}</h2><p>{prodi[dipilih.kode_prodi]??dipilih.kode_prodi} · {labelKelasPmb(dipilih.paket_biaya_id?kelas[dipilih.paket_biaya_id]??'reguler':'reguler',jenjang[dipilih.kode_prodi])}</p>
 {hasil?.status_nim==='dilepas'?<p>NIM {hasil.nim} dilepas {hasil.dilepas_pada?formatTanggalWaktuId(hasil.dilepas_pada):''}. Alasan: {hasil.alasan_pelepasan}. Bukti lama tidak sah.</p>:
 hasil?<><p>NIM: <b>{hasil.nim}</b> · {hasil.diaktivasi_pada?`Diaktivasi calon pada ${formatTanggalWaktuId(hasil.diaktivasi_pada)}`:'Menunggu aktivasi calon'}</p>
 <p>Status WA: {({belum_dikirim:'Belum dikirim',mengirim:'Sedang diproses',diterima_meta:'Diterima Meta',gagal:'Gagal dikirim'} as Record<string,string>)[hasil.wa_nim_status]??hasil.wa_nim_status}{hasil.wa_nim_galat?` · ${hasil.wa_nim_galat}`:''}</p>
 <div className="tagihan-actions">{hasil.id_drive?<button type="button" onClick={()=>void unduh()}>Unduh bukti NIM</button>:<button type="button" disabled={sibuk} onClick={()=>void terbitkan()}>Lanjutkan pembuatan PDF</button>}{hasil.id_drive&&['belum_dikirim','gagal'].includes(hasil.wa_nim_status)&&<button type="button" disabled={sibuk} onClick={()=>void terbitkan(true)}>Kirim ulang WA NIM</button>}</div>
 {admin&&<div className="v2-form"><h3>Calon mengundurkan diri</h3><p>Pelepasan bersifat permanen untuk pendaftaran ini. Nomor bisa diberikan kepada calon lain; PDF dan QR lama tidak sah. Periksa keputusan pengunduran diri dahulu.</p><label>Alasan pelepasan NIM<textarea value={alasan} minLength={10} onChange={e=>setAlasan(e.target.value)} placeholder="Contoh: calon mengundurkan diri sesuai surat tanggal…"/></label><label className="v2-check"><input type="checkbox" checked={konfirmasiLepas} onChange={e=>setKonfirmasiLepas(e.target.checked)}/><span>Saya telah memeriksa pengunduran diri dan memahami NIM lama akan dibatalkan.</span></label><button type="button" disabled={sibuk||alasan.trim().length<10||!konfirmasiLepas} onClick={()=>void lepas()}>Lepaskan NIM</button></div>}</>:
 <div className="v2-form"><p>NIM tersedia saat ini: <strong>{saran||'Belum memenuhi syarat'}</strong></p><p>Nomor akhir dihitung kembali saat diterbitkan untuk mencegah benturan.</p><label>Catatan pemeriksaan<textarea value={catatan} minLength={10} onChange={e=>setCatatan(e.target.value)} placeholder="Catat dasar pemeriksaan data dan pembayaran"/></label><label className="v2-check"><input type="checkbox" checked={konfirmasi} onChange={e=>setKonfirmasi(e.target.checked)}/><span>Saya sudah memeriksa keputusan penerimaan dan pembayaran kuliah pertama di sistem Keuangan UTDI.</span></label><button type="button" className="v2-primary" disabled={sibuk||!saran||catatan.trim().length<10||!konfirmasi} onClick={()=>void terbitkan()}>Tetapkan NIM dan simpan PDF</button></div>}
 </section>}</main>;
}
