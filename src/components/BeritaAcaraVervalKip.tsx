'use client';

import {useEffect,useState} from 'react';
import type {createPmbClient} from '@/lib/supabase';
import {useToast} from './Toast';
import {LampiranBeritaAcaraKip} from './LampiranBeritaAcaraKip';
import styles from './BeritaAcaraVervalKip.module.css';

type Klien=ReturnType<typeof createPmbClient>;
type Jenis='reguler'|'aspirasi';
type Rekap={prioritas:number[][];akreditasi:number[];belum_terklasifikasi:number[];
  belum_akreditasi:number;jenis_belum_diatur:number};

const barisPrioritas=['Data Pendaftar','Data lolos verval'];
const kolomPrioritas:Record<Jenis,string[]>={
  reguler:['Desil 1–4 + PIP SMA','Desil 1–4','Desil >4','Non Desil, Penghasilan ≤UMP / Panti Asuhan','Total'],
  aspirasi:['Prioritas A (Eks-KIP SMA, DTSEN ≤D4)','Prioritas B.1 (DTSEN ≤D4)',
    'Prioritas B.2 (KIP SMA, Desil 5–10/Tanpa DTSEN)','Prioritas B.3 (Penghasilan ≤UMP)','Total'],
};
const kolomAkreditasi=['Total Lolos Verval','Akreditasi A/Unggul/Internasional','Akreditasi B/Baik Sekali','Akreditasi C/Baik'];
const angka=(value:unknown)=>typeof value==='number'&&Number.isSafeInteger(value)&&value>=0?value:0;
const esc=(s:string)=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');

function bacaRekap(value:unknown):Rekap{
  const v=value as Partial<Rekap>|null;
  return {prioritas:[0,1].map(i=>Array.from({length:5},(_,j)=>angka(v?.prioritas?.[i]?.[j]))),
    akreditasi:Array.from({length:4},(_,j)=>angka(v?.akreditasi?.[j])),
    belum_terklasifikasi:[0,1].map(i=>angka(v?.belum_terklasifikasi?.[i])),
    belum_akreditasi:angka(v?.belum_akreditasi),jenis_belum_diatur:angka(v?.jenis_belum_diatur)};
}

export function BeritaAcaraVervalKip({db,tahun}:{db:Klien;tahun:number}){
  const toast=useToast();
  const [jenis,setJenis]=useState<Jenis>('reguler');
  const [rekap,setRekap]=useState<Rekap|null>(null);
  const [memuat,setMemuat]=useState(true);
  const [galat,setGalat]=useState('');
  const [versi,setVersi]=useState(0);

  useEffect(()=>{
    let hidup=true;
    setMemuat(true);setGalat('');
    void db.rpc('rekap_ba_verval_kip_pmb',{p_tahun:tahun,p_jenis:jenis}).then(({data,error})=>{
      if(!hidup)return;
      if(error){setGalat(error.message);setRekap(null);}else setRekap(bacaRekap(data));
      setMemuat(false);
    });
    return()=>{hidup=false};
  },[db,tahun,jenis,versi]);

  async function salin(kolom:string[],baris:(string|number)[][],nama:string){
    const tsv=[kolom,...baris].map(row=>row.join('\t')).join('\n');
    try{
      if(navigator.clipboard?.write&&typeof ClipboardItem!=='undefined'){
        const html='<table><thead><tr>'+kolom.map(cell=>'<th>'+esc(cell)+'</th>').join('')+'</tr></thead><tbody>'+
          baris.map(row=>'<tr>'+row.map(cell=>'<td>'+esc(String(cell))+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
        await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([html],{type:'text/html'}),
          'text/plain':new Blob([tsv],{type:'text/plain'})})]);
      }else await navigator.clipboard.writeText(tsv);
      toast('sukses',nama+' disalin. Tempel ke dokumen Berita Acara.');
    }catch{toast('galat','Gagal menyalin. Pilih dan salin angka pada tabel secara manual.');}
  }

  return <section className={'v2-panel '+styles.panel} aria-label="Berita Acara Verval KIP">
    <div className={styles.kepala}>
      <div><h2>Rekap Berita Acara Verval</h2><p>TA {tahun}/{tahun+1} · Angka dihitung otomatis untuk disalin ke dokumen Bapak.</p></div>
      <div className={styles.pilih} role="group" aria-label="Jenis KIP">
        {(['reguler','aspirasi'] as const).map(item=><button key={item} type="button" className={jenis===item?'v2-primary':''}
          aria-pressed={jenis===item} onClick={()=>setJenis(item)}>{item==='reguler'?'Reguler':'Aspirasi'}</button>)}
        <button type="button" onClick={()=>setVersi(v=>v+1)} disabled={memuat}>Muat ulang</button>
      </div>
    </div>
    {memuat?<p role="status">Menghitung rekap…</p>:galat?<p className="v2-error" role="alert">{galat}</p>:rekap&&<>
      <p className="v2-note">Data Pendaftar mencakup seluruh peserta impor Web KIP berjenis {jenis}, termasuk yang belum mendaftar PMB UTDI. Data lolos verval menghitung yang sudah Ditetapkan.</p>
      {rekap.jenis_belum_diatur>0&&<p className="v2-note">{rekap.jenis_belum_diatur} peserta impor tahun ini belum ditetapkan jenis KIP dan belum masuk rekap Reguler/Aspirasi.</p>}
      <section className={styles.bagian} aria-labelledby="judul-prioritas">
        <div className={styles.kepala}><h3 id="judul-prioritas">Rekap prioritas · {jenis==='reguler'?'Reguler':'Aspirasi'}</h3>
          <button type="button" onClick={()=>void salin(['Jumlah mahasiswa',...kolomPrioritas[jenis]],
            barisPrioritas.map((label,i)=>[label,...rekap.prioritas[i]]),'Rekap prioritas')}>Salin tabel</button></div>
        <div className="v2-scroll"><table className={styles.tabel}><thead><tr><th scope="col">Jumlah mahasiswa</th>
          {kolomPrioritas[jenis].map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{barisPrioritas.map((label,i)=><tr key={label}><th scope="row">{label}</th>
            {kolomPrioritas[jenis].map((kolom,j)=><td key={kolom}><span className={styles.labelHp}>{kolom}</span>
              <strong>{rekap.prioritas[i][j].toLocaleString('id-ID')}</strong></td>)}</tr>)}</tbody></table></div>
        {rekap.belum_terklasifikasi.some(Boolean)&&<p className="v2-note">Belum terklasifikasi: {rekap.belum_terklasifikasi[0]} pendaftar, {rekap.belum_terklasifikasi[1]} lolos verval. Angka ini tetap masuk kolom Total. Kategori penghasilan memerlukan berkas yang sudah dinyatakan sesuai; jangan masukkan ke B.3 tanpa bukti.</p>}
      </section>
      <section className={styles.bagian} aria-labelledby="judul-akreditasi">
        <div className={styles.kepala}><h3 id="judul-akreditasi">Rekap akreditasi prodi</h3>
          <button type="button" onClick={()=>void salin(kolomAkreditasi,[rekap.akreditasi],'Rekap akreditasi')}>Salin tabel</button></div>
        <div className="v2-scroll"><table className={styles.tabel}><thead><tr>{kolomAkreditasi.map(label=><th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody><tr>{kolomAkreditasi.map((label,i)=><td key={label}><span className={styles.labelHp}>{label}</span>
            <strong>{rekap.akreditasi[i].toLocaleString('id-ID')}</strong></td>)}</tr></tbody></table></div>
        {rekap.belum_akreditasi>0&&<p className="v2-note">{rekap.belum_akreditasi} peserta lolos verval belum memiliki kategori akreditasi prodi. Isi pengaturan di bawah sebelum menyalin angka ke dokumen.</p>}
      </section>
    </>}
    <LampiranBeritaAcaraKip db={db} tahun={tahun} jenis={jenis} onAkreditasiTersimpan={()=>setVersi(v=>v+1)}/>
  </section>;
}

