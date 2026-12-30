'use client';
import {useToast} from './Toast';
import {useEffect,useMemo,useState} from 'react';
import {useOrbitBusy} from '@/components/OrbitDot';
import {createPmbClient} from '@/lib/supabase';

type Calon={id:string;dasar_seleksi:string;alumni_utdi:boolean;identitas_alumni?:string;seleksi_terverifikasi?:boolean|null;alumni_terverifikasi?:boolean|null;rincian_biaya:{ipi_awal?:number;nama_potongan_khusus?:string;potongan_ipi?:number}};

export function VerifikasiPotonganSpa({calon,selesai,admin=false}:{calon:Calon;selesai:()=>Promise<void>;admin?:boolean}){
 const toast=useToast();
 const db=useMemo(()=>createPmbClient(),[]);
 const tersimpan=calon.seleksi_terverifikasi!==null&&calon.seleksi_terverifikasi!==undefined;
 const [koreksi,setKoreksi]=useState(!tersimpan);
 const [seleksi,setSeleksi]=useState(calon.seleksi_terverifikasi??false);
 const [alumni,setAlumni]=useState(calon.alumni_terverifikasi??false);
 const [pilihanCatatan,setPilihanCatatan]=useState('');
 const [catatan,setCatatan]=useState('');
 const [sibuk,setSibuk]=useOrbitBusy('Menyimpan verifikasi potongan…');
 const [galat,setGalat]=useState('');
 const [pesan,setPesan]=useState('');
 useEffect(()=>{if(!koreksi){setSeleksi(calon.seleksi_terverifikasi??false);setAlumni(calon.alumni_terverifikasi??false)}},[calon.seleksi_terverifikasi,calon.alumni_terverifikasi,koreksi]);
 if(!calon.rincian_biaya?.ipi_awal)return null;
 const catatanFinal=pilihanCatatan==='lainnya'?catatan.trim():pilihanCatatan;
 function batal(){setSeleksi(calon.seleksi_terverifikasi??false);setAlumni(calon.alumni_terverifikasi??false);setPilihanCatatan('');setCatatan('');setGalat('');setKoreksi(false)}
 async function simpan(){setSibuk(true);setGalat('');setPesan('');try{
  const {error}=await db.rpc('verifikasi_dasar_spa',{p_pendaftaran:calon.id,p_seleksi_layak:seleksi,p_alumni_layak:calon.alumni_utdi&&alumni,p_catatan:catatanFinal});
  if(error)throw Error(error.message);
  await selesai();setPilihanCatatan('');setCatatan('');setKoreksi(false);toast('sukses','Verifikasi potongan tersimpan.');setPesan('Verifikasi tersimpan. Rekomendasi potongan dihitung ulang dan koreksi dicatat dalam riwayat.');
 }catch(e){setGalat(e instanceof Error?e.message:String(e))}finally{setSibuk(false)}}
 return <div className="v2-verifikasi">
  <h3>Verifikasi dasar potongan SPA</h3>
  <p>Dasar seleksi: <b>{calon.dasar_seleksi}</b>. {calon.alumni_utdi?`Klaim hubungan alumni UTDI: ${calon.identitas_alumni?.trim()||'identitas belum diisi'}`:'Tidak mengajukan klaim alumni.'}</p>
  {tersimpan&&!koreksi?<>
   <p className="v2-note">Tersimpan: dasar seleksi {calon.seleksi_terverifikasi?'layak':'tidak layak'}{calon.alumni_utdi?`, hubungan alumni ${calon.alumni_terverifikasi?'layak':'tidak layak'}`:''}. Koreksi dapat dilakukan sebelum tagihan kuliah pertama diproses Keuangan.</p>
   <button type="button" onClick={()=>{setKoreksi(true);setGalat('');setPesan('')}}>Koreksi verifikasi</button>
  </>:<>
   <p>Periksa dokumen dan ketentuan sebelum menandai layak. Pilih catatan pemeriksaan agar alasan keputusan tercatat.</p>
   <div className="v2-toolbar"><label className="v2-check"><input type="checkbox" checked={seleksi} onChange={e=>setSeleksi(e.target.checked)}/>Dasar seleksi layak</label>{calon.alumni_utdi&&<label className="v2-check"><input type="checkbox" checked={alumni} onChange={e=>setAlumni(e.target.checked)}/>Hubungan alumni layak</label>}</div>
   <label>Catatan pemeriksaan{tersimpan?' / alasan koreksi':''}<select value={pilihanCatatan} onChange={e=>setPilihanCatatan(e.target.value)}><option value="">Pilih catatan pemeriksaan</option><option value="Dokumen sesuai">Dokumen sesuai</option><option value="Dokumen dikoreksi">Dokumen dikoreksi</option><option value="lainnya">Lainnya</option></select></label>
   {pilihanCatatan==='lainnya'&&<label>Jelaskan hasil pemeriksaan<input value={catatan} maxLength={1000} onChange={e=>setCatatan(e.target.value)} placeholder="Tuliskan dokumen yang diperiksa dan alasan keputusan"/></label>}
   <div className="v2-editor-actions"><button className="v2-primary" type="button" disabled={sibuk||catatanFinal.length<5} onClick={()=>void simpan()}>{tersimpan?'Simpan koreksi':'Simpan verifikasi'}</button>{tersimpan&&<button type="button" disabled={sibuk} onClick={batal}>Batal</button>}</div>
  </>}
  {admin&&<p className="v2-note">Perlu mengganti nominal potongan untuk calon ini? Centang Biaya khusus pada detail calon ini, lalu isi nominal sesuai memo.</p>}
  {galat&&<p className="v2-error" role="alert">{galat}</p>}{pesan&&<p className="v2-success" role="status">{pesan}</p>}
 </div>;
}

