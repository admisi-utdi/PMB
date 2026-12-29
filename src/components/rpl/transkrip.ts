import {skalaNilai, type Hasil} from './model';

export const kolomTranskrip = ['Kode MK', 'Nama MK', 'SKS', 'Jenis Pengakuan', 'MK Asal/Dok. Pendukung', 'SKS Lama', 'Nilai', 'Bobot'] as const;

export type IdentitasTranskrip = {
  nama: string;
  nik: string;
  nomor: string;
  prodi: string;
  periode: string;
};

export const formatBobot = new Intl.NumberFormat('id-ID', {maximumFractionDigits: 2}).format;
const formatIpk = new Intl.NumberFormat('id-ID', {minimumFractionDigits: 2, maximumFractionDigits: 2}).format;

export function isiTranskrip(hasil: Hasil) {
  let nilaiTertimbang = 0;
  let sksBernilai = 0;
  const baris = hasil.daftar.map(({mataKuliah, penilaian}) => {
    const diakui = Boolean(penilaian?.jenis);
    const bobot = diakui ? skalaNilai.find(item => item.huruf === penilaian?.nilai)?.bobot : undefined;
    if (bobot !== undefined && mataKuliah.sks > 0) {
      nilaiTertimbang += Math.round(mataKuliah.sks * bobot * 100);
      sksBernilai += mataKuliah.sks;
    }
    return [
      mataKuliah.kode,
      mataKuliah.nama,
      String(mataKuliah.sks),
      penilaian?.jenis === 'transfer' ? 'Transfer SKS' : penilaian?.jenis === 'perolehan' ? 'Perolehan SKS' : '-',
      diakui && penilaian ? [penilaian.mkAsal, ...penilaian.bukti].filter(Boolean).join(' / ') || '-' : '-',
      diakui ? penilaian?.sksLama || '-' : '-',
      diakui ? penilaian?.nilai || '-' : '-',
      bobot !== undefined ? formatBobot(bobot) : '-',
    ];
  });
  const ipk = sksBernilai > 0 ? Math.round(nilaiTertimbang / sksBernilai) / 100 : 0;
  return {baris, ipk: formatIpk(ipk)};
}
