import {akhirGelombang,statusGelombang,tanggalWib,type Gelombang} from '@/lib/landing-wave';

export function LandingWaves({waves,loading}:{waves:Gelombang[];loading:boolean}){
 return <div className="landing-waves" id="gelombang">
  {loading?<p role="status">Memuat jadwal gelombang…</p>:waves.length?<div className="landing-waves-table-wrap"><table>
   <caption>Jadwal gelombang mengikuti waktu Indonesia Barat.</caption>
   <thead><tr><th>Gelombang</th><th>Mulai</th><th>Selesai</th><th>Status</th></tr></thead>
   <tbody>{waves.filter(w=>w.aktif).map(w=><tr key={w.id} className={statusGelombang(w)==='Aktif'?'is-current':undefined}><th scope="row">{w.nama}</th><td data-label="Mulai">{tanggalWib(w.mulai)}</td><td data-label="Selesai">{akhirGelombang(w.selesai)}</td><td data-label="Status"><span className="landing-waves-status">{statusGelombang(w)}</span></td></tr>)}</tbody>
  </table></div>:<p>Jadwal gelombang belum diterbitkan.</p>}
 </div>;
}
