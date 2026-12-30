'use client';

import {useRef,useState} from 'react';
import type {createPmbClient} from '@/lib/supabase';
import {pesanPembiayaanKip} from '@/lib/pembayaran-pmb';
import {labelTarifPenggantiKip} from '@/lib/progres-kip';
import {ConfirmDialog} from './ConfirmDialog';
import {useAkunPortal} from './PortalShell';
import type {StatusPmbKip} from './PenerimaanKip';

type Calon=Pick<StatusPmbKip,'id'|'nomor'|'nama'|'status_pmb'|'hasil_pembiayaan'>&{
  verifikasi_tarif_kip?:string|null;ditetapkan_pada?:string|null;nim?:string|null;
  mundur_pada?:string|null;pmb_mundur?:boolean;
};

export function AksiTidakLolosKip({db,calon:c,edit,diblokir,selesai}:{
  db:ReturnType<typeof createPmbClient>;calon:Calon;edit:boolean;diblokir:boolean;selesai:(pesan:string)=>void;
}){
  const akun=useAkunPortal();
  const [buka,setBuka]=useState(false),[sibuk,setSibuk]=useState(false),[galat,setGalat]=useState('');
  const [catatan,setCatatan]=useState(''),[tarif,setTarif]=useState('');
  const memproses=useRef(false);
  if(!c.id||c.ditetapkan_pada||c.mundur_pada||c.pmb_mundur)return null;
  const pengganti=labelTarifPenggantiKip(c.verifikasi_tarif_kip);
  if(c.hasil_pembiayaan==='tidak_lolos'||pengganti)return <>
    <strong>Tidak lolos</strong>{pengganti&&<small>{pengganti}</small>}
  </>;
  if(c.nim||c.hasil_pembiayaan!=='menunggu'||!['dikirim','diperiksa'].includes(c.status_pmb??''))return null;
  const verifikasi=c.verifikasi_tarif_kip==='menunggu';
  if(!verifikasi&&!edit)return null;
  if(verifikasi&&akun?.peran!=='admin')return <><strong>Tidak lolos</strong><small>Menunggu verifikasi tarif oleh Admin</small></>;
  const aksi=verifikasi?'Verifikasi tarif':'Tidak lolos';
  function tutup(){
    setBuka(false);setGalat('');setTarif('');setCatatan('');
  }
  async function simpan(){
    if(memproses.current||diblokir||!c.id)return;
    if(verifikasi&&!labelTarifPenggantiKip(tarif)){setGalat('Pilih tarif yang sudah diverifikasi.');return;}
    if(catatan.trim().length<5){setGalat('Masukkan catatan minimal 5 karakter.');return;}
    memproses.current=true;
    setSibuk(true);setGalat('');
    try{
      const dasar={p_pendaftaran:c.id,p_catatan:catatan.trim()};
      const {error}=verifikasi
        ?await db.rpc('verifikasi_tarif_kip',{...dasar,p_tarif:tarif})
        :await db.rpc('tetapkan_hasil_paket',{...dasar,p_hasil:'tidak_lolos',p_paket_tujuan:null});
      if(error)throw Error(pesanPembiayaanKip(error.message));
      tutup();
      selesai(verifikasi
        ?'Tarif '+labelTarifPenggantiKip(tarif)+' untuk '+c.nama+' tersimpan. Lanjutkan pemeriksaan penerimaan di Ringkasan proses.'
        :c.nama+' tidak lolos KIP. Lanjutkan dengan verifikasi tarif oleh Admin.');
    }catch(error){
      setGalat(error instanceof Error?error.message:'Keputusan belum dapat disimpan. Muat ulang untuk memeriksa status.');
    }finally{
      memproses.current=false;setSibuk(false);
    }
  }
  return <>
    {verifikasi&&<strong>Tidak lolos</strong>}
    <button type="button" className={verifikasi?'v2-primary':'v2-danger'}
      disabled={diblokir||sibuk} title={diblokir?'Simpan perubahan seleksi terlebih dahulu.':aksi}
      aria-label={aksi+' · '+c.nama} aria-haspopup="dialog" onClick={()=>setBuka(true)}>{aksi}</button>
    {buka&&<div data-sedang-edit="true" onClick={e=>e.stopPropagation()} style={{textAlign:'left'}}>
      <ConfirmDialog open title={verifikasi?'Tentukan tarif setelah seleksi KIP':'Nyatakan tidak lolos KIP?'}
        description={verifikasi?'Tagihan registrasi terbit setelah calon diterima di PMB.':'Seleksi dan unggahan KIP ditutup. Pendaftaran PMB tetap berjalan setelah Admin memverifikasi tarif.'}
        confirmLabel={verifikasi?'Tetapkan tarif':'Nyatakan tidak lolos'} danger={!verifikasi}
        onCancel={tutup} onConfirm={()=>void simpan()} busy={sibuk}>
        <dl className="kip-konfirmasi">
          <div><dt>Nama calon</dt><dd>{c.nama}</dd></div>
          <div><dt>No. PMB</dt><dd>{c.nomor}</dd></div>
        </dl>
        {verifikasi&&<label>Tarif setelah verifikasi
          <select required disabled={sibuk} value={tarif} onChange={e=>{setTarif(e.target.value);setGalat('')}}>
            <option value="">Pilih tarif</option>
            <option value="subsidi">Rp500.000 per bulan</option>
            <option value="normal">Mandiri normal</option>
          </select>
        </label>}
        <label>{verifikasi?'Catatan verifikasi':'Alasan tidak lolos KIP'}
          <textarea required minLength={5} maxLength={1000} rows={3} disabled={sibuk} value={catatan}
            placeholder="Minimal 5 karakter" onChange={e=>{setCatatan(e.target.value);setGalat('')}}/>
        </label>
        {galat&&<p role="alert" className="v2-error">{galat}</p>}
      </ConfirmDialog>
    </div>}
  </>;
}
