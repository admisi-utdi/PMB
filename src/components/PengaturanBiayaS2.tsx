'use client';
import {useOrbitBusy} from '@/components/OrbitDot';
import {useCallback,useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {InputRupiah} from './InputRupiah';

type Aturan={
 konfigurasi_id:string;kode_prodi:string;bulan_awal:number;
 potongan_alumni:number;potongan_terbaik_persen:number;potongan_lunas:number;
 potongan_lunas_gabung_alumni:boolean;potongan_terbaik_gabung_alumni:boolean;
 potongan_lunas_gabung_terbaik:boolean;
};
type Prodi={kode:string;nama:string;jenjang:string};
const uang=(n:number)=>new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(n);

export function PengaturanBiayaS2({konfigurasi,prodi,bagian='potongan'}:{bagian?:'potongan'|'pembayaran';konfigurasi:{id:string;status:string};prodi:Prodi[]}){
 const db=useMemo(()=>createPmbClient(),[]);
 const [data,setData]=useState<Aturan[]>([]);
 const [edit,setEdit]=useState<Aturan|null>(null);
 const [sibuk,setSibuk]=useOrbitBusy('Menyimpan biaya S2…'),[galat,setGalat]=useState(''),[pesan,setPesan]=useState('');
 const muat=useCallback(async()=>{
  const {data,error}=await db.from('aturan_biaya_s2').select('*').eq('konfigurasi_id',konfigurasi.id);
  if(error)throw error;
  setData((data??[]) as Aturan[]);
 },[db,konfigurasi.id]);
 useEffect(()=>{setEdit(null);void muat().catch(e=>setGalat(e.message))},[muat]);
 const tersedia=data.filter(r=>prodi.some(p=>p.kode===r.kode_prodi&&p.jenjang==='S2'));

 async function simpan(){
  if(!edit)return;
  setSibuk(true);setGalat('');setPesan('');
  try{
   const {error}=await db.rpc('simpan_aturan_biaya_s2',{
    p_konfigurasi:konfigurasi.id,p_prodi:edit.kode_prodi,p_bulan_awal:edit.bulan_awal,
    p_alumni:edit.potongan_alumni,p_terbaik:edit.potongan_terbaik_persen,p_lunas:edit.potongan_lunas,
    p_lunas_gabung_alumni:edit.potongan_lunas_gabung_alumni,
    p_terbaik_gabung_alumni:edit.potongan_terbaik_gabung_alumni,
    p_lunas_gabung_terbaik:edit.potongan_lunas_gabung_terbaik
   });
   if(error)throw error;
   await muat();setEdit(null);
   setPesan('Aturan S2 tersimpan pada rancangan. Terbitkan rancangan agar berlaku untuk calon.');
  }catch(e){setGalat(e instanceof Error?e.message:'Aturan belum tersimpan.')}
  finally{setSibuk(false)}
 }

 return <section className="aturan-s2-admin">
  <h2>{bagian==='potongan'?'Potongan S2':'Pembayaran awal S2'}</h2>
  <p>{bagian==='potongan'?'Atur nominal potongan dan pasangan manfaat yang boleh digabung. Potongan terbaik dihitung dari sisa biaya setelah potongan alumni jika keduanya digabung. Potongan pembayaran sekaligus diberikan terakhir.':'Atur jumlah bulan yang dibayar sekaligus pada tagihan awal untuk pilihan bulanan.'}</p>
  {galat&&<p className="v2-error" role="alert">{galat}</p>}
  {pesan&&<p className="v2-success" role="status">{pesan}</p>}
  {bagian==='pembayaran'?<div className="v2-scroll"><table><thead><tr><th>Program studi</th><th>Bulan dibayar di awal</th><th>Tindakan</th></tr></thead><tbody>{tersedia.map(r=><tr key={r.kode_prodi}><th>{prodi.find(p=>p.kode===r.kode_prodi)?.nama}</th><td>{edit?.kode_prodi===r.kode_prodi?<input aria-label="Jumlah bulan dibayar di awal" type="number" min="1" max="12" value={edit.bulan_awal} onChange={e=>setEdit({...edit,bulan_awal:Number(e.target.value)})}/>:r.bulan_awal+' bulan'}</td><td>{edit?.kode_prodi===r.kode_prodi?<div className="v2-row-actions"><button disabled={sibuk} onClick={()=>void simpan()}>Simpan</button><button disabled={sibuk} onClick={()=>setEdit(null)}>Batal</button></div>:<button disabled={sibuk||konfigurasi.status!=='rancangan'} onClick={()=>setEdit({...r})}>Edit</button>}</td></tr>)}</tbody></table></div>:<div className="aturan-s2-daftar">{tersedia.map(r=>{
   const aktif=edit?.kode_prodi===r.kode_prodi;
   const nilai=aktif?edit:r;
   return <article className="aturan-s2-kartu" key={r.kode_prodi}>
    <h3>{prodi.find(p=>p.kode===r.kode_prodi)?.nama??r.kode_prodi}</h3>
    <div className="aturan-s2-nilai">
     <label>Alumni UTDI (Rp){aktif?<InputRupiah label="Potongan alumni S2" nilai={edit.potongan_alumni} ubah={v=>setEdit({...edit,potongan_alumni:v??0})}/>:<strong>{uang(r.potongan_alumni)}</strong>}</label>
     <label>Lulusan terbaik (%){aktif?<input aria-label="Potongan lulusan terbaik persen" type="number" min="0" max="100" step="0.01" value={edit.potongan_terbaik_persen} onChange={e=>setEdit({...edit,potongan_terbaik_persen:Number(e.target.value)})}/>:<strong>{r.potongan_terbaik_persen}%</strong>}</label>
     <label>Pembayaran sekaligus (Rp){aktif?<InputRupiah label="Potongan S2 untuk pembayaran sekaligus" nilai={edit.potongan_lunas} ubah={v=>setEdit({...edit,potongan_lunas:v??0})}/>:<strong>{uang(r.potongan_lunas)}</strong>}</label>
    </div>
    <h4>Kombinasi yang diizinkan</h4>
    <div className="aturan-s2-kombinasi">
     <label className="v2-check"><input type="checkbox" disabled={!aktif} checked={nilai.potongan_terbaik_gabung_alumni} onChange={e=>aktif&&setEdit({...edit,potongan_terbaik_gabung_alumni:e.target.checked})}/><span>Alumni + lulusan terbaik</span></label>
     <label className="v2-check"><input type="checkbox" disabled={!aktif} checked={nilai.potongan_lunas_gabung_alumni} onChange={e=>aktif&&setEdit({...edit,potongan_lunas_gabung_alumni:e.target.checked})}/><span>Alumni + pembayaran sekaligus</span></label>
     <label className="v2-check"><input type="checkbox" disabled={!aktif} checked={nilai.potongan_lunas_gabung_terbaik} onChange={e=>aktif&&setEdit({...edit,potongan_lunas_gabung_terbaik:e.target.checked})}/><span>Lulusan terbaik + pembayaran sekaligus</span></label>
    </div>
    <small>Ketiganya digabung hanya jika semua pasangan di atas diizinkan. Total potongan tidak dapat melebihi biaya kuliah.</small>
    <div className="v2-row-actions">{aktif?<><button disabled={sibuk} onClick={()=>void simpan()}>Simpan</button><button disabled={sibuk} onClick={()=>setEdit(null)}>Batal</button></>:<button disabled={sibuk||konfigurasi.status!=='rancangan'} onClick={()=>setEdit({...r})}>Edit potongan</button>}</div>
   </article>
  })}</div>}
  <small>Tarif SPP per bulan dan lama studi diatur pada tab Tarif Prodi. Pengaturan ini mengikuti versi PMB yang dipilih.</small>
 </section>;
}

