import data from './katalog-rancangan.json';

export type MataKuliah = {
  kode: string;
  nama: string;
  sks: number;
  semester: number;
  sifat: 'wajib' | 'pilihan';
  baris: number;
};

export type ProdiRpl = Omit<typeof data.prodi[number], 'mataKuliah'> & {mataKuliah: MataKuliah[]};
export const prodiRpl = data.prodi as ProdiRpl[];
export const skalaNilai = data.skalaNilai;

export const persyaratanRpl = [
  ['pas_foto', 'Pas foto', 'Foto calon.'],
  ['A1', 'Ijazah SMA atau D3', 'Wajib.'],
  ['A2', 'Transkrip nilai pendidikan tinggi', 'Wajib untuk pengajuan transfer SKS.'],
  ['A3', 'Daftar riwayat pekerjaan', 'Sertakan rincian tugas yang dilakukan bila ada.'],
  ['A4', 'Sertifikat kompetensi', 'Opsional.'],
  ['A5', 'Sertifikat pengoperasian atau lisensi', 'Opsional. Sesuaikan dengan jabatan kerja.'],
  ['A6', 'Foto dan deskripsi pekerjaan', 'Opsional. Gabungkan beberapa foto ke dalam satu PDF.'],
  ['A7', 'Buku harian', 'Opsional.'],
  ['A8', 'Lembar tugas atau lembar kerja', 'Opsional.'],
  ['A9', 'Dokumen analisis atau perancangan', 'Opsional. Bisa parsial atau lengkap.'],
  ['A10', 'Logbook', 'Opsional.'],
  ['A11', 'Catatan pelatihan di tempat kerja', 'Opsional.'],
  ['A12', 'Keanggotaan asosiasi profesi', 'Opsional.'],
  ['A13', 'Referensi atau verifikasi pihak ketiga', 'Opsional. Misalnya surat dari pemberi kerja atau supervisor.'],
  ['A14', 'Penghargaan industri', 'Opsional.'],
  ['A15', 'Penilaian kinerja dari perusahaan', 'Opsional.'],
  ['A16', 'Dokumen lain yang relevan', 'Opsional.'],
] as const;

export type Dasar = 'transfer' | 'perolehan' | 'keduanya';
export type Kategori = 'utdi' | 'non_utdi';
export type StatusBerkas = 'menunggu' | 'sesuai' | 'perbaiki';
export type Berkas = {nama: string; status: StatusBerkas; catatan: string};
export type Tahap = 'draf' | 'verifikasi' | 'revisi' | 'asesmen' | 'hasil' | 'tanggapan' | 'peninjauan' | 'setuju';

export const labelTahap: Record<Tahap, string> = {
  draf: 'Draf pengajuan',
  verifikasi: 'Pemeriksaan Admisi',
  revisi: 'Perbaikan berkas',
  asesmen: 'Asesmen Kaprodi',
  hasil: 'Hasil siap disampaikan',
  tanggapan: 'Menunggu tanggapan calon',
  peninjauan: 'Menunggu penerusan bukti susulan',
  setuju: 'Hasil disetujui calon',
};

export type Penilaian = {
  jenis: '' | 'transfer' | 'perolehan';
  mkAsal: string;
  bukti: string[];
  sksLama: string;
  nilai: string;
  catatan: string;
};

export const penilaianKosong: Penilaian = {jenis: '', mkAsal: '', bukti: [], sksLama: '', nilai: '', catatan: ''};
export type Hasil = {
  versi: number;
  daftar: {mataKuliah: MataKuliah; penilaian?: Penilaian}[];
  komentar: string;
  sksDasar: number;
  sksDiakui: number;
  sisaSks: number;
  tarif: number;
  biaya: number;
  dokumen: string[];
  wawancara?: {jadwal: string; tautan: string; catatan: string};
  tanggapan?: {setuju: boolean; alasan: string; berkas: string[]};
};

export const rupiah = new Intl.NumberFormat('id-ID', {style: 'currency', currency: 'IDR', maximumFractionDigits: 0}).format;

export function tarifSimulasi(jenjang: string, asal: Kategori) {
  if (jenjang === 'S2') return 250_000;
  return asal === 'utdi' ? 25_000 : 50_000;
}

export function hitungPenilaian(prodi: ProdiRpl, penilaian: Record<string, Penilaian>, tarif: number) {
  const sksDiakui = prodi.mataKuliah.reduce((total, mk) => total + (penilaian[mk.kode]?.jenis ? mk.sks : 0), 0);
  const sisaSks = prodi.sksDasar - sksDiakui;
  return {sksDasar: prodi.sksDasar, sksDiakui, sisaSks, tarif, biaya: sisaSks * tarif};
}
