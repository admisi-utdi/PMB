'use client';

import {useEffect,useRef,useState} from 'react';
import type {createPmbClient} from '@/lib/supabase';
import {pesanPembiayaanKip} from '@/lib/pembayaran-pmb';
import {labelTarifPenggantiKip} from '@/lib/progres-kip';
import {ConfirmDialog} from './ConfirmDialog';
import {formatNominal} from '@/lib/format-rupiah';
import {useAkunPortal} from './PortalShell';
import type {StatusPmbKip} from './PenerimaanKip';

type Calon=Pick<StatusPmbKip,'id'|'nomor'|'nama'|'status_pmb'|'hasil_pembiayaan'>&{
  verifikasi_tarif_kip?:string|null;persetujuan_subsidi_kip?:string|null;biaya_berkala?:number|null;ditetapkan_pada?:string|null;nim?:string|null;
  mundur_pada?:string|null;pmb_mundur?:boolean;
};
type Subsidi={
  paket_id:string;biaya_berkala:number;ipi:number;kemahasiswaan:number;bulan_awal:number;tagihan_pertama:number;
};
function tarifLengkap(data:Subsidi|null):data is Subsidi{
  return !!data?.paket_id&&[data.biaya_berkala,data.bulan_awal,data.tagihan_pertama].every(n=>Number.isSafeInteger(n)&&n>0)
    &&[data.ipi,data.kemahasiswaan].every(n=>Number.isSafeInteger(n)&&n>=0);
}

type Props={
  db:ReturnType<typeof createPmbClient>;calon:Calon;edit:boolean;diblokir:boolean;selesai:(pesan:string)=>void;
};

// Bagikan izin, validasi, dan dialog yang sama dengan tombol di detail pendaftaran.
export function useTidakLolosKip({db,calon:c,edit,diblokir,selesai}:Props){
  const akun=useAkunPortal();
  const [buka,setBuka]=useState(false),[sibuk,setSibuk]=useState(false),[galat,setGalat]=useState('');
  const [catatan,setCatatan]=useState(''),[tarif,setTarif]=useState('');
  const [subsidi,setSubsidi]=useState<Subsidi|null>();
  const ditolak=c.verifikasi_tarif_kip==='subsidi'&&c.persetujuan_subsidi_kip==='ditolak';
  const verifikasi=c.verifikasi_tarif_kip==='menunggu'||ditolak;
  const memproses=useRef(false);
  useEffect(()=>{
    if(!buka||!verifikasi||ditolak||!c.id||akun?.peran!=='admin')return;
    let aktif=true;
    void db.rpc('pratinjau_subsidi_kip_pmb',{p_pendaftaran:c.id}).then(({data,error})=>{
      if(aktif)setSubsidi(!error&&tarifLengkap(data)?data:null);
    },()=>{if(aktif)setSubsidi(null)});
    return ()=>{aktif=false};
  },[akun?.peran,buka,c.id,db,ditolak,verifikasi]);
  if(!c.id||c.ditetapkan_pada||c.mundur_pada||c.pmb_mundur)return {};
  const pengganti=labelTarifPenggantiKip(c.verifikasi_tarif_kip,c.biaya_berkala);
  if(!ditolak&&(c.hasil_pembiayaan==='tidak_lolos'||pengganti))return {status:<>
    <strong>Tidak lolos</strong>{pengganti&&<small>{pengganti}</small>}
    {c.verifikasi_tarif_kip==='subsidi'&&<small>{c.persetujuan_subsidi_kip==='setuju'?'Calon bersedia · lanjutkan penerimaan PMB':'Menunggu jawaban calon'}</small>}
  </>};
  if(c.nim||(!ditolak&&c.hasil_pembiayaan!=='menunggu')||!['dikirim','diperiksa'].includes(c.status_pmb??''))return {};
  if(!verifikasi&&!edit)return {};
  if(verifikasi&&akun?.peran!=='admin')return {status:<><strong>Tidak lolos</strong><small>Menunggu verifikasi tarif oleh Admin</small></>};
  const label=ditolak?'Pilih Mandiri normal':verifikasi?'Verifikasi tarif':'Tidak lolos';
  const aksi={label,ariaLabel:label+' · '+c.nama,danger:!verifikasi,disabled:diblokir||sibuk,
    title:diblokir?'Simpan perubahan seleksi terlebih dahulu.':label,onSelect:()=>setBuka(true)};
  function tutup(){
    setBuka(false);setGalat('');setTarif('');setCatatan('');setSubsidi(undefined);
  }
  async function simpan(){
    if(memproses.current||diblokir||!c.id)return;
    if(verifikasi&&!labelTarifPenggantiKip(ditolak?'normal':tarif)){setGalat('Pilih tarif yang sudah diverifikasi.');return;}
    if(verifikasi&&tarif==='subsidi'&&!subsidi){setGalat('Tarif subsidi belum tersedia.');return;}
    if(catatan.trim().length<5){setGalat('Masukkan catatan minimal 5 karakter.');return;}
    memproses.current=true;
    setSibuk(true);setGalat('');
    try{
      const dasar={p_pendaftaran:c.id,p_catatan:catatan.trim()};
      const {error}=verifikasi
        ?await db.rpc('verifikasi_tarif_kip',{...dasar,p_tarif:ditolak?'normal':tarif})
        :await db.rpc('tetapkan_hasil_paket',{...dasar,p_hasil:'tidak_lolos',p_paket_tujuan:null});
      if(error)throw Error(pesanPembiayaanKip(error.message));
      tutup();
      selesai(verifikasi
        ?ditolak?'Mandiri normal untuk '+c.nama+' tersimpan. Lanjutkan pemeriksaan penerimaan di Ringkasan proses.':
          'Tarif '+labelTarifPenggantiKip(tarif,subsidi?.biaya_berkala)+' untuk '+c.nama+' tersimpan. '+(tarif==='subsidi'?'Tunggu persetujuan calon sebelum penerimaan PMB.':'Lanjutkan pemeriksaan penerimaan di Ringkasan proses.')
        :c.nama+' tidak lolos KIP. Lanjutkan dengan verifikasi tarif oleh Admin.');
    }catch(error){
      setGalat(error instanceof Error?error.message:'Keputusan belum dapat disimpan. Muat ulang untuk memeriksa status.');
    }finally{
      memproses.current=false;setSibuk(false);
    }
  }
  const dialog=buka&&<div data-sedang-edit="true" onClick={e=>e.stopPropagation()} style={{textAlign:'left'}}>
      <ConfirmDialog open title={ditolak?'Tetapkan Mandiri normal?':verifikasi?'Tentukan tarif setelah seleksi KIP':'Nyatakan tidak lolos KIP?'}
        description={ditolak?'Calon menolak Subsidi 500. Tarif Mandiri normal akan berlaku, lalu keputusan penerimaan PMB dapat diproses.':verifikasi?'Subsidi 500 memerlukan persetujuan calon sebelum diterima di PMB. Tagihan terbit setelah keputusan penerimaan.':'Seleksi dan unggahan KIP ditutup. Pendaftaran PMB tetap berjalan setelah Admin memverifikasi tarif.'}
        confirmLabel={ditolak?'Tetapkan Mandiri normal':verifikasi?'Tetapkan tarif':'Nyatakan tidak lolos'} danger={!verifikasi}
        onCancel={tutup} onConfirm={()=>void simpan()} busy={sibuk}>
        <dl className="kip-konfirmasi">
          <div><dt>Nama calon</dt><dd>{c.nama}</dd></div>
          <div><dt>No. PMB</dt><dd>{c.nomor}</dd></div>
        </dl>
        {verifikasi&&!ditolak&&<label>Tarif setelah verifikasi
          <select required disabled={sibuk} value={tarif} onChange={e=>{setTarif(e.target.value);setGalat('')}}>
            <option value="">Pilih tarif</option>
            <option value="subsidi" disabled={!subsidi}>{subsidi?'Subsidi · '+labelTarifPenggantiKip('subsidi',subsidi.biaya_berkala):'Subsidi'}</option>
            <option value="normal">Mandiri normal</option>
          </select>
        </label>}
        {verifikasi&&!ditolak&&tarif!=='normal'&&(subsidi?
          <dl className="kip-konfirmasi kip-konfirmasi-seleksi" aria-label="Pratinjau subsidi">
            {subsidi.ipi>0&&<div><dt>IPI</dt><dd>Rp{formatNominal(subsidi.ipi)}</dd></div>}
            {subsidi.kemahasiswaan>0&&<div><dt>Kemahasiswaan</dt><dd>Rp{formatNominal(subsidi.kemahasiswaan)}</dd></div>}
            <div><dt>SPP awal</dt><dd>Rp{formatNominal(subsidi.biaya_berkala)} × {subsidi.bulan_awal} bulan</dd></div>
            <div><dt>Total awal</dt><dd>Rp{formatNominal(subsidi.tagihan_pertama)}</dd></div>
          </dl>
          :<p role="status">{subsidi===undefined?'Memuat tarif subsidi…':'Tarif subsidi belum tersedia. Periksa paket prodi dan gelombang calon atau pilih Mandiri normal.'}</p>)}
        <label>{verifikasi?'Catatan verifikasi':'Alasan tidak lolos KIP'}
          <textarea required minLength={5} maxLength={1000} rows={3} disabled={sibuk} value={catatan}
            placeholder="Minimal 5 karakter" onChange={e=>{setCatatan(e.target.value);setGalat('')}}/>
        </label>
        {galat&&<p role="alert" className="v2-error">{galat}</p>}
      </ConfirmDialog>
    </div>;
  return {status:verifikasi&&<strong>Tidak lolos</strong>,aksi,dialog};
}

export function AksiTidakLolosKip(props:Props){
  const {status,aksi,dialog}=useTidakLolosKip(props);
  return <>{status}
    {aksi&&<button type="button" className={aksi.danger?'v2-danger':'v2-primary'}
      disabled={aksi.disabled} title={aksi.title} aria-label={aksi.ariaLabel}
      aria-haspopup="dialog" onClick={aksi.onSelect}>{aksi.label}</button>}
    {dialog}</>;
}

