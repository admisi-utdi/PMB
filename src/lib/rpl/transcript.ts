import {PDFDocument, StandardFonts, rgb} from 'pdf-lib';

export type RplTranscriptCourse = {
  kode: string;
  nama: string;
  sks: number;
  jenis: 'transfer' | 'perolehan' | null;
  bukti: string | null;
  sksLama?: number | null;
  nilai: string | null;
  bobot: number | null;
  catatan?: string | null;
};

export type RplTranscriptData = {
  nomorPendaftaran: string;
  namaCalon: string;
  prodi: string;
  periode: string;
  versi: number;
  sksDasar: number;
  mataKuliah: RplTranscriptCourse[];
  diterbitkanPada: Date;
};

export function ringkasTranskripRpl(data: RplTranscriptData) {
  if (!Number.isInteger(data.versi) || data.versi < 1 || !Number.isInteger(data.sksDasar) || data.sksDasar < 1) {
    throw new Error('Versi atau SKS dasar tidak valid.');
  }
  const kode = new Set<string>();
  let sksDiakui = 0;
  let bobotTertimbang = 0;
  for (const mk of data.mataKuliah) {
    if (!mk.kode.trim() || kode.has(mk.kode) || !Number.isInteger(mk.sks) || mk.sks < 0) {
      throw new Error('Katalog mata kuliah tidak valid atau berulang.');
    }
    kode.add(mk.kode);
    if (mk.jenis) {
      if (!mk.bukti?.trim() || !mk.nilai?.trim() || mk.bobot === null || mk.bobot < 0 || mk.bobot > 4) {
        throw new Error(`Penilaian ${mk.kode} belum lengkap.`);
      }
      sksDiakui += mk.sks;
      bobotTertimbang += mk.sks * mk.bobot;
    } else if (mk.nilai !== null || mk.bobot !== null) {
      throw new Error(`Mata kuliah ${mk.kode} tidak diakui tetapi memiliki nilai.`);
    }
  }
  if (data.mataKuliah.length === 0 || sksDiakui > data.sksDasar) throw new Error('Jumlah SKS transkrip tidak valid.');
  return {sksDiakui, sisaSks: data.sksDasar - sksDiakui,
    ipk: sksDiakui ? Math.round(bobotTertimbang / sksDiakui * 100) / 100 : 0};
}

export async function buatTranskripRplPdf(data: RplTranscriptData): Promise<Uint8Array> {
  const ringkasan = ringkasTranskripRpl(data);
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Hasil konversi RPL versi ${data.versi}`);
  pdf.setSubject('Hasil asesmen Rekognisi Pembelajaran Lampau UTDI');
  const biasa = await pdf.embedFont(StandardFonts.Helvetica);
  const tebal = await pdf.embedFont(StandardFonts.HelveticaBold);
  const tinta = rgb(0.1, 0.18, 0.3);
  const halaman = {lebar: 595.28, tinggi: 841.89};
  let page = pdf.addPage([halaman.lebar, halaman.tinggi]);
  let y = halaman.tinggi - 48;
  const tulis = (isi: string, x: number, posisi: number, ukuran = 9, bold = false) =>
    page.drawText(isi.replace(/[^\x20-\x7E]/g, ' '), {x, y: posisi, size: ukuran, font: bold ? tebal : biasa, color: tinta});
  const awalHalaman = () => {
    tulis('UTDI | HASIL KONVERSI RPL', 40, y, 15, true); y -= 23;
    tulis(`No. PMB ${data.nomorPendaftaran}  |  Versi ${data.versi}`, 40, y); y -= 22;
  };
  awalHalaman();
  for (const [label, value] of [
    ['Nama', data.namaCalon], ['Program studi', data.prodi], ['Periode', data.periode],
    ['Tanggal terbit', new Intl.DateTimeFormat('id-ID', {dateStyle: 'long', timeZone: 'Asia/Jakarta'}).format(data.diterbitkanPada)],
  ]) { tulis(`${label}: ${value}`.slice(0, 105), 40, y); y -= 15; }
  y -= 13;
  tulis('Kode', 40, y, 8, true); tulis('Mata kuliah', 95, y, 8, true);
  tulis('SKS', 350, y, 8, true); tulis('Dasar', 390, y, 8, true); tulis('Nilai', 480, y, 8, true);
  y -= 14;
  for (const mk of data.mataKuliah) {
    if (y < 100) { page = pdf.addPage([halaman.lebar, halaman.tinggi]); y = halaman.tinggi - 48; awalHalaman(); }
    tulis(mk.kode.slice(0, 10), 40, y, 8);
    tulis(mk.nama.slice(0, 45), 95, y, 8);
    tulis(String(mk.sks), 350, y, 8);
    tulis(mk.jenis ?? '-', 390, y, 8);
    tulis(mk.nilai ?? '-', 480, y, 8);
    y -= 15;
    if (mk.jenis) {
      tulis(`Asal/bukti: ${mk.bukti ?? '-'}${mk.sksLama == null ? '' : ` | SKS asal: ${mk.sksLama}`}`.slice(0, 95), 95, y, 7);
      y -= 12;
    }
    if (mk.catatan?.trim()) {
      tulis(`Catatan: ${mk.catatan}`.slice(0, 100), 95, y, 7);
      y -= 12;
    }
  }
  if (y < 95) { page = pdf.addPage([halaman.lebar, halaman.tinggi]); y = halaman.tinggi - 48; awalHalaman(); }
  y -= 15;
  tulis(`SKS dasar: ${data.sksDasar}   Diakui: ${ringkasan.sksDiakui}   Sisa: ${ringkasan.sisaSks}   IPK konversi: ${ringkasan.ipk.toFixed(2)}`, 40, y, 9, true);
  y -= 22;
  tulis('Dokumen ini berasal dari keputusan Kaprodi/Tim RPL yang tersimpan dalam sistem PMB UTDI.', 40, y, 8);
  return pdf.save();
}
