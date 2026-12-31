import type {BerkasTahap3} from './berkas-calon';

export type SyaratKip=Pick<BerkasTahap3,'jenis'|'nama'|'keterangan'|'wajib'|'kategori_kip'|'prioritas_kip'|'status'> & {catatan:string|null;revisi?:string|null};
export type PanduanKip={id:string;tautan:string|null;dicalonkan:boolean;syarat:SyaratKip[]};

export function tautanGrupKip(url?:string|null){
 return url&&/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9_-]{8,128}(?:\?[A-Za-z0-9_=&%-]{1,180})?$/.test(url)?url:null;
}

const contoh:Record<string,string>={
 kip_pasca_desil:'Unggah bukti desil DTSEN/DTKS yang menampilkan nama dan tingkat desil. Desil 1–4 menjadi prioritas; desil lain tetap diperiksa Admisi.',
 kip_pasca_penghasilan_sktm:'Gabungkan surat keterangan penghasilan dan Surat Keterangan Tidak Mampu (SKTM) dalam satu PDF.',
 kip_pasca_kartu_peserta:'Unduh kartu peserta dari portal KIP Kuliah. Pastikan nama dan nomor pendaftaran terbaca.',
 kip_pasca_formulir_peserta:'Unduh formulir peserta dari portal KIP Kuliah dan sertakan semua halamannya.',
 kip_pasca_ktp:'Pindai KTP Anda secara utuh. Pastikan foto, nama, dan NIK terlihat jelas.',
 kip_pasca_kk:'Pindai Kartu Keluarga secara utuh agar seluruh anggota keluarga dan nomor KK terbaca.',
 kip_pasca_rapor:'Unggah rapor lengkap dari sampul/cover hingga seluruh halaman dan semester yang tersedia dalam satu PDF. Berkas ini berbeda dari rapor semester 4 atau 5 saat pendaftaran PMB.',
 kip_pasca_ijazah_skl:'Siapkan ijazah atau Surat Keterangan Lulus (SKL) yang menampilkan nama dan sekolah asal.',
 kip_pasca_prestasi:'Jika ada, gabungkan sertifikat prestasi Anda dalam satu PDF.',
 kip_pasca_rekening_listrik:'Tampilkan nama pelanggan dan nomor pelanggan pada bukti rekening listrik.',
 kip_pasca_pbb:'Pindai tagihan Pajak Bumi dan Bangunan (PBB) terbaru. Pastikan tahun dan alamat objek pajak terbaca.',
};
export function petunjukKip(b:Pick<SyaratKip,'jenis'|'keterangan'>){
 return b.keterangan?.trim()||contoh[b.jenis]||'Pastikan seluruh halaman lengkap, jelas, dan tidak terpotong.';
}
export function labelSyaratKip(b:Pick<SyaratKip,'prioritas_kip'|'wajib'|'kategori_kip'>){
 return [b.kategori_kip,b.prioritas_kip!=null?'Prioritas '+b.prioritas_kip:b.wajib?'Wajib':'Opsional'].filter(Boolean).join(' · ');
}
export const aturanBuktiKip='Cukup unggah salah satu: bukti desil DTSEN/DTKS atau surat penghasilan ≤ UMP beserta SKTM. Desil 1–4 menjadi prioritas seleksi; Admisi memeriksa bukti dan pengecualian.';
export const aturanPdfKip='Siapkan satu PDF per syarat, maksimal 6 MB per file.';
export const grupBelumAda='Tautan grup WhatsApp KIP akan tersedia di Beranda setelah dibagikan oleh Admisi.';

