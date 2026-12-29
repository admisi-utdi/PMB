import {formatNominal} from './InputRupiah';
import {labelKomponenPaket} from '@/lib/paket-label';

export type Quote={verifikasi_tarif_kip?:string;paket_id:string;gelombang_id:string;nama_paket:string;kelompok:string;program:string;hasil:string;jalur:string;kategori_rpl:string|null;kelas:string;biaya_daftar:number;ipi_awal:number;kemahasiswaan:number;anvullen_per_sks:number;sks_anvullen:number|null;biaya_berkala:number;satuan_berkala:string;bulan_awal?:number;tagihan_pertama:number|null;rincian:{kode:string;nama:string;nominal:number|null}[];menunggu_asesmen:boolean;menunggu_hasil:boolean;pembayar:string};
const rp=(n:number|null|undefined)=>n==null?'Menunggu asesmen':'Rp'+formatNominal(n);

export function RincianPaket({harga}:{harga:Quote}){
 if(harga.verifikasi_tarif_kip==='menunggu')return <div className="paket-status-kip"><strong>KIP tidak lolos · Menunggu verifikasi tarif</strong><p>Admin sedang memeriksa kelayakan tarif Rp500.000 per bulan atau Mandiri normal.</p></div>;
 if(harga.kelompok==='kip'&&harga.hasil==='menunggu')return <div className="paket-status-kip"><strong>KIP diajukan · menunggu hasil seleksi</strong><p>Biaya pendaftaran <strong>{harga.biaya_daftar===0?'gratis (Rp0)':rp(harga.biaya_daftar)}</strong>. Tagihan kuliah menunggu hasil seleksi. Jika lolos, biaya kuliah Rp0. Jika tidak lolos, admin memeriksa kelayakan tarif Rp500.000 per bulan atau Mandiri normal.</p></div>;
 const bulanan=harga.satuan_berkala==='bulan'&&harga.biaya_berkala>0;
 return <div className="paket-rincian">
  <div className="paket-biaya-utama"><article><small>Saat formulir dikirim</small><strong>{rp(harga.biaya_daftar)}</strong><span>Biaya pendaftaran, jika berlaku</span></article><article><small>IPI satu kali</small><strong>{rp(harga.ipi_awal)}</strong><span>Tidak dicicil</span></article><article><small>SPP</small><strong>{rp(harga.biaya_berkala)}</strong><span>{harga.satuan_berkala==='sekali'?'Sekaligus sampai lulus':`Per ${harga.satuan_berkala}`}</span></article></div>
  {bulanan&&<p className="v2-note">Tagihan kuliah pertama memuat SPP {harga.bulan_awal??3} bulan sekaligus ({rp(harga.biaya_berkala)} × {harga.bulan_awal??3}), beserta komponen sekali bayar yang berlaku. Tagihan berikutnya dimulai pada bulan ke-{(harga.bulan_awal??3)+1}, lalu dibayar per bulan. Batas pembayaran mengikuti tanggal akhir pendaftaran bila lebih dekat daripada 30 hari setelah diterima.</p>}
  {harga.jalur==='rpl'&&<p className="v2-note">Tarif RPL mengikuti asal pendidikan <b>{harga.kategori_rpl==='internal'?'dari UTDI':'luar UTDI'}</b>. SPP dibayar per bulan; biaya Anvullen mengikuti hasil asesmen.</p>}
  <div className="v2-scroll"><table><thead><tr><th>Komponen</th><th>Rumus / nominal</th></tr></thead><tbody>{harga.rincian?.map(x=><tr key={x.kode}><th>{labelKomponenPaket(x.kode,x.nama,harga.satuan_berkala)}</th><td>{x.kode==='anvullen'&&harga.jalur==='rpl'?<span className="paket-anvullen-nilai"><strong>{rp(harga.anvullen_per_sks)} per SKS</strong><small>{harga.sks_anvullen==null?'Jumlah SKS dan total biaya ditetapkan setelah asesmen.':`${harga.sks_anvullen} SKS × ${rp(harga.anvullen_per_sks)} = ${rp(x.nominal)}`}</small></span>:rp(x.nominal)}</td></tr>)}</tbody></table></div>
  <p className="v2-note">{harga.menunggu_asesmen?'Anvullen dihitung setelah operator menetapkan SKS. ':''}{harga.menunggu_hasil?'Tagihan lanjutan menunggu hasil program. ':''}Pembayar: {harga.pembayar==='calon'?'calon mahasiswa':harga.pembayar==='mitra'?'mitra':'program pembiayaan'}. Tagihan kuliah pertama {rp(harga.tagihan_pertama)} jika seluruh komponen sudah final.</p>
 </div>;
}
