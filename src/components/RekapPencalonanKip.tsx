'use client';

import {useState} from 'react';
import {pemicuDetailCalon,type BukaDetailCalon} from './ModalDetailCalon';
import styles from './ProsesPmb.module.css';
import {AksiPenerimaanKip,type KonfirmasiPmbKip,type StatusPmbKip} from './PenerimaanKip';
import {BadgeCheck} from 'lucide-react';

const jenisKip={reguler:'Reguler',aspirasi:'Aspirasi',kosong:'Belum dipilih'};
const tahapKip={semua:'Semua',dicalonkan:'Dicalonkan',ditetapkan:'Ditetapkan',mundur:'Mundur',tidak_lolos:'Tidak lolos'};
type Tahap=keyof typeof tahapKip;
export type PencalonanKip=StatusPmbKip&{
  id:string;nomor:string;nama:string;nik:string|null;jenis_kip:'reguler'|'aspirasi'|null;desil:string|null;
  prodi_dicalonkan:string;dicalonkan_pada:string;ditetapkan_pada:string|null;status:Exclude<Tahap,'semua'>;
};
const tanggal=new Intl.DateTimeFormat('id-ID',{day:'numeric',month:'short',year:'numeric',timeZone:'Asia/Jakarta'});
const kolom=['No. PMB','Nama calon','NIK','Jenis KIP','Desil','Prodi pencalonan','Tgl. pencalonan','Tgl. penetapan','Status KIP / PMB'];

export function RekapPencalonanKip({daftar,namaProdi,perHalaman,bukaDetail,terima}:{
  daftar:PencalonanKip[];namaProdi:(kode:string)=>string;perHalaman:number;bukaDetail:BukaDetailCalon;terima:KonfirmasiPmbKip;
}){
  const [jenis,setJenis]=useState('');
  const [prodi,setProdi]=useState('');
  const [cari,setCari]=useState('');
  const [status,setStatus]=useState<Tahap>('semua');
  const [halaman,setHalaman]=useState(0);
  const opsiProdi=Array.from(new Set(daftar.map(c=>c.prodi_dicalonkan))).sort((a,b)=>namaProdi(a).localeCompare(namaProdi(b),'id'));
  const kata=cari.trim().toLowerCase();
  const sesuai=daftar.filter(c=>(!jenis||(c.jenis_kip??'kosong')===jenis)&&(!prodi||c.prodi_dicalonkan===prodi)
    &&(!kata||(c.nomor+' '+c.nama+' '+(c.nik??'')).toLowerCase().includes(kata)));
  const hasil=status==='semua'?sesuai:sesuai.filter(c=>c.status===status);
  const jumlahHalaman=Math.max(1,Math.ceil(hasil.length/perHalaman));
  const aktif=Math.min(halaman,jumlahHalaman-1);
  const awal=aktif*perHalaman;
  function pindah(tombol:HTMLButtonElement,tujuan:number){
    setHalaman(tujuan);
    tombol.closest('section')?.scrollIntoView({block:'start'});
  }
  return <section className="v2-panel" aria-label="Rekap pencalonan dan penetapan">
    <h2>Pencalonan dan penetapan KIP</h2>
    <p className={styles.hint}>Setiap calon dihitung sekali sesuai status terakhir. Penerimaan PMB diproses terpisah setelah penetapan KIP.</p>
    <div className="kip-filter-rekap">
      <label>Jenis KIP<select value={jenis} onChange={e=>{setJenis(e.target.value);setHalaman(0)}}>
        <option value="">Semua jenis</option>
        {Object.entries(jenisKip).map(([k,label])=><option key={k} value={k}>{label}</option>)}
      </select></label>
      <label>Prodi pencalonan<select value={prodi} onChange={e=>{setProdi(e.target.value);setHalaman(0)}}>
        <option value="">Semua prodi</option>
        {opsiProdi.map(k=><option key={k} value={k}>{namaProdi(k)}</option>)}
      </select></label>
      <label>Cari calon<input type="search" placeholder="Nama atau nomor PMB" value={cari}
        onChange={e=>{setCari(e.target.value);setHalaman(0)}}/></label>
    </div>
    <div className={styles.groups+' kip-filter-status'} role="group" aria-label="Status KIP">
      {(Object.keys(tahapKip) as Tahap[]).map(k=>{
        const jumlah=k==='semua'?sesuai.length:sesuai.filter(c=>c.status===k).length;
        if(k==='tidak_lolos'&&!jumlah&&status!==k)return null;
        return <button key={k} type="button" aria-pressed={status===k} onClick={()=>{setStatus(k);setHalaman(0)}}>
          {tahapKip[k]}<span className={styles.count}>{jumlah}</span>
        </button>;
      })}
    </div>
    {!hasil.length?<p role="status">{daftar.length?'Tidak ada calon yang sesuai dengan filter.':'Belum ada pencalonan KIP untuk tahun akademik ini.'}</p>:<>
      <div className="v2-scroll"><table aria-label="Rekap KIP" className="portal-responsive-table kip-rekap">
        <colgroup>{[8,15,15,9,7,15,10,10,11].map((w,i)=><col key={i} style={{width:w+'%'}}/>)}</colgroup>
        <thead><tr>{kolom.map(label=><th key={label} scope="col">{label}</th>)}</tr></thead>
        <tbody>{hasil.slice(awal,awal+perHalaman).map(c=>{
          const detail=pemicuDetailCalon({id:c.id,nama:c.nama,nomor:c.nomor,tambahan:{
            'Jenis KIP':jenisKip[c.jenis_kip??'kosong'],Desil:c.desil,'Prodi pencalonan':namaProdi(c.prodi_dicalonkan),
            'Status KIP':tahapKip[c.status],
          }},bukaDetail);
          return <tr key={c.id} {...detail.baris}>
          <td data-label="No. PMB">{c.nomor}</td>
          <th data-label="Nama calon" scope="row">{detail.nama}</th><td data-label="NIK">{c.nik||'—'}</td>
          <td data-label="Jenis KIP">{jenisKip[c.jenis_kip??'kosong']}</td>
          <td data-label="Desil">{c.desil||'—'}</td>
          <td data-label="Prodi pencalonan">{namaProdi(c.prodi_dicalonkan)}</td>
          <td data-label="Tgl. pencalonan">{tanggal.format(new Date(c.dicalonkan_pada))}</td>
          <td data-label="Tgl. penetapan">{c.ditetapkan_pada?tanggal.format(new Date(c.ditetapkan_pada)):'—'}</td>
          <td data-label="Status KIP / PMB"><div className={'kip-rekap-status'+(c.status_pmb==='diterima'?' kip-rekap-icons':'')}><span className={c.status==='ditetapkan'?'kip-status-icon kip-status-kip':undefined} role={c.status==='ditetapkan'?'img':undefined} aria-label={c.status==='ditetapkan'?'KIP ditetapkan':undefined} title={c.status==='ditetapkan'?'KIP ditetapkan':undefined}>{c.status==='ditetapkan'?<BadgeCheck size={20} aria-hidden="true"/>:tahapKip[c.status]}</span>
            {c.status==='ditetapkan'&&<AksiPenerimaanKip calon={c} konfirmasi={terima} ringkas/>}
          </div></td>
        </tr>})}</tbody>
      </table></div>
      <div role="navigation" aria-label="Halaman rekap KIP" className="nim-pagination">
        <span aria-live="polite">{awal+1}–{Math.min(awal+perHalaman,hasil.length)} dari {hasil.length} calon · Halaman {aktif+1} dari {jumlahHalaman}</span>
        <div>
          <button type="button" disabled={aktif===0} onClick={e=>pindah(e.currentTarget,aktif-1)}>Sebelumnya</button>
          <button type="button" disabled={aktif+1>=jumlahHalaman} onClick={e=>pindah(e.currentTarget,aktif+1)}>Berikutnya</button>
        </div>
      </div>
    </>}
  </section>;
}
