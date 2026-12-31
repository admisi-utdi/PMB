import type {BerkasTahap3} from './berkas-calon';

export const tahapKip=['Daftar','Seleksi','Dicalonkan','Berkas','Ditetapkan','Diterima','Aktivasi NIM'];

export type SeleksiKipCalon={
 jadwal_tpa?:string|null;tpa_ulang?:boolean;wawancara_ulang?:boolean;
 id:string;portal_cocok:boolean;nilai_tpa:number|null;jadwal_wawancara:string|null;hasil_wawancara:string|null;
 prodi_dicalonkan:string|null;dicalonkan:boolean;ditetapkan?:boolean;mundur:boolean;bisa_unggah:boolean;
};
type Pendaftaran={
 id:string;status:string;mundur_pada?:string|null;hasil_pembiayaan:string|null;
 rincian_biaya?:{kelompok?:string;verifikasi_tarif_kip?:string}|null;
};
type Berkas=Pick<BerkasTahap3,'berkas_id'|'wajib'|'prioritas_kip'|'status'>;

export function labelTarifPenggantiKip(tarif?:string|null,biayaBerkala?:number|null){
 if(tarif!=='subsidi')return tarif==='normal'?'Mandiri normal':null;
 return biayaBerkala!=null&&Number.isSafeInteger(biayaBerkala)&&biayaBerkala>0
  ?'Rp'+biayaBerkala.toLocaleString('id-ID')+' per bulan':'Subsidi';
}

export function menggunakanProgresKip(p:Pick<Pendaftaran,'hasil_pembiayaan'|'rincian_biaya'>){
 // Paket subsidi setelah tidak lolos masih memiliki kelompok "kip".
 return p.rincian_biaya?.kelompok==='kip' && p.hasil_pembiayaan!=='tidak_lolos'&&!labelTarifPenggantiKip(p.rincian_biaya.verifikasi_tarif_kip);
}

function pesanSeleksi(s:SeleksiKipCalon|null){
 if(!s)return 'Menunggu informasi seleksi KIP.';
 if(s.jadwal_tpa&&s.nilai_tpa==null)return s.jadwal_wawancara&&s.hasil_wawancara==='belum'
  ?'Lihat jadwal TPA dan wawancara di Pendaftaran.':'Lihat jadwal TPA di Pendaftaran.';
 if(s.hasil_wawancara==='pending')return 'Menunggu jadwal wawancara ulang dari Admisi.';
 if(s.hasil_wawancara==='tidak_lulus')return 'Menunggu keputusan Admisi.';
 if(s.hasil_wawancara!=='lulus'&&s.jadwal_wawancara)return 'Lihat jadwal wawancara di Pendaftaran.';
 if(s.nilai_tpa==null)return 'Menunggu nilai TPA.';
 if(s.hasil_wawancara!=='lulus')return 'Menunggu jadwal wawancara.';
 if(!s.portal_cocok)return 'Menunggu pencocokan data Kementerian.';
 return 'Menunggu keputusan pencalonan.';
}

function pesanBerkas(berkas:Berkas[]){
 if(berkas.some(b=>b.status==='perbaiki'))return 'Perbaiki berkas sesuai catatan Admisi.';
 // Seperti berkas_kip_siap, satu bukti sosial cukup. Berkas opsional yang diunggah juga diperiksa.
 const bukti=berkas.filter(b=>b.prioritas_kip!=null);
 if(berkas.some(b=>b.prioritas_kip==null&&b.wajib&&!b.berkas_id) || (bukti.length&&!bukti.some(b=>b.berkas_id)))
  return 'Lengkapi berkas pencalonan di Pendaftaran.';
 if(berkas.some(b=>b.berkas_id&&b.status!=='sesuai'))return 'Menunggu pemeriksaan berkas oleh Admisi.';
 return 'Berkas sesuai. Menunggu penetapan KIP.';
}

export function progresKip(p:Pendaftaran,daftarLunas:boolean,nim:{aktif:boolean;terbit:boolean;ada_pdf?:boolean}|undefined,
 seleksi:SeleksiKipCalon|null,berkas:Berkas[]){
 const s=seleksi?.id===p.id?seleksi:null;
 const tahap=(step:number,pesan:string,complete=false,status=complete?'Selesai':`Tahap ${step} dari ${tahapKip.length}`)=>
  ({step,pesan,complete,status});
 if(p.mundur_pada||s?.mundur)return tahap(2,'Proses seleksi KIP telah ditutup.',false,'Mengundurkan diri');
 if(p.status==='ditolak')return tahap(2,'Proses pendaftaran telah ditutup.',false,'Tidak diterima');
 if(p.rincian_biaya?.verifikasi_tarif_kip==='menunggu')return tahap(2,'KIP tidak lolos. Menunggu verifikasi tarif oleh Admisi.',false,'Verifikasi tarif');
 if(nim?.aktif)return tahap(7,'NIM sudah aktif.',true);
 if(nim?.terbit)return tahap(7,nim.ada_pdf?'Segera aktifkan NIM di Registrasi & NIM.':'Bukti NIM sedang disiapkan.');
 if(p.status==='diterima')return tahap(6,'Menunggu penerbitan NIM.');
 if(s?.ditetapkan||p.hasil_pembiayaan==='lolos')return tahap(5,'Menunggu keputusan penerimaan PMB.');
 if(s?.dicalonkan){
  if(!s.bisa_unggah||!berkas.length)return tahap(3,'Menunggu informasi berkas dari Admisi.');
  if(!berkas.some(b=>b.berkas_id))return berkas.some(b=>b.wajib||b.prioritas_kip!=null)
   ?tahap(3,'Segera lengkapi berkas pencalonan.'):tahap(4,'Menunggu penetapan KIP.');
  return tahap(4,pesanBerkas(berkas));
 }
 if(!daftarLunas)return tahap(1,'Periksa biaya pendaftaran di Pembayaran.');
 return tahap(2,pesanSeleksi(s));
}

