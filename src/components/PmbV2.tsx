'use client';
import {namaUnduhan} from '@/lib/nama-unduhan';
import {LabelIsian} from './LabelIsian';
import Link from 'next/link';
import {Download,Pencil,Trash2} from 'lucide-react';
import {MenuAksi} from './MenuAksi';
import {labelBerkasPendaftaran,namaBerkasPendaftaran,ekstensiPendaftaran} from '@/lib/nama-berkas-pendaftaran';
import rplBerkasStyles from './rpl/RplBerkasAwalDownload.module.css';
import {useToast} from './Toast';
import {useOrbitBusy} from '@/components/OrbitDot';
import {useStatusSeleksiKip} from './JadwalKipCalon';
import {PERKEMBANGAN_CALON_BERUBAH} from '@/lib/perkembangan-calon';
import {labelKelasPmb} from '@/lib/kelas-pmb';
import {PilihanPendaftaran} from './PilihanPendaftaran';
import {PilihanDasarSeleksi} from './PilihanDasarSeleksi';
import {biayaDaftarTerverifikasi,registrasiKipLunas,registrasiTerverifikasi} from '@/lib/pembayaran-pmb';
import {opsiPendaftaran,paketUntukPilihan,seleksiTerbuka,labelSkemaBayar,type SkemaBayarPmb,type JenjangPmb,type OpsiPendaftaran} from '@/lib/pilihan-pendaftaran';
import type {Paket} from './PengaturanPaket';
import {useEffect,useMemo,useState} from 'react';
import {tujuanPortal} from '@/lib/tujuan-portal';
import {ConfirmDialog} from './ConfirmDialog';
import {RiwayatPilihanPmb} from './RiwayatPilihanPmb';
import {RiwayatRekonsiliasi} from './RiwayatRekonsiliasi';
import {formatTanggalId} from '@/lib/format-tanggal-id';
import {labelVersiPmb,namaPeriodeRingkas} from '@/lib/label-versi-pmb';
import {TabPengaturanPmb} from './TabPengaturanPmb';
import {LandingHero} from './landing/LandingHero';
import {LandingTrustBar} from './landing/LandingTrustBar';
import {LandingPathways} from './landing/LandingPathways';
import {LandingFinder} from './landing/LandingFinder';
import {LandingPrograms} from './landing/LandingPrograms';
import {LandingCosts} from './landing/LandingCosts';
import {LandingScholarships} from './landing/LandingScholarships';
import {LandingRegistration} from './landing/LandingRegistration';
import {LandingTestimonials} from './landing/LandingTestimonials';
import {LandingCampus} from './landing/LandingCampus';
import {LandingFaq} from './landing/LandingFaq';
import {LandingContact} from './landing/LandingContact';
import dynamic from 'next/dynamic';
const PratinjauPaketMatriks=dynamic(()=>import('./PratinjauPaketMatriks'));
const MatriksPendaftaran=dynamic(()=>import('./MatriksPendaftaran'));
import type {BarisMatriks} from './MatriksPendaftaran';
const AturanPotonganSpa=dynamic(()=>import('./AturanPotonganSpa').then(m=>m.AturanPotonganSpa));
const VerifikasiPotonganSpa=dynamic(()=>import('./VerifikasiPotonganSpa').then(m=>m.VerifikasiPotonganSpa));
const KoreksiPembiayaanKip=dynamic(()=>import('./KoreksiPembiayaanKip').then(m=>m.KoreksiPembiayaanKip));
const KoreksiPilihanPmb=dynamic(()=>import('./KoreksiPilihanPmb').then(m=>m.KoreksiPilihanPmb));
const PengaturanPaket=dynamic(()=>import('./PengaturanPaket').then(m=>m.PengaturanPaket));
const PengaturanGelombang=dynamic(()=>import('./PengaturanPaket').then(m=>m.PengaturanGelombang));
const PersyaratanAdmin=dynamic(()=>import('./PersyaratanAdmin').then(m=>m.PersyaratanAdmin));
const SeleksiKipCalon=dynamic(()=>import('./SeleksiKipCalon').then(m=>m.SeleksiKipCalon));
const PengaturanBiayaS2=dynamic(()=>import('./PengaturanBiayaS2').then(m=>m.PengaturanBiayaS2));
const PengaturanProdiKip=dynamic(()=>import('./PengaturanProdiKip').then(m=>m.PengaturanProdiKip));
const VerifikasiBiayaS2=dynamic(()=>import('./VerifikasiBiayaS2').then(m=>m.VerifikasiBiayaS2));
import {Rincian,uang,type Harga} from './RincianBiaya';
export type {Harga} from './RincianBiaya';
import {AdminTarifIndividual,RingkasanIndividual} from './TarifIndividual';
import {PaketPendaftaran,ProsesPaket,RincianPaket,type Quote as HargaPaket} from './AlurPaket';
import {InputRupiah} from './InputRupiah';
import {createPmbClient} from '@/lib/supabase';
import {FormulirAwal} from './FormulirAwal';
import type {AkunPendaftaranAdmin} from '@/lib/pendaftaran-admin';
import {SkeletonLoader} from './SkeletonLoader';
type Prodi={kode:string;nama:string;jenjang:string};
type Konfigurasi={terbit_pada?:string|null;dibuat_pada?:string|null;id:string;nama:string;status:string;mulai:string;selesai:string;tahun_akademik_mulai:number;semester_masuk:'ganjil'|'genap';judul:string;deskripsi:string;syarat:string;beasiswa:string;setelah_daftar:string};
export type Tarif={kemahasiswaan:number;konfigurasi_id:string;kode_prodi:string;dibuka:boolean;seleksi:string[];cara_kuliah:string[];biaya_daftar:number|null;ipi:number;spp_tetap:number;tarif_sks:number;sks_semester_1:number;spp_bulanan:number;bulan_semester_1:number;lama_bulan:number;angsuran_ipi:{persen:number;semester:number}[];tagihan_pertama:string[];potongan_jenis?:string;potongan_nilai?:number;potongan_keterangan?:string;syarat:string};
type Pendaftaran={id:string;nomor:string;nama:string;telepon:string;asal_sekolah:string;kode_prodi:string;dasar_seleksi:string;cara_kuliah:string;status:string;mundur_pada?:string|null;konfigurasi_id:string;paket_biaya_id:string|null;hasil_pembiayaan:string;sks_anvullen:number|null;alumni_utdi:boolean;identitas_alumni:string;seleksi_terverifikasi:boolean|null;alumni_terverifikasi:boolean|null;cara_bayar_s2:string|null;klaim_biaya_s2:string|null;kategori_biaya_s2:string|null;verifikasi_biaya_s2:boolean|null;rincian_biaya:Harga};
function persetujuanSubsidiKip(p:Pendaftaran){return (p.rincian_biaya as Harga&{persetujuan_subsidi_kip?:string}).persetujuan_subsidi_kip}
function perluPersetujuanSubsidiKip(p:Pendaftaran){return p.rincian_biaya.verifikasi_tarif_kip==='subsidi'&&persetujuanSubsidiKip(p)!=='setuju'}
type Tagihan={id:string;pendaftaran_id:string;jenis:string;nominal:number;jatuh_tempo:string;status:string;urutan:number;pembayar:string;nomor_keuangan:string|null;dikirim_keuangan_pada?:string|null};
type DataAwal={persyaratan_saat_daftar?:{jenis:string;nama:string}[];nisn_pengganti?:boolean;nisn?:string|null;pendaftaran_id:string;email:string;jalur_masuk:string;npsn:string|null;kota_kabupaten_asal:string;provinsi_asal:string;status_kelulusan:string|null;tahun_lulus:number|null;pembiayaan_diminati:string|null;sumber_informasi:string|null;catatan_calon:string;jenis_identitas?:string|null;nomor_identitas?:string|null;tempat_lahir?:string|null;tanggal_lahir?:string|null;agama?:string|null;alamat_tinggal?:string|null;desa_kelurahan_tinggal?:string|null;kecamatan_tinggal?:string|null;kabupaten_tinggal?:string|null;provinsi_tinggal?:string|null;jenis_sekolah?:string|null;jurusan_sekolah?:string|null};
type DataKip={pendaftaran_id:string;kode_prodi_1?:string|null;kode_prodi_2:string;nisn:string;jenis_kelamin:string;telepon_calon:string;telepon_orang_tua:string;whatsapp_orang_tua:string;nomor_kk:string;nama_ibu_kandung:string;nama_ayah?:string;telepon_seluler_ayah?:string;whatsapp_ayah?:string;telepon_seluler_ibu?:string;whatsapp_ibu?:string;rt:string;rw:string;dusun:string;nilai_rapor_4:number;nilai_rapor_5:number;nilai_rapor_6:number|null;prestasi_khusus:string};
type RegistrasiLanjutan={nama_wali?:string|null;telepon_wali?:string|null;ayah_meninggal?:boolean;ibu_meninggal?:boolean;pendaftaran_id:string;nama_ayah:string;telepon_ayah:string;pekerjaan_ayah:string;penghasilan_ayah:number|null;alamat_ayah:string;desa_kelurahan_ayah:string;kecamatan_ayah:string;kabupaten_ayah:string;provinsi_ayah:string;nama_ibu:string;telepon_ibu:string;pekerjaan_ibu:string;penghasilan_ibu:number|null;alamat_ibu:string;desa_kelurahan_ibu:string;kecamatan_ibu:string;kabupaten_ibu:string;provinsi_ibu:string;jumlah_saudara_kandung:number|null;jenis_pendidikan:string;nama_institusi:string;jurusan_atau_prodi:string;nomor_ijazah:string;tahun_lulus:number|null};
type BerkasAwal={namaStandar?:string;id:string;pendaftaran_id:string;jenis:string;lokasi_berkas:string;nama_asli:string};
type SuratPenerimaan={pendaftaran_id:string;id_drive:string|null;email_terkirim_pada:string|null;galat_pengiriman:string|null;versi_pdf:number;otomatis_kip?:boolean;otomatis_pmb?:boolean;dicoba_pada?:string|null};

function StatusSuratPenerimaan({surat,sibuk,kirim,periksa}:{
 surat?:SuratPenerimaan;sibuk:boolean;kirim:(konfirmasi:boolean)=>void;periksa:()=>void;
}){
 const [konfirmasi,setKonfirmasi]=useState(false);
 const otomatis=!!(surat?.otomatis_kip||surat?.otomatis_pmb);
 const cek=surat?.galat_pengiriman==='cek_smtp_kip'||surat?.galat_pengiriman==='cek_smtp_pmb';
 const sibukKirim=(otomatis||cek)&&!!surat?.dicoba_pada&&Date.now()-Date.parse(surat.dicoba_pada)<300_000;
 if(surat?.email_terkirim_pada)return otomatis?<p className="v2-note">Surat penerimaan tersedia. Email terkirim pada {formatTanggalId(surat.email_terkirim_pada)}.</p>:null;
 return <div className="v2-panel pendaftaran-kirim-surat">
  <h3>Surat penerimaan</h3>
  <p>{cek&&!sibukKirim?'Status pengiriman belum terkonfirmasi. Periksa folder email terkirim sebelum mengirim ulang.':
   otomatis?(surat?.id_drive?'Surat tersedia. Sistem sedang memproses email penerimaan.':'Sistem sedang menyiapkan surat dan email penerimaan secara otomatis.'):
   'Keputusan DITERIMA sudah tercatat. Kirim surat dan email penerimaan setelah pemeriksaan selesai.'}</p>
  {(otomatis||cek)&&<button type="button" disabled={sibuk} onClick={periksa}>Periksa status</button>}
  {cek&&!sibukKirim&&<label><input type="checkbox" checked={konfirmasi} onChange={e=>setKonfirmasi(e.target.checked)}/> Saya sudah memastikan email belum terkirim.</label>}
  {!sibukKirim&&<button type="button" className="v2-primary" disabled={sibuk||cek&&!konfirmasi} onClick={()=>kirim(cek&&konfirmasi)}>
   {otomatis?'Coba proses sekarang':'Proses surat dan email penerimaan'}
  </button>}
 </div>;
}
const namaBerkas=(jenis:string)=>({rapor:'Rapor',ijazah_skl:'Ijazah / SKL',ijazah_s1:'Ijazah S1',transkrip_s1:'Transkrip S1',pas_foto:'Pas foto',kartu_keluarga:'Kartu Keluarga',bukti_desil:'Bukti Desil',foto_rumah:'Foto rumah tampak depan',surat_bebas_narkoba:'Surat Keterangan Bebas Narkoba'} as Record<string,string>)[jenis]??jenis.replaceAll('_',' ').replace(/\b\w/g,s=>s.toUpperCase());

function labelUnduhan(jenis:string){
 if(!jenis.startsWith('kip_pasca_'))return namaBerkas(jenis);
 const kode=jenis.slice('kip_pasca_'.length);
 const khusus:Record<string,string>={desil:'Bukti desil',penghasilan_sktm:'Penghasilan dan SKTM',ktp:'KTP',kk:'Kartu Keluarga',pbb:'Tagihan PBB'};
 return 'KIP · '+(khusus[kode]??namaBerkas(kode));
}

function UnduhanPendaftaran({berkas,calon,rpl,sibuk,unduh}:{
 berkas:BerkasAwal[];calon:boolean;rpl:boolean;sibuk:boolean;unduh:(item:BerkasAwal)=>void;
}){
 if(!calon&&!rpl)return <><b>Berkas pendaftaran</b>{berkas.length?<MenuAksi label="Unduh berkas pendaftaran" items={berkas.map(item=>({
  label:item.namaStandar??labelUnduhan(item.jenis),icon:Download,disabled:sibuk,onSelect:()=>unduh(item),
 }))}/>:<span>Belum ada berkas</span>}</>;
 if(rpl)return <div className={rplBerkasStyles.calon}>{berkas.map(item=><button type="button" key={item.id}
  disabled={sibuk} onClick={()=>unduh(item)}><Download size={16} aria-hidden="true"/>
  Unduh {item.namaStandar??labelUnduhan(item.jenis)}</button>)}</div>;
 if(!berkas.length)return null;
 if(berkas.length===1)return <button type="button" disabled={sibuk} onClick={()=>unduh(berkas[0])}>
  <Download size={16} aria-hidden="true"/> Unduh {berkas[0].namaStandar??labelUnduhan(berkas[0].jenis)}
 </button>;
 const awal=berkas.filter(b=>!b.jenis.startsWith('kip_pasca_'));
 const pencalonan=berkas.filter(b=>b.jenis.startsWith('kip_pasca_'));
 return <div className="unduhan-calon">
  <strong>Unduh berkas ({berkas.length})</strong>
  <MenuAksi label="Unduh berkas pendaftaran" items={[...awal,...pencalonan].map(item=>({
    label:item.namaStandar??labelUnduhan(item.jenis),icon:Download,disabled:sibuk,onSelect:()=>unduh(item),
  }))}/>
 </div>;
}
function labelStatusPembayaran(tagihan:Tagihan[],pendaftaranId:string,jenis:'pendaftaran'|'kuliah_pertama',statusPendaftaran:string){
 if(jenis==='kuliah_pertama'&&tagihan.some(t=>t.pendaftaran_id===pendaftaranId&&registrasiKipLunas(t)))return 'Lunas · KIP (Rp0)';
 if(jenis==='kuliah_pertama'&&statusPendaftaran!=='diterima')return 'Belum terbit';
 const daftar=tagihan.filter(t=>t.pendaftaran_id===pendaftaranId&&(t.jenis===jenis||jenis==='kuliah_pertama'&&t.jenis==='ipi'&&t.urutan===1));
 if(!daftar.length)return 'Belum terbit';
 if(daftar.every(t=>t.nominal<=0))return 'Tidak ditagihkan';
 if(daftar.every(t=>t.nominal<=0||t.status==='lunas'))return 'Lunas';
 if(daftar.some(t=>t.status==='lunas'))return 'Sebagian lunas';
 return 'Belum bayar';
}
const seleksi=[['rapor','Rapor'],['utbk','UTBK'],['tka','TKA'],['prestasi','Prestasi'],['tes','Tes/seleksi']];
const kuliah=[['tatap_muka','Tatap muka'],['smart_learning','Smart Learning'],['hybrid','Hybrid']];
function ipiBersih(r:Tarif,persenGelombang=0){const diskon=r.potongan_jenis==='persen'?Math.round(r.ipi*(r.potongan_nilai??0)/100):r.potongan_jenis==='nominal'?(r.potongan_nilai??0):Math.round(r.ipi*persenGelombang/100);return Math.max(0,r.ipi-diskon)}
function nominalAngsuran(r:Tarif,index:number,persenGelombang=0){const bersih=ipiBersih(r,persenGelombang);return index===r.angsuran_ipi.length-1?bersih-r.angsuran_ipi.slice(0,index).reduce((s,a)=>s+Math.round(bersih*a.persen/100),0):Math.round(bersih*r.angsuran_ipi[index].persen/100)}
const komponen=[['ipi_1','IPI angsuran 1'],['spp_tetap','SPP tetap'],['spp_variabel','SPP variabel']];
function RingkasanRegistrasi({data}:{data:RegistrasiLanjutan}){
 const fields:[string,string|number|null][]=[
  ['Ayah',data.ayah_meninggal?data.nama_ayah+' (meninggal)':data.nama_ayah],['Telepon ayah',data.telepon_ayah],['Pekerjaan ayah',data.pekerjaan_ayah],['Penghasilan ayah',data.penghasilan_ayah==null?'':uang(data.penghasilan_ayah)],
  ['Alamat ayah',[data.alamat_ayah,data.desa_kelurahan_ayah,data.kecamatan_ayah,data.kabupaten_ayah,data.provinsi_ayah].filter(Boolean).join(', ')],
  ['Ibu',data.ibu_meninggal?data.nama_ibu+' (meninggal)':data.nama_ibu],['Telepon ibu',data.telepon_ibu],['Pekerjaan ibu',data.pekerjaan_ibu],['Penghasilan ibu',data.penghasilan_ibu==null?'':uang(data.penghasilan_ibu)],
  ['Alamat ibu',[data.alamat_ibu,data.desa_kelurahan_ibu,data.kecamatan_ibu,data.kabupaten_ibu,data.provinsi_ibu].filter(Boolean).join(', ')],
  ['Jumlah saudara kandung',data.jumlah_saudara_kandung],['Pendidikan terakhir',data.jenis_pendidikan],['Sekolah/PT',data.nama_institusi],['Jurusan/prodi',data.jurusan_atau_prodi],['Nomor ijazah',data.nomor_ijazah],['Tahun lulus',data.tahun_lulus]
 ];
 if(data.ayah_meninggal&&data.ibu_meninggal&&data.nama_wali)fields.push(['Wali',data.nama_wali],['Telepon/WhatsApp wali',data.telepon_wali??null]);
 return <details className="pendaftaran-detail-registrasi"><summary>Data registrasi Tahap 3</summary><dl className="pendaftaran-ringkas">{fields.filter(([label])=>!(data.ayah_meninggal&&label.endsWith(' ayah')||data.ibu_meninggal&&label.endsWith(' ibu'))).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value===null||value===''?'Belum diisi':value}</dd></div>)}</dl></details>;
}
export function PmbV2({halaman='publik',bagian='pendaftaran',chrome=true,pendaftaranAdmin,selesaiAdmin}:{pendaftaranAdmin?:AkunPendaftaranAdmin;selesaiAdmin?:(pesan?:string,id?:string)=>Promise<void>;halaman?:'publik'|'admin'|'operator'|'calon';bagian?:'pendaftaran'|'pemeriksaan'|'status';chrome?:boolean}) {
 const [lihatArsip,setLihatArsip]=useState(false);
 const toast=useToast();
 const integrasiDriveAktif=process.env.NEXT_PUBLIC_DRIVE_UPLOAD_ENABLED==='true';
 const db=useMemo(()=>createPmbClient(),[]);
 const [biayaKhususEdit,setBiayaKhususEdit]=useState<Record<string,boolean>>({});
 const [prodi,setProdi]=useState<Prodi[]>([]),[versi,setVersi]=useState<Konfigurasi[]>([]),[pilihanVersi,setPilihanVersi]=useState(''),[konfig,setKonfig]=useState<Konfigurasi|null>(null),[tarif,setTarif]=useState<Tarif[]>([]);
 const [peran,setPeran]=useState(''),[akun,setAkun]=useState(''),[muat,setMuat]=useState(true),[sibuk,setSibuk]=useOrbitBusy('Memproses pengaturan PMB…'),[pesan,setPesan]=useState(''),[galat,setGalat]=useState(''),[berubah,setBerubah]=useState(false);
 const [matriksEdit,setMatriksEdit]=useState(false);
 const [tab,setTab]=useState('matriks'),[kode,setKode]=useState(''),[jalur,setJalur]=useState(''),[cara,setCara]=useState(''),[harga,setHarga]=useState<Harga|null>(null),[hargaDasar,setHargaDasar]=useState<Harga|null>(null),[opsiPotongan,setOpsiPotongan]=useState<{id:string|null;nama:string;nominal:number;syarat?:string;dasar?:string}[]>([]),[namaVersi,setNamaVersi]=useState('PMB 2027/2028'),[persenGelombang,setPersenGelombang]=useState(0),[ipiGelombang,setIpiGelombang]=useState<Record<string,number>>({});
 useEffect(()=>{if(halaman==='admin'&&new URLSearchParams(window.location.search).get('tab')==='prodi_kip')setTab('prodi_kip')},[halaman]);
 const [jenjangCalon,setJenjangCalon]=useState<JenjangPmb>('S1');
 const [jenisMasuk,setJenisMasuk]=useState<'s1_non_rpl'|'s1_rpl'|'s2'>('s1_non_rpl');
 const [periodeDipilih,setPeriodeDipilih]=useState(false);
 const [pilihanCalon,setPilihanCalon]=useState<OpsiPendaftaran|null>(null);
 const [paketCalon,setPaketCalon]=useState<Paket[]>([]),[gelombangCalon,setGelombangCalon]=useState<string|null>(null);
 const [matriks,setMatriks]=useState<BarisMatriks[]>([]),[metodeTutup,setMetodeTutup]=useState<string[]>([]);
 const opsiCalon=useMemo(()=>opsiPendaftaran(prodi,tarif,paketCalon,gelombangCalon,konfig?.semester_masuk)
  .filter(o=>matriks.some(r=>r.buka&&r.kode===o.prodi.kode&&r.paket_id===o.paketId)),[prodi,tarif,paketCalon,gelombangCalon,konfig?.semester_masuk,matriks]);
 const perluPilihPeriode=jenisMasuk!=='s1_non_rpl'&&versi.length>1;
 const opsiJenis=opsiCalon.filter(o=>jenisMasuk==='s2'?o.jenjang==='S2':o.jenjang==='S1'&&o.jalur===(jenisMasuk==='s1_rpl'?'rpl':'non_rpl'));
 const skemaS2Terbuka=matriks.filter(r=>r.buka&&r.kode===kode&&!r.paket_id).map(r=>r.bayar);
 const paketCalonTerpilih=useMemo(()=>pilihanCalon?{kode:pilihanCalon.prodi.kode,kelas:pilihanCalon.kelas,
  metodeTutup,prodiKip:opsiCalon.filter(o=>o.pembiayaan==='kip').map(o=>o.prodi.kode),
  paketId:paketUntukPilihan(opsiCalon,pilihanCalon).flatMap(o=>o.paketId?[o.paketId]:[])}:undefined,[opsiCalon,pilihanCalon,metodeTutup]);
 const pilihanDaftar=pilihanCalon?.kelompok==='reguler'&&pilihanCalon.jenjang==='S2'?'s2':pilihanCalon?.kelompok;
 const [alumni,setAlumni]=useState(false),[daftar,setDaftar]=useState<Pendaftaran[]>([]),[tagihan,setTagihan]=useState<Tagihan[]>([]),[dataAwal,setDataAwal]=useState<Record<string,DataAwal>>({}),[dataKip,setDataKip]=useState<Record<string,DataKip>>({}),[berkasAwal,setBerkasAwal]=useState<Record<string,BerkasAwal[]>>({}),[cari,setCari]=useState(''),[catatan,setCatatan]=useState<Record<string,string>>({}),[detailId,setDetailId]=useState(''),[statusDitinjau,setStatusDitinjau]=useState<{id:string;status:string}|null>(null),[statusGalat,setStatusGalat]=useState<{id:string;pesan:string}|null>(null);
 useEffect(()=>{if(halaman==='operator'){const params=new URLSearchParams(window.location.search);setCari(params.get('cari')??'');setDetailId(params.get('detail')??'')}},[halaman]);
 const [caraBayarS2,setCaraBayarS2]=useState<SkemaBayarPmb>('bulanan'),[klaimS2,setKlaimS2]=useState<'umum'|'alumni'|'alumni_terbaik'>('umum');
 const [statusNim,setStatusNim]=useState<Record<string,{aktif:boolean;ada_pdf:boolean}>>({});
 function menungguHasilKip(p:Pendaftaran){
  return p.hasil_pembiayaan==='menunggu'&&!!dataKip[p.id];
 }
 function penerimaKip(p:Pendaftaran){
  return p.hasil_pembiayaan==='lolos'&&!!dataKip[p.id];
 }
 const utamaKip=halaman==='calon'&&bagian==='pendaftaran'&&!pendaftaranAdmin&&daftar[0]&&dataKip[daftar[0].id]?daftar[0]:null;
 const tampilSeleksi=!!utamaKip&&!utamaKip.mundur_pada&&utamaKip.status!=='ditolak'&&
  utamaKip.hasil_pembiayaan!=='tidak_lolos'&&!utamaKip.rincian_biaya.verifikasi_tarif_kip;
 const {seleksi:seleksiKip,galat:galatJadwal}=useStatusSeleksiKip(db,tampilSeleksi);
 const seleksiAktif=seleksiKip?.id===utamaKip?.id?seleksiKip:null;
 function statusPendaftaranCalon(p:Pendaftaran){
  if(p.mundur_pada)return 'Mengundurkan diri';
  if(p.status==='ditolak')return 'Tidak diterima';
  if(seleksiAktif?.id===p.id&&seleksiAktif.mundur)return 'Mundur dari KIP';
  if(p.status!=='diterima'&&penerimaKip(p))return 'KIP ditetapkan · menunggu penerimaan PMB';
  if(menungguHasilKip(p))return p.rincian_biaya.verifikasi_tarif_kip==='menunggu'?'KIP tidak lolos · menunggu penetapan tarif':'Menunggu seleksi KIP';
  if(p.status!=='diterima'&&p.rincian_biaya.verifikasi_tarif_kip==='subsidi')return persetujuanSubsidiKip(p)==='setuju'
   ?'Bersedia menerima Subsidi 500 · menunggu penerimaan PMB':persetujuanSubsidiKip(p)==='ditolak'
   ?'Tidak bersedia menerima Subsidi 500 · menunggu Admisi':'Tawaran Subsidi 500 · menunggu jawaban';
  if(p.status!=='diterima')return p.status==='diperiksa'?'Sedang diperiksa':biayaDaftarTerverifikasi(p,tagihan)?'Menunggu pemeriksaan':'Menunggu pembayaran pendaftaran';
  const nim=statusNim[p.id];
  if(nim?.aktif)return 'NIM aktif';
  if(nim?.ada_pdf)return 'NIM terbit · menunggu aktivasi';
  if(registrasiTerverifikasi(p,tagihan.filter(t=>t.pendaftaran_id===p.id)))return 'Registrasi lunas · menunggu NIM';
  return 'Diterima · menunggu registrasi';
 }
 const [dataRegistrasi,setDataRegistrasi]=useState<Record<string,RegistrasiLanjutan>>({});
 const [suratPenerimaan,setSuratPenerimaan]=useState<Record<string,SuratPenerimaan>>({});
 const aktif=tarif.find(t=>t.kode_prodi===kode);
 const prodiAktif=prodi.find(p=>p.kode===kode);
 const rancangan=konfig?.status==='rancangan';
 const versiTerbit=versi.find(item=>item.status==='terbit'&&item.tahun_akademik_mulai===konfig?.tahun_akademik_mulai&&item.semester_masuk===konfig?.semester_masuk);
 const [edit,setEdit]=useState(false),[editBaris,setEditBaris]=useState<string|null>(null);
 const [danaBaru,setDanaBaru]=useState<string[]>([]);
 const [konfirmasiTerbit,setKonfirmasiTerbit]=useState(false);
 const [hapusAngsuran,setHapusAngsuran]=useState<{r:Tarif;i:number}|null>(null);
 const [buangEdit,setBuangEdit]=useState<{aksi:'pindah';id:string}|{aksi:'batal'}|null>(null);
 const [konfirmasiBatalKoreksi,setKonfirmasiBatalKoreksi]=useState(false);
 const bolehEdit=rancangan&&edit;
 const bolehEditBaris=(r:Tarif)=>bolehEdit&&(!editBaris||editBaris===r.kode_prodi);
 async function bacaDaftar(){
  const {data:u}=await db.auth.getUser();
  let query=db.from('pendaftaran').select('*').order('dikirim_pada',{ascending:false});
  if(halaman==='calon')query=query.eq('pengguna_id',u.user?.id??'');
  if(halaman==='operator'&&bagian==='pemeriksaan')query=query.in('status',['dikirim','diperiksa']);
  if(halaman==='operator'&&bagian==='status')query=query.in('status',['diterima','ditolak']);
  const [p,t,d,b,r,k,surat]=await Promise.all([
   query,db.from('tagihan').select('*'),db.from('data_awal_pendaftaran').select('*'),
   db.from('berkas_pendaftaran').select('*'),db.from('registrasi_lanjutan').select('*'),db.from('data_kip_pendaftaran').select('*'),db.from('surat_penerimaan_pmb').select('pendaftaran_id,id_drive,email_terkirim_pada,galat_pengiriman,versi_pdf,otomatis_kip,otomatis_pmb,dicoba_pada')
  ]);
  if(p.error||t.error||d.error||b.error||r.error||k.error)throw Error(p.error?.message??t.error?.message??d.error?.message??b.error?.message??r.error?.message??k.error?.message);
  if(halaman==='calon'){
   const dataNim=await Promise.all((p.data??[]).filter(x=>x.status==='diterima'&&!x.mundur_pada).map(async x=>{
    const {data}=await db.rpc('status_nim_pmb',{p_pendaftaran:x.id});
    return [x.id,data?.[0]??{aktif:false,ada_pdf:false}] as const;
   }));
   setStatusNim(Object.fromEntries(dataNim));
  }
  setDaftar(p.data??[]);setTagihan(t.data??[]);
  if(!surat.error)setSuratPenerimaan(Object.fromEntries(((surat.data??[]) as SuratPenerimaan[]).map(x=>[x.pendaftaran_id,x])));
  setDataAwal(Object.fromEntries(((d.data??[]) as DataAwal[]).map(x=>[x.pendaftaran_id,x])));
  setDataKip(Object.fromEntries(((k.data??[]) as DataKip[]).map(x=>[x.pendaftaran_id,x])));
  setDataRegistrasi(Object.fromEntries(((r.data??[]) as RegistrasiLanjutan[]).map(x=>[x.pendaftaran_id,x])));
  const perCalon:Record<string,BerkasAwal[]>={};
  const nomorPmb=new Map((p.data??[]).map(row=>[row.id,row.nomor]));
  const dataSyarat=new Map(((d.data??[]) as DataAwal[]).map(row=>[row.pendaftaran_id,row]));
  for(const item of (b.data??[]) as BerkasAwal[]){
   const awal=dataSyarat.get(item.pendaftaran_id),nomor=nomorPmb.get(item.pendaftaran_id);
   if(nomor && awal?.jalur_masuk==='rpl')item.namaStandar=namaBerkasPendaftaran(nomor,labelBerkasPendaftaran(item.jenis,awal.persyaratan_saat_daftar??[]),ekstensiPendaftaran(item.nama_asli));
   (perCalon[item.pendaftaran_id]??=[]).push(item);
  }
  setBerkasAwal(perCalon);
 }
 useEffect(()=>{
  if(!tampilSeleksi)return;
  const perbarui=()=>void bacaDaftar().catch(()=>setGalat('Status KIP belum dapat dimuat. Silakan muat ulang.'));
  window.addEventListener(PERKEMBANGAN_CALON_BERUBAH,perbarui);
  return()=>window.removeEventListener(PERKEMBANGAN_CALON_BERUBAH,perbarui);
 },[tampilSeleksi,db]);
 async function unduhSurat(id:string){const {data:{session}}=await db.auth.getSession();if(!session)throw Error('Sesi berakhir. Silakan masuk kembali.');const res=await fetch(`/api/penerimaan?pendaftaran_id=${encodeURIComponent(id)}`,{headers:{Authorization:`Bearer ${session.access_token}`}});if(!res.ok)throw Error('Surat penerimaan belum dapat diunduh.');const url=URL.createObjectURL(await res.blob());const a=document.createElement('a');a.href=url;a.download=namaUnduhan(res,'Surat Penerimaan PMB UTDI.pdf');a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 async function prosesSurat(id:string,perbaruiPdf=false,konfirmasi=false){
  const {data:{session}}=await db.auth.getSession();
  if(!session)throw Error('Sesi berakhir. Silakan masuk kembali.');
  const res=await fetch('/api/penerimaan',{method:'POST',headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},
   body:JSON.stringify({pendaftaran_id:id,perbarui_pdf:perbaruiPdf,konfirmasi_belum_terkirim:konfirmasi})});
  const result=await res.json();
  await bacaDaftar();
  if(!res.ok)throw Error(result.pesan??'Surat atau email belum berhasil diproses.');
 }
 async function unduhBerkas(berkas:BerkasAwal){let blob:Blob,namaFile=berkas.namaStandar??berkas.nama_asli;if(berkas.lokasi_berkas.includes('/drive/')){const {data:{session}}=await db.auth.getSession();if(!session)throw Error('Sesi berakhir. Silakan masuk kembali.');const res=await fetch(`/api/berkas?id=${encodeURIComponent(berkas.id)}`,{headers:{Authorization:`Bearer ${session.access_token}`}});if(!res.ok)throw Error('Berkas Drive belum dapat diunduh.');blob=await res.blob();namaFile=namaUnduhan(res,namaFile)}else{const hasil=await db.storage.from('berkas-pmb').download(berkas.lokasi_berkas);if(hasil.error)throw Error(hasil.error.message);blob=hasil.data}const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=namaFile;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}
 async function baca(){setGalat('');const {data:a}=await db.auth.getUser();setAkun(a.user?.id??'');let role='';if(a.user){const {data:p}=await db.from('pengguna').select('peran').eq('id',a.user.id).single();role=p?.peran??'';setPeran(role)}const p=await db.from('program_studi').select('*').order('nama');if(p.error)throw Error(p.error.message);setProdi(p.data??[]);if(halaman==='admin'&&role!=='admin')return;if(halaman==='operator'){if(['admin','operator'].includes(role))await bacaDaftar();return}let q=db.from('konfigurasi_pmb').select('*').order('dibuat_pada',{ascending:false});if(halaman==='publik'||halaman==='calon')q=q.eq('status','terbit');const v=await q;if(v.error)throw Error(v.error.message);setVersi(v.data??[]);setPilihanVersi(x=>v.data?.some(item=>item.id===x)?x:(halaman==='calon'?v.data?.find(item=>item.status==='terbit'&&item.semester_masuk==='ganjil')?.id:v.data?.find(item=>item.status==='rancangan'||item.status==='terbit')?.id)??v.data?.[0]?.id??'');if(a.user&&halaman==='calon'&&!pendaftaranAdmin)await bacaDaftar()}
 useEffect(()=>{void baca().catch(e=>setGalat(e.message)).finally(()=>setMuat(false))},[db,halaman,bagian,pendaftaranAdmin]);
 useEffect(()=>{
  if(!pilihanVersi)return;
  let hidup=true;
  const v=versi.find(k=>k.id===pilihanVersi);
  setKonfig(v?{...v,nama:namaPeriodeRingkas(v.nama)}:null);
  setBerubah(false);setEdit(false);setEditBaris(null);
  void db.from('pengaturan_prodi').select('*').eq('konfigurasi_id',pilihanVersi).then(({data,error})=>{
   if(!hidup)return;
   if(error)setGalat(error.message);else setTarif(data??[]);
  });
  return()=>{hidup=false};
 },[pilihanVersi,versi,db]);
 useEffect(()=>{
  if(halaman!=='calon'||!konfig?.id||bagian!=='pendaftaran')return;
  let hidup=true;
  const konfigurasiId=konfig.id;
  setMatriks([]);setPilihanCalon(null);setKode('');
  void Promise.all([
   db.from('paket_biaya_pmb').select('*').eq('konfigurasi_id',konfigurasiId).eq('aktif',true),
   db.rpc('gelombang_aktif_pmb',{p_konfigurasi:konfigurasiId})
  ]).then(async ([p,g])=>{
   if(!hidup)return;
   if(p.error||g.error){setGalat('Gagal membaca pilihan pendaftaran.');return}
   if(!g.data){setGelombangCalon(null);return}
   const [m,w]=await Promise.all([db.rpc('matriks_pilihan_pmb',{p_gelombang:g.data}),db.from('gelombang_pmb').select('seleksi_tutup').eq('id',g.data).single()]);
   if(!hidup)return;
   if(m.error||w.error){setGalat('Matriks pendaftaran belum dapat dimuat.');return}
   setMetodeTutup(w.data.seleksi_tutup);setMatriks(m.data??[]);
   setPaketCalon(p.data??[]);setGelombangCalon(g.data);
  });
  return()=>{hidup=false};
 },[db,halaman,bagian,konfig?.id]);
 function pilihPendaftaranCalon(pilihan:OpsiPendaftaran|null){
  const tujuan=pilihan?.kelompok==='reguler'?tarif.find(t=>t.kode_prodi===pilihan.prodi.kode):undefined;
  setPilihanCalon(pilihan);setKode(tujuan?.kode_prodi??'');
  setJalur(pilihan?.jenjang==='S1'?seleksiTerbuka(tujuan?.seleksi??[]).find(s=>!metodeTutup.includes(s))??'':'');setCara(tujuan?.cara_kuliah[0]??'');
  setAlumni(false);setCaraBayarS2((matriks.find(r=>r.kode===pilihan?.prodi.kode&&!r.paket_id&&r.buka)?.bayar as SkemaBayarPmb)??'bulanan');setKlaimS2('umum');setHarga(null);
 }
 useEffect(()=>{if(halaman!=='admin'||!konfig)return;let hidup=true;void (async()=>{const {data,error}=await db.from('gelombang_pmb').select('id,mulai,selesai,aktif,potongan_ipi_persen').eq('konfigurasi_id',konfig.id);if(!hidup)return;if(error){setGalat(error.message);return}const sekarang=Date.now();const g=data?.find(x=>x.aktif&&new Date(x.mulai).getTime()<=sekarang&&sekarang<new Date(x.selesai).getTime());setPersenGelombang(Number(g?.potongan_ipi_persen??0));if(!g){setIpiGelombang({});return}const t=await db.from('tarif_gelombang_reguler').select('kode_prodi,ipi').eq('gelombang_id',g.id);if(!hidup)return;if(t.error){setGalat(t.error.message);return}setIpiGelombang(Object.fromEntries((t.data??[]).filter(x=>x.ipi!=null).map(x=>[x.kode_prodi,Number(x.ipi)])))})();return()=>{hidup=false}},[db,halaman,konfig?.id,tab]);
 useEffect(()=>{setHarga(null);setHargaDasar(null);setOpsiPotongan([]);if(!kode||!konfig||berubah)return;let selesai=false;const s2=prodi.find(p=>p.kode===kode)?.jenjang==='S2';if(halaman==='calon'&&!s2&&!jalur)return;void Promise.all([db.rpc('hitung_biaya_pmb',{p_konfigurasi:konfig.id,p_prodi:kode}),s2?db.rpc('hitung_biaya_s2',{p_konfigurasi:konfig.id,p_prodi:kode,p_cara_bayar:caraBayarS2,p_kategori:klaimS2}):halaman==='admin'?Promise.resolve(null):db.rpc('simulasi_potongan_spa',{p_konfigurasi:konfig.id,p_prodi:kode,p_seleksi:jalur,p_alumni:alumni})]).then(([dasar,simulasi])=>{if(selesai)return;if(dasar.error||simulasi?.error){setGalat(dasar.error?.message??simulasi?.error?.message??'Gagal menghitung biaya');return}setHargaDasar(dasar.data);const hasil=simulasi?.data;if(s2){setHarga(hasil??dasar.data);return}setOpsiPotongan(hasil?.opsi??[]);setHarga(hasil?.harga?{...hasil.harga,status_potongan:hasil.menunggu_verifikasi?'menunggu_verifikasi':undefined}:dasar.data)});return()=>{selesai=true}},[kode,konfig,db,berubah,jalur,alumni,halaman,prodi,caraBayarS2,klaimS2]);
 async function putuskanStatus(){
  if(!statusDitinjau)return;
  const {id,status}=statusDitinjau;
  if(biayaKhususEdit[id]){setStatusGalat({id,pesan:'Simpan biaya khusus dan memo terlebih dahulu, atau batalkan pilihan biaya khusus.'});return;}
  const calon=daftar.find(p=>p.id===id);
  if(calon&&!biayaDaftarTerverifikasi(calon,tagihan)){
   setStatusDitinjau(null);
   setStatusGalat({id,pesan:'Biaya pendaftaran belum dinyatakan lunas oleh Keuangan UTDI. Verifikasi pembayaran dahulu di Proses PMB → Pembayaran, lalu muat ulang data pendaftar.'});
   return;
  }
  setSibuk(true);setStatusGalat(null);setGalat('');setPesan('');
  let tersimpan=false;
  try{
   const {error}=await db.rpc('proses_pendaftaran',{p_id:id,p_status:status,p_catatan:catatan[id]??''});
   if(error)throw Error(error.message);
   tersimpan=true;
   if(status==='diterima')void db.auth.getSession().then(({data:{session}})=>session&&fetch('/api/berkas/rapikan',{
    method:'POST',keepalive:true,headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
    body:JSON.stringify({pendaftaran_id:id}),
   })).catch(()=>{});
   setStatusDitinjau(null);
   await bacaDaftar();
   const awalRpl=status==='diperiksa'&&(calon?.rincian_biaya as Harga & {jalur?:string}|undefined)?.jalur==='rpl';
   toast('sukses',awalRpl?'Syarat awal RPL disahkan.':status==='diterima'?'Penerimaan PMB tersimpan.':'Status pendaftaran diperbarui.');
   setPesan(awalRpl?'Pengajuan masuk Kelola RPL dan unggahan berkas calon terbuka.':status==='diterima'?
    'Keputusan DITERIMA tersimpan. Pantau pengiriman surat dan email di bagian Surat penerimaan.':'Status diperbarui.');
  }catch(e){
   setStatusDitinjau(null);
   toast(tersimpan?'info':'galat',tersimpan?'Keputusan tersimpan. Muat ulang untuk melihat statusnya.':'Keputusan belum dapat disimpan.');
   setStatusGalat({id,pesan:tersimpan?'Keputusan tersimpan, tetapi data belum berhasil dimuat ulang. Segarkan halaman untuk melihat status terbaru.':e instanceof Error?e.message:String(e)});
  }finally{setSibuk(false)}
 }
 function ubah(k:string,patch:Partial<Tarif>){setTarif(rows=>rows.map(r=>r.kode_prodi===k?{...r,...patch}:r));setBerubah(true);setPesan('')}
 function tarifEstimasi(r:Tarif){return {...r,ipi:ipiGelombang[r.kode_prodi]??r.ipi}}
 function centang(r:Tarif,bidang:'seleksi'|'cara_kuliah'|'tagihan_pertama',nilai:string,yes:boolean){ubah(r.kode_prodi,{[bidang]:yes?[...r[bidang],nilai]:r[bidang].filter(x=>x!==nilai)})}
 async function aksi(fn:()=>Promise<void>){
  setSibuk(true);setGalat('');setPesan('');
  try{await fn()}
  catch(e){
   setGalat(e instanceof Error?e.message:String(e));
   toast('galat','Permintaan belum berhasil. Periksa pesan di halaman ini.');
  }finally{setSibuk(false)}
 }
 async function simpan(){if(!konfig)return;if(tab==='biaya'&&tarif.some(r=>danaBaru.includes(r.kode_prodi)&&!r.kemahasiswaan))throw Error('Isi nominal dana kemahasiswaan atau lepas centangnya.');const {error}=await db.rpc('simpan_rancangan_pmb',{p_id:konfig.id,p_konfigurasi:konfig,p_prodi:tarif});if(error)throw Error(error.message);setBerubah(false);setEdit(false);setEditBaris(null);toast('sukses','Rancangan PMB tersimpan.');setPesan('Tersimpan. Klik Edit untuk mengubah lagi.');}
 async function batalBaris(){if(!konfig||!editBaris)return;const {data,error}=await db.from('pengaturan_prodi').select('*').eq('konfigurasi_id',konfig.id).eq('kode_prodi',editBaris).single();if(error)throw Error(error.message);setTarif(rows=>rows.map(r=>r.kode_prodi===editBaris?data:r));setEditBaris(null);setEdit(false);setBerubah(false)}
 function tindakanBaris(r:Tarif,diTabel=false){
  if(editBaris===r.kode_prodi)return <div className="v2-row-actions">
   <button className="v2-primary" disabled={sibuk||!berubah} onClick={()=>void aksi(simpan)}>Simpan</button>
   <button disabled={sibuk} onClick={()=>void aksi(batalBaris)}>Batal</button>
  </div>;
  const disabled=sibuk||!rancangan||berubah||!!editBaris;
  function mulaiEdit(){setEdit(true);setDanaBaru([]);setEditBaris(r.kode_prodi);setPesan('')}
  if(diTabel)return <MenuAksi label={'Aksi '+r.kode_prodi} items={[
   {label:'Edit tarif '+r.kode_prodi,icon:Pencil,disabled,onSelect:mulaiEdit},
  ]}/>;
  return <div className="v2-row-actions"><button disabled={disabled} onClick={mulaiEdit}>Edit</button></div>;
 }
 function danaReguler(r:Tarif){if(r.ipi>0)return <small>Termasuk IPI · tidak ditagih terpisah</small>;const editable=bolehEditBaris(r);const on=r.kemahasiswaan>0||editable&&danaBaru.includes(r.kode_prodi);return <div><label className="v2-check"><input type="checkbox" checked={on} disabled={!editable||sibuk} onChange={e=>{setDanaBaru(list=>e.target.checked?[...list,r.kode_prodi]:list.filter(k=>k!==r.kode_prodi));if(!e.target.checked)ubah(r.kode_prodi,{kemahasiswaan:0})}}/>Kenakan</label>{on&&angka(r,'kemahasiswaan')}</div>}
 function angka(r:Tarif,b:keyof Tarif){const jumlah=['sks_semester_1','bulan_semester_1','lama_bulan'].includes(b);return jumlah?<input aria-label={`${r.kode_prodi} ${b}`} type="number" min="0" value={String(r[b])} disabled={!bolehEditBaris(r)||sibuk} onChange={e=>ubah(r.kode_prodi,{[b]:Number(e.target.value)})}/>:<InputRupiah label={`${r.kode_prodi} ${b}`} nilai={r[b] as number|null} disabled={!bolehEditBaris(r)||sibuk} kosong={b==='biaya_daftar'} ubah={n=>ubah(r.kode_prodi,{[b]:n})}/>}
 const simulasiCalon=harga&&<>
  {opsiPotongan.length>1&&<div className="v2-potongan-opsi"><b>Potongan SPA yang mungkin</b>{opsiPotongan.map(o=><p key={o.id??"umum"}>{o.nama}: {uang(o.nominal)}{o.syarat?` · ${o.syarat}`:""}</p>)}<small>Sistem menyarankan potongan terbesar. Nilai final menunggu verifikasi.</small></div>}<Rincian harga={harga}/>
 </>;
 const judul=pendaftaranAdmin?'Formulir calon':halaman==='admin'?'Pengaturan PMB':halaman==='operator'?(detailId?'Detail pendaftaran':bagian==='pemeriksaan'?'Pemeriksaan pendaftaran':bagian==='status'?'Status pendaftaran':'Pendaftaran masuk'):halaman==='calon'?({pendaftaran:'Pendaftaran saya',status:'Status pendaftaran',pemeriksaan:'Pendaftaran saya'})[bagian]:'PMB UTDI';
 return <main id={halaman==='publik'?'konten-utama':undefined} tabIndex={halaman==='publik'?-1:undefined} className={halaman==='publik'?'v2':'portal-content'}>{halaman==='publik'&&chrome&&<header className="v2-header"><a href="/">UTDI <b>PMB</b></a><nav aria-label="Navigasi publik"><a href="/#informasi">Informasi PMB</a><a href="#simulasi">Simulasi biaya</a><a href={akun?tujuanPortal(peran):'/masuk'}>{akun?'Akun saya':'Masuk / Daftar'}</a></nav></header>}
 {halaman==='publik'&&<><LandingHero title={konfig?.judul} description={konfig?.deskripsi} period={konfig?.nama} startsOn={konfig?.mulai} endsOn={konfig?.selesai}/><LandingTrustBar/><LandingPathways hasPackages={!!konfig}/><LandingFinder/><LandingPrograms/><LandingCosts konfigurasi={konfig} prodi={prodi} tarif={tarif} loading={muat}/><LandingScholarships konfigurasi={konfig} prodi={prodi} loading={muat}/><LandingRegistration afterRegistration={konfig?.setelah_daftar} hasPublishedPeriod={!!konfig} loading={muat}/><LandingTestimonials/><LandingCampus/><LandingFaq/></>}
 <div className="v2-main">{halaman!=='publik'&&<><h1>{judul}</h1>{pendaftaranAdmin&&<><Link className="v2-back-link" href="/admin/proses">← Kembali ke ringkasan proses</Link><p>{pendaftaranAdmin.nama} · {pendaftaranAdmin.email}</p></>}</>}{muat&&(halaman==='publik'?<p>Memuat…</p>:<SkeletonLoader label="Memuat data PMB"/>)}{galat&&<div className="v2-error" role="alert">{galat}</div>}{pesan&&<div className="v2-success" role="status">{pesan}</div>}
 {halaman==='admin'&&peran==='admin'&&<><section className="v2-panel"><div className="v2-toolbar"><label>Periode<select value={pilihanVersi} disabled={matriksEdit} onChange={e=>{if(berubah)setBuangEdit({aksi:'pindah',id:e.target.value});else setPilihanVersi(e.target.value)}}><option value="">Pilih periode</option>{versi.filter(v=>lihatArsip||v.status!=='arsip').map(v=><option key={v.id} value={v.id}>{labelVersiPmb(v)}</option>)}</select></label><label className="v2-check"><input type="checkbox" checked={lihatArsip} disabled={matriksEdit} onChange={e=>{setLihatArsip(e.target.checked);if(!e.target.checked&&konfig?.status==='arsip')setPilihanVersi(versi.find(v=>v.status==='rancangan'||v.status==='terbit')?.id??'')}}/> Lihat versi arsip</label><label>Nama rancangan baru<input value={namaVersi} onChange={e=>setNamaVersi(e.target.value)}/></label><button disabled={sibuk||matriksEdit} onClick={()=>void aksi(async()=>{if(matriksEdit)return;const {data,error}=await db.rpc('buat_rancangan_pmb',{p_nama:namaVersi});if(error)throw Error(error.message);await baca();setPilihanVersi(data)})}>Buat rancangan / salin terbit</button></div></section>{konfig&&<>{(konfig.status==='terbit'||rancangan)&&<div className="v2-config-actions"><span>{rancangan?'Simpan setiap perubahan, periksa pratinjau, lalu terbitkan rancangan.':'Koreksi versi terbit membuat rancangan baru untuk seluruh pengaturan PMB.'}</span><div className="v2-config-buttons">{konfig.status==='terbit'?<button className="v2-primary" disabled={sibuk} onClick={()=>void aksi(async()=>{const {data,error}=await db.rpc('revisi_konfigurasi_pmb',{p_id:konfig.id});if(error)throw Error(error.message);await baca();setPilihanVersi(data);toast('sukses','Rancangan koreksi siap diedit.');setPesan('Salinan revisi tersedia. Klik Edit, simpan koreksi, lalu terbitkan ulang. Tarif pendaftar sebelumnya tetap tersimpan.')})}>Koreksi versi terbit</button>:<>
 {versiTerbit&&<button type="button" disabled={sibuk} onClick={()=>setKonfirmasiBatalKoreksi(true)}>Batal koreksi</button>}
 <button disabled={sibuk||berubah||matriksEdit} onClick={()=>setTab('pratinjau')}>Pratinjau</button><button className="v2-primary" disabled={sibuk||berubah||matriksEdit||tab!=='pratinjau'} title={tab!=='pratinjau'?'Buka Pratinjau sebelum menerbitkan':''} onClick={()=>setKonfirmasiTerbit(true)}>Terbitkan</button></>}</div></div>}<ConfirmDialog
 open={konfirmasiBatalKoreksi&&rancangan&&!!versiTerbit} danger={berubah||matriksEdit}
 title="Keluar dari koreksi?"
 description="Anda akan kembali ke versi terbit. Perubahan yang sudah disimpan tetap ada di rancangan. Isian yang belum disimpan akan dibuang."
 cancelLabel="Lanjut koreksi"
 confirmLabel="Kembali ke versi terbit"
 busy={sibuk}
 onCancel={()=>setKonfirmasiBatalKoreksi(false)}
 onConfirm={()=>{
  if(!versiTerbit||sibuk)return;
  setKonfirmasiBatalKoreksi(false);
  setMatriksEdit(false);
  setGalat('');
  setPesan('');
  setPilihanVersi(versiTerbit.id);
 }}
/>
 {hapusAngsuran&&<ConfirmDialog open danger title="Hapus angsuran IPI?"
  description={`Angsuran ke-${hapusAngsuran.i+1} untuk ${hapusAngsuran.r.kode_prodi} akan dihapus dari isian. Periksa persentase angsuran sebelum menyimpan rancangan.`}
  confirmLabel="Hapus angsuran" busy={sibuk} onCancel={()=>setHapusAngsuran(null)}
  onConfirm={()=>{
   const {r,i}=hapusAngsuran;
   setHapusAngsuran(null);
   if(bolehEditBaris(r)&&!sibuk&&r.angsuran_ipi.length>1)ubah(r.kode_prodi,{angsuran_ipi:r.angsuran_ipi.filter((_,n)=>n!==i)});
  }}
 />}
 <ConfirmDialog open={buangEdit!==null} danger
  title={buangEdit?.aksi==='pindah'?'Pindah periode?':'Batalkan perubahan?'}
  description="Perubahan yang belum disimpan akan hilang. Data yang sudah disimpan tetap tersedia."
  cancelLabel="Lanjut edit" confirmLabel={buangEdit?.aksi==='pindah'?'Buang dan pindah':'Buang perubahan'}
  busy={sibuk} onCancel={()=>setBuangEdit(null)}
  onConfirm={()=>{
   if(!buangEdit||sibuk)return;
   setBuangEdit(null);
   if(buangEdit.aksi==='pindah')setPilihanVersi(buangEdit.id);
   else void aksi(baca);
  }}
 />
 <ConfirmDialog open={konfirmasiTerbit&&rancangan} title="Terbitkan pengaturan PMB?" description="Periode, biaya, jalur, dan aturan pada rancangan ini akan berlaku bagi calon di halaman publik. Versi yang sedang tayang akan menjadi arsip." confirmLabel="Ya, terbitkan" busy={sibuk} onCancel={()=>setKonfirmasiTerbit(false)} onConfirm={()=>{setKonfirmasiTerbit(false);void aksi(async()=>{const {error}=await db.rpc('terbitkan_pmb',{p_id:konfig.id});if(error)throw Error(error.message);await baca();toast('sukses','Pengaturan PMB diterbitkan.');setPesan('Konfigurasi berhasil diterbitkan.')})}}/><TabPengaturanPmb terkunci={matriksEdit} aktif={tab} pilih={next=>{if(!matriksEdit)setTab(next)}}/><section key={konfig.id} className="v2-panel" id="panel-pengaturan-pmb" role="tabpanel" aria-labelledby={'tab-pmb-' + tab}>{tab!=='prodi_kip'&&(konfig.status==='arsip'||tab!=='matriks'&&tab!=='paket'&&tab!=='syarat')&&!bolehEdit&&<p className="v2-lock-note">{rancangan?'Tersimpan · Klik Edit untuk mengubah.':konfig.status==='terbit'?'Sudah terbit · Klik Koreksi versi terbit. Perubahan berlaku setelah diterbitkan ulang.':'Versi arsip · Hanya dapat dibaca.'}</p>}
 {tab==='matriks'&&<MatriksPendaftaran key={konfig.id} id={konfig.id} prodi={prodi} rancangan={rancangan} sunting={setMatriksEdit}
   aktifEdit={editBaris} terkunci={sibuk||berubah||!!editBaris||(!rancangan&&konfig.status!=='terbit')}
   tersedia={tarif.filter(r=>r.konfigurasi_id===konfig.id&&r.dibuka).map(r=>r.kode_prodi).sort().join('|')}
   pengaturan={program=>{
    const r=tarif.find(row=>row.konfigurasi_id===konfig.id&&row.kode_prodi===program.kode);
    if(!r)return <p>Pengaturan prodi belum tersedia.</p>;
    const mengedit=editBaris===program.kode;
    return <details key={program.kode} open={mengedit||undefined}>
     <summary>Pengaturan lanjutan {program.nama} · Tarif dasar {r.dibuka?'dibuka':'ditutup'}</summary>
     <p>{rancangan?'Klik Edit untuk mengubah rancangan. Perubahan berlaku setelah terbit.':konfig.status==='terbit'?'Pilih Koreksi versi terbit untuk mengubah pengaturan periode.':'Versi arsip hanya dapat dibaca.'}</p>
     <fieldset disabled={!mengedit||sibuk}>
      <legend>Batas pilihan untuk seluruh periode</legend>
      <label className="v2-check"><input type="checkbox" checked={r.dibuka} onChange={e=>ubah(r.kode_prodi,{dibuka:e.target.checked})}/>Buka prodi melalui tarif dasar</label>
      <p>Kombinasi RPL, kelas malam, dan beasiswa dibuka di Matriks. Nominalnya dilengkapi melalui Paket Jalur.</p>
      {(['seleksi','cara_kuliah'] as const).map(bidang=>{
       if(bidang==='seleksi'&&program.jenjang==='S2')return null;
       const opsi=bidang==='seleksi'?seleksi.filter(([key])=>key!=='tes'):kuliah;
       return <div key={bidang}><strong>{bidang==='seleksi'?'Batas metode seleksi khusus prodi':'Cara kuliah reguler'}</strong>
        <div className="matriks-opsi-prodi">{opsi.map(([key,nama])=><label className="v2-check" key={key}>
         <input type="checkbox" checked={r[bidang].includes(key)} onChange={e=>centang(r,bidang,key,e.target.checked)}/>{nama}
        </label>)}</div></div>
      })}
     </fieldset>
     {rancangan&&<div className="matriks-tombol-prodi">{tindakanBaris(r)}</div>}
    </details>
   }}/>}
 {tab==='biaya'&&<><h2>Tarif per program studi</h2><p>Atur biaya dasar S1 dan S2. Potongan IPI per gelombang diatur di Periode & Gelombang. Untuk pengecualian prodi dan diskon S2, buka Potongan.</p><div className="v2-scroll"><table><thead><tr><th>S1 Reguler</th><th>Biaya daftar</th><th>IPI total</th><th>SPP tetap / semester</th><th>Tarif / SKS</th><th>SKS semester 1</th><th>Dana kemahasiswaan</th><th>Aksi</th></tr></thead><tbody>{tarif.filter(r=>r.kode_prodi!=='MTI').map(r=><tr key={r.kode_prodi}><th>{prodi.find(p=>p.kode===r.kode_prodi)?.nama}</th>{(['biaya_daftar','ipi','spp_tetap','tarif_sks','sks_semester_1'] as const).map(b=><td key={b}>{angka(r,b)}</td>)}<td>{danaReguler(r)}</td><td>{tindakanBaris(r,true)}</td></tr>)}</tbody></table></div><h2>S2 — tarif dasar</h2><div className="v2-scroll"><table><thead><tr><th>Program studi</th><th>Biaya daftar</th><th>SPP / bulan</th><th>Bulan semester 1</th><th>Lama studi (bulan)</th><th>Dana kemahasiswaan</th><th>Aksi</th></tr></thead><tbody>{tarif.filter(r=>r.kode_prodi==='MTI').map(r=><tr key={r.kode_prodi}><th>Teknologi Informasi</th>{(['biaya_daftar','spp_bulanan','bulan_semester_1','lama_bulan'] as const).map(b=><td key={b}>{angka(r,b)}</td>)}<td>{danaReguler(r)}</td><td>{tindakanBaris(r,true)}</td></tr>)}</tbody></table></div><PengaturanBiayaS2 konfigurasi={konfig} prodi={prodi} bagian="pembayaran"/></>}
 {tab==='paket'&&<PengaturanPaket onEditingChange={setMatriksEdit} konfigurasi={konfig} prodi={prodi} bukaReguler={()=>setTab('biaya')}/>}
 {tab==='potongan'&&<><PengaturanBiayaS2 konfigurasi={konfig} prodi={prodi} bagian="potongan"/><hr className="v2-divider"/><h2>Potongan IPI S1 per prodi</h2><p>Secara bawaan Reguler S1 mengikuti potongan gelombang aktif. Gunakan baris prodi hanya jika persentase atau nominalnya berbeda; nilai prodi menggantikan potongan gelombang. Potongan seleksi atau alumni tetap dipilih satu, tidak dijumlahkan.</p><ol className="v2-steps"><li>Klik Edit pada prodi yang dituju.</li><li>Pilih Persentase atau Nominal jika prodi ini berbeda dari gelombang. Isi 0% untuk meniadakan potongan pada prodi tersebut.</li><li>Klik Simpan, periksa hasil pada Pratinjau, lalu terbitkan versi.</li></ol><div className="v2-scroll"><table><thead><tr><th>Program studi</th><th>Bentuk potongan</th><th>Nilai</th><th>Keterangan</th><th>IPI setelah potongan</th><th>Aksi</th></tr></thead><tbody>{tarif.filter(r=>r.kode_prodi!=='MTI').map(r=><tr key={r.kode_prodi}><th>{prodi.find(p=>p.kode===r.kode_prodi)?.nama}</th><td><select aria-label={`${r.kode_prodi} jenis potongan`} disabled={!bolehEditBaris(r)||sibuk} value={r.potongan_jenis??'tidak_ada'} onChange={e=>ubah(r.kode_prodi,{potongan_jenis:e.target.value,potongan_nilai:0})}><option value="tidak_ada">Ikuti gelombang</option><option value="persen">Persentase (%)</option><option value="nominal">Nominal (Rp)</option></select></td><td>{r.potongan_jenis==='persen'?<input aria-label={`${r.kode_prodi} persen potongan`} type="number" min="0" max="100" step="0.01" disabled={!bolehEditBaris(r)||sibuk} value={r.potongan_nilai??0} onChange={e=>ubah(r.kode_prodi,{potongan_nilai:Number(e.target.value)})}/>:<InputRupiah label={`${r.kode_prodi} nominal potongan`} disabled={!bolehEditBaris(r)||sibuk||r.potongan_jenis!=='nominal'} nilai={r.potongan_nilai??0} ubah={n=>ubah(r.kode_prodi,{potongan_nilai:n??0})}/>}</td><td><input aria-label={`${r.kode_prodi} keterangan potongan`} disabled={!bolehEditBaris(r)||sibuk} value={r.potongan_keterangan??''} onChange={e=>ubah(r.kode_prodi,{potongan_keterangan:e.target.value})}/></td><td>{uang(ipiBersih(tarifEstimasi(r),persenGelombang))}</td><td>{tindakanBaris(r,true)}</td></tr>)}</tbody></table></div><AturanPotonganSpa konfigurasi={konfig} prodi={prodi}/></>}
 {tab==='angsuran'&&<><h2>Angsuran IPI S1 dan tagihan pertama</h2><p>Atur tiap prodi. Total persentase IPI harus 100%. Estimasi di bawah memakai potongan gelombang yang aktif saat ini; nilai final calon dikunci saat formulir dikirim.</p>{tarif.filter(r=>r.kode_prodi!=='MTI').map(r=><details className="v2-prodi" key={r.kode_prodi}><summary>{prodi.find(p=>p.kode===r.kode_prodi)?.nama} · {r.angsuran_ipi.length} angsuran</summary>{tindakanBaris(r)}<div className="v2-scroll"><table><thead><tr><th>Angsuran</th><th>Persentase</th><th>Semester</th><th>Estimasi IPI</th><th className="portal-aksi-ringkas">Aksi</th></tr></thead><tbody>{r.angsuran_ipi.map((a,i)=><tr key={i}><th>{i+1}</th><td><input aria-label={`${r.kode_prodi} angsuran ${i+1} persen`} type="number" min="0.01" max="100" step="0.01" value={a.persen} disabled={!bolehEditBaris(r)||sibuk} onChange={e=>ubah(r.kode_prodi,{angsuran_ipi:r.angsuran_ipi.map((x,n)=>n===i?{...x,persen:Number(e.target.value)}:x)})}/></td><td><input aria-label={`${r.kode_prodi} angsuran ${i+1} semester`} type="number" min="1" max="8" value={a.semester} disabled={!bolehEditBaris(r)||sibuk} onChange={e=>ubah(r.kode_prodi,{angsuran_ipi:r.angsuran_ipi.map((x,n)=>n===i?{...x,semester:Number(e.target.value)}:x)})}/></td><td>{uang(nominalAngsuran(tarifEstimasi(r),i,persenGelombang))}</td><td><MenuAksi label={'Aksi angsuran '+(i+1)} items={[{
  label:`Hapus angsuran ${i+1} ${r.kode_prodi}`,icon:Trash2,danger:true,
  disabled:!bolehEditBaris(r)||sibuk||r.angsuran_ipi.length===1,onSelect:()=>setHapusAngsuran({r,i}),
 }]}/></td></tr>)}</tbody></table></div><p>Total: <b>{r.angsuran_ipi.reduce((s,a)=>s+a.persen,0)}%</b></p><button disabled={!bolehEditBaris(r)||sibuk||r.angsuran_ipi.length>=12} onClick={()=>ubah(r.kode_prodi,{angsuran_ipi:[...r.angsuran_ipi,{persen:0,semester:r.angsuran_ipi.at(-1)?.semester??1}]})}>+ Angsuran</button><fieldset><legend>Masuk tagihan kuliah pertama (H+30 diterima)</legend>{komponen.map(([v,l])=><label className="v2-check" key={v}><input type="checkbox" disabled={!bolehEditBaris(r)||sibuk} checked={r.tagihan_pertama.includes(v)} onChange={e=>centang(r,'tagihan_pertama',v,e.target.checked)}/>{l}</label>)}</fieldset></details>)}<p>Cara bayar S2 tersedia dalam pilihan Bulanan, Semesteran, dan Sekaligus. Jumlah bulan yang masuk tagihan awal untuk pilihan Bulanan diatur di Tarif Prodi. Potongan diatur di tab Potongan.</p></>}
 {tab==='informasi'&&<><h2>Periode dan gelombang pendaftaran</h2><p>Atur tahun akademik, semester masuk, tanggal pendaftaran, dan gelombang yang berlaku. Reguler S1 hanya tersedia pada semester ganjil.</p><div className="v2-form v2-periode-form"><label>Tahun akademik mulai<input type="number" min="2000" max="2099" disabled={!bolehEdit||!!editBaris||sibuk} value={konfig.tahun_akademik_mulai} onChange={e=>{setKonfig({...konfig,tahun_akademik_mulai:Number(e.target.value)});setBerubah(true)}}/><small>Contoh: 2027 untuk TA 2027/2028. Nomor baru dimulai 2700001.</small></label><label>Semester masuk<select disabled={!bolehEdit||!!editBaris||sibuk} value={konfig.semester_masuk} onChange={e=>{setKonfig({...konfig,semester_masuk:e.target.value as 'ganjil'|'genap'});setBerubah(true)}}><option value="ganjil">Ganjil</option><option value="genap">Genap</option></select></label>{(['nama','mulai','selesai'] as const).map(b=><label key={b}>{({nama:'Nama periode',mulai:'Pendaftaran dibuka',selesai:'Pendaftaran ditutup'})[b]}<input type={b==='nama'?'text':'date'} disabled={!bolehEdit||!!editBaris||sibuk} value={konfig[b]??''} onChange={e=>{setKonfig({...konfig,[b]:e.target.value});setBerubah(true)}}/></label>)}</div><PengaturanGelombang konfigurasi={konfig} prodi={prodi}/></>}
 {tab==='syarat'&&<PersyaratanAdmin key={konfig.id} konfigurasiId={konfig.id} draft={rancangan} prodi={prodi}/>}
 {tab==='prodi_kip'&&<PengaturanProdiKip db={db} tahun={konfig.tahun_akademik_mulai}/>}
 {tab==='pratinjau'&&<><h2>Pratinjau biaya tersimpan</h2>{berubah?<p>Simpan rancangan dahulu agar perhitungan memakai data terbaru.</p>:<><select aria-label="Prodi pratinjau" value={kode} onChange={e=>setKode(e.target.value)}><option value="">Pilih prodi</option>{prodi.map(p=><option key={p.kode} value={p.kode}>{p.jenjang} {p.nama}</option>)}</select>{prodiAktif?.jenjang==='S2'&&<div className="v2-form"><label>Cara bayar<select value={caraBayarS2} onChange={e=>setCaraBayarS2(e.target.value as SkemaBayarPmb)}>{Object.entries(labelSkemaBayar).map(([nilai,label])=><option key={nilai} value={nilai}>{label}</option>)}</select></label><label>Kategori calon<select value={klaimS2} onChange={e=>setKlaimS2(e.target.value as 'umum'|'alumni'|'alumni_terbaik')}><option value="umum">Umum</option><option value="alumni">Alumni UTDI</option><option value="alumni_terbaik">Alumni UTDI · lulusan terbaik</option></select></label></div>}{harga&&<Rincian harga={harga}/>}<PratinjauPaketMatriks id={konfig.id}/><hr className="v2-divider"/><PersyaratanAdmin key={konfig.id} konfigurasiId={konfig.id} draft={false} prodi={prodi} hanyaKip/></>}</>}
 </section>{rancangan&&tab!=='matriks'&&tab!=='paket'&&tab!=='syarat'&&tab!=='pratinjau'&&tab!=='prodi_kip'&&<div className="v2-actions"><span>{berubah?'Belum disimpan':edit?'Mode edit':'Tersimpan'}</span>{!edit?<button disabled={sibuk} onClick={()=>setEdit(true)}>Edit</button>:<button disabled={sibuk} onClick={()=>{if(berubah)setBuangEdit({aksi:'batal'});else void aksi(baca)}}>Batal edit</button>}<button className="v2-primary" disabled={sibuk||!berubah||!edit} onClick={()=>void aksi(simpan)}>Simpan</button></div>}</>}</>}
 {halaman==='publik'&&<section id="informasi" className="v2-info">{[['Jadwal',konfig?`${konfig.mulai??'Belum ditetapkan'} — ${konfig.selesai??'Belum ditetapkan'}`:'Belum ada periode terbit'],['Syarat',konfig?.syarat||'Syarat akan diumumkan admisi.']].map(([h,t])=><article key={h}><h2>{h}</h2><p>{t}</p></article>)}</section>}
 {seleksiAktif&&<SeleksiKipCalon key={seleksiAktif.id} seleksi={seleksiAktif} galatJadwal={galatJadwal}/>}
 {halaman==='calon'&&bagian==='pendaftaran'&&!daftar.length&&<section className="v2-panel pilihan-pendaftaran">
  <h2>Pilihan pendaftaran</h2>
  <div className="v2-form"><label>Jenis pendaftaran<select value={jenisMasuk} onChange={e=>{
   const next=e.target.value as typeof jenisMasuk;
   setJenisMasuk(next);setJenjangCalon(next==='s2'?'S2':'S1');setPeriodeDipilih(false);pilihPendaftaranCalon(null);
   setPilihanVersi(next==='s1_non_rpl'?versi.find(v=>v.semester_masuk==='ganjil')?.id??'':versi.length===1?versi[0].id:'');
  }}><option value="s1_non_rpl">S1 Non-RPL</option><option value="s1_rpl">S1 RPL</option><option value="s2">S2</option></select></label>
  {perluPilihPeriode&&<label>Semester masuk <span className="signup-wajib">*</span><select required value={periodeDipilih?pilihanVersi:''} onChange={e=>{setPilihanVersi(e.target.value);setPeriodeDipilih(!!e.target.value);pilihPendaftaranCalon(null)}}>
   <option value="">Pilih semester masuk</option>{versi.map(v=><option key={v.id} value={v.id}>{v.nama.replace(/(?:\s*·\s*revisi)+\s*$/i,'').trim()} · {v.semester_masuk==='genap'?'Genap':'Ganjil'}</option>)}
  </select></label>}</div>
  {(!perluPilihPeriode||periodeDipilih)&&<><p>Periode masuk: <strong>{konfig?.nama.replace(/(?:\s*·\s*revisi)+\s*$/i,'').trim()} · {konfig?.semester_masuk==='genap'?'Genap':'Ganjil'}</strong></p>
  <div className="v2-form"><PilihanPendaftaran opsi={opsiJenis} jenisTerkunci
    jenjang={jenisMasuk==='s2'?'S2':'S1'}
    pilihan={pilihanCalon}
    ubahJenjang={jenjang=>{setJenjangCalon(jenjang);pilihPendaftaranCalon(null)}}
    ubahProdi={kode=>pilihPendaftaranCalon(opsiJenis.find(o=>o.prodi.kode===kode)??null)}
    ubahPilihan={pilihPendaftaranCalon}/></div></>}
 </section>}
 {(halaman==='calon'&&bagian==='pendaftaran'&&!daftar.length&&(pilihanDaftar==='reguler'||pilihanDaftar==='s2'))&&<section id="simulasi" className="v2-panel"><h2>Seleksi dan pembiayaan</h2><div className="v2-form">{aktif&&<>{prodiAktif?.jenjang!=='S2'&&<PilihanDasarSeleksi opsi={aktif.seleksi.filter(s=>!metodeTutup.includes(s))} nilai={jalur} ubah={setJalur}/>}<LabelIsian petunjuk="Tatap muka di kampus; Smart Learning/Hybrid mengikuti aturan prodi.">Cara kuliah<select value={cara} onChange={e=>setCara(e.target.value)}>{aktif.cara_kuliah.map(s=><option key={s} value={s}>{kuliah.find(x=>x[0]===s)?.[1]??s}</option>)}</select></LabelIsian></>}{prodiAktif?.jenjang==='S2'?<div className="pilihan-biaya-s2"><LabelIsian petunjuk="Pilih waktu pembayaran; rincian tagihan awal ada pada simulasi.">Cara bayar<select value={caraBayarS2} aria-describedby="cara-bayar-s2-info" onChange={e=>setCaraBayarS2(e.target.value as SkemaBayarPmb)}>{Object.entries(labelSkemaBayar).filter(([key])=>skemaS2Terbuka.includes(key)).map(([nilai,label])=><option key={nilai} value={nilai}>{label}</option>)}</select></LabelIsian><LabelIsian petunjuk="Klaim alumni/lulusan terbaik diperiksa petugas.">Status alumni<select value={klaimS2} onChange={e=>setKlaimS2(e.target.value as 'umum'|'alumni'|'alumni_terbaik')}><option value="umum">Bukan alumni UTDI</option><option value="alumni">Alumni UTDI</option><option value="alumni_terbaik">Alumni UTDI dan lulusan terbaik</option></select></LabelIsian><small id="cara-bayar-s2-info">{caraBayarS2==='bulanan'?(harga?.bulan_awal_s2?`Tagihan awal mencakup ${harga.bulan_awal_s2} bulan pertama.`:'Tagihan awal mencakup beberapa bulan sesuai aturan prodi.'):caraBayarS2==='semesteran'?'Bayar SPP per semester.':'Bayar seluruh biaya kuliah dalam satu tagihan.'}</small></div>:pilihanDaftar==='reguler'?<><label className="v2-check pendaftaran-alumni"><input type="checkbox" checked={alumni} onChange={e=>setAlumni(e.target.checked)}/><span>Saya alumni, keluarga inti alumni, atau memiliki hubungan kekerabatan dengan alumni UTDI.</span></label>{alumni&&<div className="pendaftaran-alumni-info"><strong>Potongan alumni</strong><span>{opsiPotongan.some(o=>o.dasar==='alumni')?`Potongan yang dapat diajukan: ${uang(Math.max(...opsiPotongan.filter(o=>o.dasar==='alumni').map(o=>o.nominal)))}. Kelayakan diperiksa operator.`:'Belum ada nominal potongan alumni aktif untuk prodi ini. Kelayakan klaim tetap dapat diperiksa operator.'}</span><small>Potongan IPI hanya berlaku satu: gelombang, seleksi, atau alumni. Sistem menyarankan nilai terbesar yang memenuhi syarat.</small></div>}</>:null}</div>{aktif&&<p>{aktif.syarat}</p>}{harga&&<>{halaman==='calon'&&(peran==='calon'||!!pendaftaranAdmin)?<FormulirAwal simulasi={simulasiCalon} pendaftaranAdmin={pendaftaranAdmin} key={[kode,jalur,cara,String(alumni)].join(":")} caraBayarS2={prodiAktif?.jenjang==='S2'?caraBayarS2:undefined} klaimS2={prodiAktif?.jenjang==='S2'?klaimS2:undefined} konfigurasiId={konfig!.id} kodeProdi={kode} jenjang={prodi.find(p=>p.kode===kode)?.jenjang??'S1'} jalur='non_rpl' harga={hargaDasar} dasarSeleksi={jalur} caraKuliah={cara} alumni={pilihanDaftar==='reguler'&&alumni} selesai={selesaiAdmin??(async info=>{await bacaDaftar();setPesan(info??'Pendaftaran berhasil dikirim.')})}/>:<>{simulasiCalon}<a className="v2-primary" href={akun?tujuanPortal(peran):'/masuk'}>{akun?'Lanjutkan ke akun saya':'Buat akun / masuk untuk mendaftar'}</a></>}</>}</section>}
 {(halaman==='publik'||halaman==='calon'&&bagian==='pendaftaran'&&!daftar.length&&pilihanCalon&&pilihanDaftar!=='reguler'&&pilihanDaftar!=='s2')&&konfig&&<PaketPendaftaran key={pilihanCalon?[pilihanDaftar,pilihanCalon.prodi.kode,pilihanCalon.kelas].join(':'):'semua'} pilihan={halaman==='calon'?paketCalonTerpilih:undefined} kelompok={halaman==='calon'?pilihanDaftar:undefined} konfigurasi={konfig} prodi={prodi} halaman={halaman==='calon'?'calon':'publik'} peran={peran} akun={akun} pendaftaranAdmin={pendaftaranAdmin} selesai={selesaiAdmin??(async info=>{await bacaDaftar();setPesan(info??'Pendaftaran berhasil dikirim.')})}/>}
 {(halaman==='operator'||halaman==='calon'&&akun&&!pendaftaranAdmin)&&<section id="akun" className="v2-panel"><h2>{halaman==='operator'?(detailId?'Data calon dan berkas':'Daftar pendaftar'):'Pendaftaran tersimpan'}</h2>{halaman==='operator'&&detailId&&<div className="v2-toolbar pendaftaran-detail-navigation"><a className="v2-back-link" href={peran==='admin'?'/admin/proses':'/operator'}>← Kembali ke ringkasan proses</a></div>}{halaman==='operator'&&!detailId&&<input placeholder="Cari nama atau nomor pendaftaran" value={cari} onChange={e=>setCari(e.target.value)}/>} {!daftar.length&&<p>Belum ada pendaftaran.</p>}{halaman==='operator'&&!detailId&&daftar.length>0&&<div className="pendaftaran-table-head" aria-hidden="true"><span>Nomor</span><span>Nama pendaftar</span><span>Program studi</span><span>Status</span></div>}{daftar.filter(p=>(p.nama+' '+p.nomor).toLowerCase().includes(cari.toLowerCase())&&(!detailId||p.id===detailId)).map(p=><details className="v2-prodi pendaftaran-table-item" key={p.id} open={halaman==='calon'?bagian!=='pendaftaran':p.id===detailId}><summary className="pendaftaran-table-row"><span>{p.nomor}</span><strong>{p.nama}</strong><span>{prodi.find(x=>x.kode===p.kode_prodi)?.nama??p.kode_prodi}</span><span className={`pendaftaran-table-status${p.status==='diterima'?' is-accepted':''}`}>{halaman==='calon'?statusPendaftaranCalon(p):p.status==='diterima'?'DITERIMA':p.status}</span></summary><dl className="pendaftaran-ringkas pendaftaran-pilihan">{!dataKip[p.id]&&(p.rincian_biaya as {kelompok?:string}).kelompok!=='kip'&&<div><dt>Dasar seleksi</dt><dd>{p.dasar_seleksi==='seleksi_s2'?'S2 tanpa pilihan dasar seleksi':p.dasar_seleksi}</dd></div>}<div><dt>Kelas</dt><dd>{labelKelasPmb((p.rincian_biaya as Harga & {kelas?:string}).kelas??'reguler',prodi.find(x=>x.kode===p.kode_prodi)?.jenjang)}</dd></div><div><dt>Cara kuliah</dt><dd>{p.cara_kuliah}</dd></div><div><dt>Biaya pendaftaran</dt><dd>{p.rincian_biaya.biaya_daftar===0&&biayaDaftarTerverifikasi(p,tagihan)&&!tagihan.some(t=>t.pendaftaran_id===p.id&&t.jenis==='pendaftaran'&&t.nominal>0)?'Gratis (Rp0)':labelStatusPembayaran(tagihan,p.id,'pendaftaran',p.status)}</dd></div><div><dt>Registrasi</dt><dd>{penerimaKip(p)&&['dikirim','diperiksa'].includes(p.status)&&p.rincian_biaya.tagihan_pertama===0?'Lunas · KIP (Rp0)':labelStatusPembayaran(tagihan,p.id,'kuliah_pertama',p.status)}</dd></div><div><dt>Kontak</dt><dd>{p.telepon}</dd></div><div><dt>Asal sekolah / perguruan tinggi</dt><dd>{p.asal_sekolah}</dd></div></dl>{dataAwal[p.id]&&<dl className="pendaftaran-ringkas"><div><dt>Email</dt><dd>{dataAwal[p.id].email}</dd></div>{dataAwal[p.id].nomor_identitas&&<><div><dt>{dataAwal[p.id].jenis_identitas==='nik'?'NIK':'Paspor'}</dt><dd>{dataAwal[p.id].nomor_identitas}</dd></div><div><dt>Lahir</dt><dd>{dataAwal[p.id].tempat_lahir}, {formatTanggalId(dataAwal[p.id].tanggal_lahir)}</dd></div><div><dt>Agama</dt><dd>{dataAwal[p.id].agama}</dd></div><div><dt>Alamat tinggal calon</dt><dd>{[dataAwal[p.id].alamat_tinggal,dataAwal[p.id].desa_kelurahan_tinggal,dataAwal[p.id].kecamatan_tinggal].filter(Boolean).join(', ')||'Belum diisi'}</dd></div><div><dt>Kabupaten/kota tempat tinggal calon</dt><dd>{dataAwal[p.id].kabupaten_tinggal||'Belum diisi'}</dd></div><div><dt>Provinsi tempat tinggal calon</dt><dd>{dataAwal[p.id].provinsi_tinggal||'Belum diisi'}</dd></div></>}<div><dt>Jalur masuk</dt><dd>{dataAwal[p.id].jalur_masuk==='rpl'?'RPL':'Non-RPL'}</dd></div>{dataAwal[p.id].nisn&&!dataKip[p.id]&&<div><dt>{dataAwal[p.id].nisn_pengganti?'Kode pengganti NISN (internal PMB)':'NISN'}</dt><dd>{dataAwal[p.id].nisn}</dd></div>}{dataAwal[p.id].npsn&&<div><dt>NPSN</dt><dd>{dataAwal[p.id].npsn}</dd></div>}{dataAwal[p.id].jenis_sekolah&&<div><dt>Jenis sekolah</dt><dd>{dataAwal[p.id].jenis_sekolah}</dd></div>}{dataAwal[p.id].jurusan_sekolah&&<div><dt>Jurusan sekolah</dt><dd>{dataAwal[p.id].jurusan_sekolah}</dd></div>}<div><dt>Kabupaten/kota sekolah atau kampus asal</dt><dd>{dataAwal[p.id].kota_kabupaten_asal||'Belum diisi'}</dd></div><div><dt>Provinsi sekolah atau kampus asal</dt><dd>{dataAwal[p.id].provinsi_asal||'Belum diisi'}</dd></div>{dataAwal[p.id].status_kelulusan&&<div><dt>Kelulusan</dt><dd>{dataAwal[p.id].status_kelulusan==='kelas_12'?'Kelas 12':dataAwal[p.id].tahun_lulus}</dd></div>}{dataAwal[p.id].pembiayaan_diminati&&<div><dt>Minat pembiayaan</dt><dd>{dataAwal[p.id].pembiayaan_diminati}</dd></div>}{dataAwal[p.id].catatan_calon&&<div><dt>Catatan calon</dt><dd>{dataAwal[p.id].catatan_calon}</dd></div>}</dl>}{dataKip[p.id]&&<section className="pendaftaran-kip-ringkas"><h3>Data tambahan KIP Kuliah</h3>{p.hasil_pembiayaan==='menunggu'&&<p><strong>Menunggu seleksi KIP</strong></p>}<dl className="pendaftaran-ringkas">{([['Prodi pilihan 1',prodi.find(x=>x.kode===(dataKip[p.id].kode_prodi_1??p.kode_prodi))?.nama??dataKip[p.id].kode_prodi_1??p.kode_prodi],['Prodi pilihan 2',prodi.find(x=>x.kode===dataKip[p.id].kode_prodi_2)?.nama??dataKip[p.id].kode_prodi_2],[dataAwal[p.id]?.nisn_pengganti?'Kode pengganti NISN (internal PMB)':'NISN',dataKip[p.id].nisn],['Jenis kelamin',dataKip[p.id].jenis_kelamin==='L'?'Laki-laki':'Perempuan'],['Nomor KK',dataKip[p.id].nomor_kk],['RT / RW / dusun',`${dataKip[p.id].rt} / ${dataKip[p.id].rw} / ${dataKip[p.id].dusun}`],['Ibu kandung',dataKip[p.id].nama_ibu_kandung],['Ayah',dataKip[p.id].nama_ayah||'Belum diisi'],['Telepon calon',dataKip[p.id].telepon_calon],['Seluler ibu',dataKip[p.id].telepon_seluler_ibu||'Belum diisi'],['WhatsApp ibu',dataKip[p.id].whatsapp_ibu||'Belum diisi'],['Seluler ayah',dataKip[p.id].telepon_seluler_ayah||'Belum diisi'],['WhatsApp ayah',dataKip[p.id].whatsapp_ayah||'Belum diisi'],['Rata-rata rapor semester 4',String(dataKip[p.id].nilai_rapor_4)],['Rata-rata rapor semester 5',String(dataKip[p.id].nilai_rapor_5)],['Rata-rata rapor semester 6',dataKip[p.id].nilai_rapor_6==null?'Belum ada':String(dataKip[p.id].nilai_rapor_6)],['Prestasi khusus',dataKip[p.id].prestasi_khusus||'Tidak diisi']] as [string,string][]).map(([label,nilai])=><div key={label}><dt>{label}</dt><dd>{nilai}</dd></div>)}</dl></section>}{(halaman==='operator'||halaman==='calon'&&bagian==='pendaftaran')&&dataRegistrasi[p.id]&&<RingkasanRegistrasi data={dataRegistrasi[p.id]}/>}{(berkasAwal[p.id]?.length>0||integrasiDriveAktif&&p.status==='diterima'&&biayaDaftarTerverifikasi(p,tagihan)&&!!suratPenerimaan[p.id]?.id_drive)&&<div className="pendaftaran-berkas"><UnduhanPendaftaran berkas={berkasAwal[p.id]??[]} calon={halaman==='calon'} rpl={(p.rincian_biaya as Harga & {jalur?:string}).jalur==='rpl'} sibuk={sibuk} unduh={item=>void aksi(async()=>{await unduhBerkas(item);toast('sukses','Unduhan berkas dimulai.');if(halaman!=='calon')setPesan('Berkas diunduh.')})}/>{integrasiDriveAktif&&p.status==='diterima'&&biayaDaftarTerverifikasi(p,tagihan)&&suratPenerimaan[p.id]?.id_drive&&<><button type="button" className="v2-primary pendaftaran-surat-utama" disabled={sibuk} onClick={()=>void aksi(async()=>{await unduhSurat(p.id);toast('sukses','Unduhan surat penerimaan dimulai.');if(halaman!=='calon')setPesan('Surat penerimaan diunduh.')})}>Unduh surat penerimaan (PDF)</button>{halaman==='operator'&&Number(suratPenerimaan[p.id]?.versi_pdf??1)<3&&<button type="button" disabled={sibuk} onClick={()=>void aksi(async()=>{await prosesSurat(p.id,true);toast('sukses','PDF surat penerimaan diperbarui.');setPesan('Surat PDF diperbarui tanpa mengirim ulang email.')})}>Perbarui surat PDF</button>}</>}</div>}{integrasiDriveAktif&&halaman==='operator'&&p.status==='diterima'&&!biayaDaftarTerverifikasi(p,tagihan)&&<p className="v2-note">Surat penerimaan menunggu biaya daftar dinyatakan lunas oleh Keuangan. Buka Proses PMB → Pembayaran untuk verifikasi manual.</p>}{p.cara_bayar_s2&&!p.verifikasi_biaya_s2&&<p className="v2-note">Klaim potongan S2 menunggu pemeriksaan petugas. Tagihan kuliah final belum diterbitkan.</p>}{halaman==='operator'&&(p.rincian_biaya.individual?<RingkasanIndividual plan={p.rincian_biaya.individual}/>:p.paket_biaya_id?<RincianPaket harga={p.rincian_biaya as unknown as HargaPaket}/>:<Rincian harga={p.rincian_biaya}/>)}<p className="pendaftaran-status"><b>Status pendaftaran: {halaman==='calon'?statusPendaftaranCalon(p):p.status==='diterima'?'DITERIMA':p.status==='dikirim'?'Sudah dikirim':p.status==='diperiksa'?'Sedang diperiksa':p.status==='ditolak'?'Ditolak':p.status}</b></p><RiwayatPilihanPmb key={`${p.id}-${p.nama}-${p.kode_prodi}-${p.paket_biaya_id}-${p.dasar_seleksi}`} pendaftaranId={p.id} prodi={prodi}/>{halaman==='calon'&&bagian==='pendaftaran'&&<div className="v2-toolbar pendaftaran-calon-actions">{p.status!=='diterima'&&!biayaDaftarTerverifikasi(p,tagihan)&&<a className="v2-primary" href="/calon/tagihan">Bayar sekarang</a>}{p.status==='diterima'&&<a className="v2-primary" href={registrasiTerverifikasi(p,tagihan.filter(t=>t.pendaftaran_id===p.id))?'/calon/registrasi':'/calon/tagihan'}>{registrasiTerverifikasi(p,tagihan.filter(t=>t.pendaftaran_id===p.id))?'Lanjutkan registrasi dan aktivasi NIM':'Lihat tagihan registrasi'}</a>}<Link href="/calon/biaya">{p.status==='diterima'?'Rincian pembiayaan':'Perkiraan pembiayaan'}</Link></div>}{halaman==='operator'&&tagihan.filter(t=>t.pendaftaran_id===p.id).map(t=><p key={t.id}><b>{({pendaftaran:'Biaya daftar',kuliah_pertama:'Tagihan kuliah pertama',ipi:'IPI sekali bayar',berkala:'Biaya berkala'} as Record<string,string>)[t.jenis]??t.jenis}: {uang(t.nominal)}</b> · {registrasiKipLunas(t)?'Lunas · Ditanggung KIP Kuliah':t.nominal===0?'Tidak ditagihkan':<>{t.status} · jatuh tempo {formatTanggalId(t.jatuh_tempo)}</>}{t.nomor_keuangan?<span> · Nomor VA/tagihan Keuangan: <b>{t.nomor_keuangan}</b></span>:t.pembayar==='calon'&&t.nominal>0&&t.status!=='lunas'?<span> · Nomor pembayaran menunggu Keuangan UTDI</span>:null}</p>)}{halaman==='operator'&&peran==='admin'&&['dikirim','diperiksa'].includes(p.status)&&!p.mundur_pada&&
 !p.paket_biaya_id&&!dataKip[p.id]&&dataAwal[p.id]?.jalur_masuk==='non_rpl'&&prodi.some(x=>x.kode===p.kode_prodi&&x.jenjang==='S1')&&
 <KoreksiPembiayaanKip calon={p} awal={dataAwal[p.id]} prodi={prodi} berkasTersedia={berkasAwal[p.id]?.map(item=>item.jenis)??[]}
  terkunciTagihan={tagihan.some(t=>t.pendaftaran_id===p.id&&(t.jenis!=='pendaftaran'||t.status!=='belum_bayar'||!!t.nomor_keuangan||!!t.dikirim_keuangan_pada))}
  selesai={bacaDaftar}/>}
{halaman==='operator'&&peran==='admin'&&p.status==='diterima'&&!p.mundur_pada&&dataRegistrasi[p.id]&&<div className="v2-toolbar"><Link href={`/admin/berkas-tahap-3?pendaftaran_id=${p.id}`}>Periksa berkas Tahap 3</Link></div>}
{halaman==='operator'&&peran==='admin'&&p.status!=='ditolak'&&!p.mundur_pada&&!penerimaKip(p)&&<AdminTarifIndividual nomor={p.nomor} normalAwal={p.rincian_biaya.tagihan_pertama} onEditingChange={value=>setBiayaKhususEdit(v=>v[p.id]===value?v:{...v,[p.id]:value})} id={p.id} plan={p.rincian_biaya.individual} diterima={p.status==='diterima'} selesai={bacaDaftar}/>}
{halaman==='operator'&&peran==='admin'&&p.status==='diterima'&&<RiwayatRekonsiliasi key={`${p.id}-${p.nama}-${p.kode_prodi}-${p.paket_biaya_id}`} id={p.id}/>}{halaman==='operator'&&p.status!=='ditolak'&&(p.status!=='diterima'||peran==='admin')&&<KoreksiPilihanPmb kipDitetapkan={penerimaKip(p)} admin={peran==='admin'} calon={p} prodi={prodi} berkasTersedia={berkasAwal[p.id]?.map(item=>item.jenis)??[]} selesai={bacaDaftar}/>}{halaman==='operator'&&!p.rincian_biaya.individual&&(!['diterima','ditolak'].includes(p.status)||p.status==='diterima'&&p.hasil_pembiayaan==='menunggu'&&p.paket_biaya_id)&&((p.rincian_biaya as Harga & {jalur?:string}).jalur==='rpl'?<p className="v2-note">Hasil penyetaraan dan SKS Anvullen diproses melalui Kelola RPL.</p>:p.paket_biaya_id?<ProsesPaket admin={peran==='admin'} pendaftaran={{...p,rincian_biaya:p.rincian_biaya as unknown as HargaPaket}} selesai={bacaDaftar}/>:p.cara_bayar_s2?<VerifikasiBiayaS2 pendaftaran={p} selesai={bacaDaftar}/>:<VerifikasiPotonganSpa calon={p} selesai={bacaDaftar} admin={peran==='admin'}/>)}{halaman==='operator'&&!['diterima','ditolak'].includes(p.status)&&<>{!biayaDaftarTerverifikasi(p,tagihan)&&<div className="v2-note" role="status"><p><b>Keputusan belum dapat dibuat.</b> Biaya pendaftaran {uang(Number(p.rincian_biaya?.biaya_daftar??0))} belum dinyatakan lunas. Jika verifikasi otomatis belum tersedia, catat pembayaran hanya berdasarkan konfirmasi Keuangan UTDI.</p><div className="v2-toolbar"><a className="v2-primary" href={`${peran==='admin'?'/admin/tagihan':'/operator/tagihan'}?pendaftaran_id=${encodeURIComponent(p.id)}`}>Verifikasi pembayaran manual</a><button type="button" disabled={sibuk} onClick={()=>void aksi(bacaDaftar)}>Muat ulang status pembayaran</button></div></div>}
 {menungguHasilKip(p)&&<p className="v2-note">{
   p.rincian_biaya.verifikasi_tarif_kip==='menunggu'
    ?'Selesaikan verifikasi tarif KIP sebelum menetapkan DITERIMA.'
    :'Untuk penerima KIP, selesaikan penetapan lalu pilih Terima di PMB melalui Kelola KIP.'
 }</p>}
 {penerimaKip(p)&&<p className="v2-note">KIP sudah ditetapkan. {peran==='admin'?
  <>Periksa pilihan prodi, lalu pilih <b>Terima di PMB</b> di <Link href={'/admin/kip?cari='+encodeURIComponent(p.nomor)}>Kelola KIP</Link>.</>:
  'Admin mengonfirmasi penerimaan PMB melalui Kelola KIP.'}</p>}
 {perluPersetujuanSubsidiKip(p)&&<p className="v2-note">{persetujuanSubsidiKip(p)==='ditolak'
  ?<>Calon tidak bersedia menerima Subsidi 500. Admin perlu menetapkan Mandiri normal di <Link href={'/admin/kip?cari='+encodeURIComponent(p.nomor)}>Kelola KIP</Link> sebelum penerimaan PMB.</>
  :'Tawaran Subsidi 500 sudah disampaikan. Tunggu calon menyatakan bersedia sebelum menetapkan DITERIMA di PMB.'}</p>}
 {(p.rincian_biaya as Harga & {jalur?:string}).jalur==='rpl'&&p.status==='diperiksa'&&<p className="v2-success">Syarat awal RPL sudah disahkan. <Link href="/admin/rpl-kerja">Lanjutkan ke Kelola RPL →</Link></p>}<label>Catatan pemeriksaan<textarea value={catatan[p.id]??''} onChange={e=>setCatatan({...catatan,[p.id]:e.target.value})}/></label><div className="v2-toolbar pendaftaran-keputusan">{['diperiksa','diterima','ditolak'].filter(s=>!((p.rincian_biaya as Harga & {jalur?:string}).jalur==='rpl'&&p.status==='diperiksa')&&(s!=='diterima'||!penerimaKip(p))&&!(s==='diterima'&&(p.rincian_biaya as Harga & {jalur?:string}).jalur==='rpl')).map(s=><button className={s==='diterima'?'v2-primary pendaftaran-terima':s==='ditolak'?'v2-danger':undefined} disabled={sibuk||!!biayaKhususEdit[p.id]||!biayaDaftarTerverifikasi(p,tagihan)||(s==='diterima'&&(menungguHasilKip(p)||perluPersetujuanSubsidiKip(p)))} key={s} onClick={()=>{setStatusGalat(null);setStatusDitinjau({id:p.id,status:s})}} title={!biayaDaftarTerverifikasi(p,tagihan)?'Biaya pendaftaran harus diverifikasi Keuangan dahulu':perluPersetujuanSubsidiKip(p)?'Tunggu jawaban calon atas Subsidi 500':undefined}>{s==='diterima'?(p.rincian_biaya.verifikasi_tarif_kip==='subsidi'?'Tetapkan DITERIMA dengan Subsidi 500':'Tetapkan DITERIMA'):s==='diperiksa'?((p.rincian_biaya as Harga & {jalur?:string}).jalur==='rpl'?'Sahkan syarat awal RPL':'Tandai diperiksa'):'Tolak'}</button>)}</div>{statusGalat?.id===p.id&&<p className="v2-error pendaftaran-keputusan-error" role="alert">{statusGalat.pesan}</p>}</>}{integrasiDriveAktif&&halaman==='operator'&&p.status==='diterima'&&biayaDaftarTerverifikasi(p,tagihan)&&<StatusSuratPenerimaan surat={suratPenerimaan[p.id]} sibuk={sibuk}
  periksa={()=>void aksi(async()=>{await bacaDaftar()})}
  kirim={konfirmasi=>void aksi(async()=>{await prosesSurat(p.id,false,konfirmasi);toast('sukses','Email penerimaan dikirim.');setPesan('Surat tersedia dan email dikirim.')})}/>}</details>)}</section>}
 {halaman==='admin'&&peran!=='admin'&&!muat&&<p>Masuk sebagai admin melalui <a href="/masuk">halaman akun</a>.</p>}{halaman==='operator'&&!['admin','operator'].includes(peran)&&!muat&&<p>Halaman ini untuk operator dan admin. <a href="/masuk">Masuk</a></p>}
 <ConfirmDialog open={!!statusDitinjau} title={statusDitinjau?.status==='diterima'?'Tetapkan status DITERIMA?':`Ubah status menjadi ${statusDitinjau?.status??''}?`} description={`Keputusan untuk ${daftar.find(p=>p.id===statusDitinjau?.id)?.nama??'calon'} akan tersimpan dan dapat memengaruhi tagihan serta pemberitahuan.`} confirmLabel={statusDitinjau?.status==='diterima'?'Ya, tetapkan DITERIMA':'Ya, ubah status'} busy={sibuk} danger={statusDitinjau?.status==='ditolak'} onCancel={()=>setStatusDitinjau(null)} onConfirm={()=>void putuskanStatus()}/>
 {halaman==='publik'&&<LandingContact startsOn={konfig?.mulai} endsOn={konfig?.selesai} loading={muat}/>} </div>{halaman==='publik'&&chrome&&<footer className="v2-footer"><span>PMB UTDI · Universitas Teknologi Digital Indonesia</span><span>Versi {process.env.NEXT_PUBLIC_PMB_VERSION} · build {process.env.NEXT_PUBLIC_PMB_BUILD || 'drive-ta-38'}</span></footer>}</main>
}

