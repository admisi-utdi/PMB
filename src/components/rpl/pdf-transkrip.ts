import {PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage} from 'pdf-lib';
import {logoUtdi1bPngBase64} from '@/lib/logo-utdi-1b';
import type {Hasil} from './model';
import {isiTranskrip, kolomTranskrip, type IdentitasTranskrip} from './transkrip';

const ukuranHalaman: [number, number] = [595.28, 841.89];
const margin = 36;
const lebar = ukuranHalaman[0] - 2 * margin;
const batasIsi = 90;
const lebarKolom = [62, 128, 30, 73, 108, 44, 34, lebar - 479];
const ukuranTabel = 8.5;
const tinggiBaris = 11;
const bantalan = 4;
const tinta = rgb(.09, .16, .25);
const redup = rgb(.30, .38, .47);
const garis = rgb(.80, .84, .89);
const lembut = rgb(.95, .97, .99);
const putih = rgb(1, 1, 1);
const tanggalId = new Intl.DateTimeFormat('id-ID', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Jakarta'});

function lipat(teks: string, font: PDFFont, ukuran: number, lebarMaks: number) {
  const baris: string[] = [];
  const muat = (nilai: string) => font.widthOfTextAtSize(nilai, ukuran) <= lebarMaks;
  for (const paragraf of teks.normalize('NFC').replace(/[\u2010-\u2015\u2212]/g, '-').split(/\r?\n/)) {
    let sekarang = '';
    for (const kata of paragraf.trim().split(/\s+/).filter(Boolean)) {
      const gabung = sekarang ? `${sekarang} ${kata}` : kata;
      if (muat(gabung)) {sekarang = gabung; continue;}
      if (sekarang) baris.push(sekarang);
      sekarang = '';
      for (const karakter of kata) {
        if (sekarang && !muat(sekarang + karakter)) {baris.push(sekarang); sekarang = '';}
        sekarang += karakter;
      }
    }
    baris.push(sekarang);
  }
  return baris;
}

export async function buatPdfTranskripRpl(identitas: IdentitasTranskrip, hasil: Hasil, tanggal: Date) {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Transkrip Sementara SiReKa - Simulasi');
  pdf.setSubject(`Hasil penyetaraan RPL versi ${hasil.versi}`);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = await pdf.embedPng(logoUtdi1bPngBase64);
  const isi = isiTranskrip(hasil);
  const cetak = tanggalId.format(tanggal);
  let halaman: PDFPage;
  let posisi = 0;

  function tulis(teks: string, x: number, y: number, ukuran = 9, font = regular, warna = tinta) {
    if (teks) halaman.drawText(teks, {x, y, size: ukuran, font, color: warna});
  }

  function halamanBaru(pertama = false) {
    halaman = pdf.addPage(ukuranHalaman);
    const atas = ukuranHalaman[1] - margin;
    halaman.drawRectangle({x: margin, y: atas - 40, width: 40, height: 40, color: tinta});
    halaman.drawImage(logo, {x: margin + 4, y: atas - 36, width: 32, height: 32});
    tulis('TRANSKRIP NILAI', margin + 53, atas - 15, 18, bold);
    tulis('HASIL ANVULLEN SEMENTARA', margin + 53, atas - 32, 10, bold, redup);
    const label = 'SIMULASI';
    tulis(label, margin + lebar - bold.widthOfTextAtSize(label, 9), atas - 13, 9, bold, redup);
    halaman.drawLine({start: {x: margin, y: atas - 49}, end: {x: margin + lebar, y: atas - 49}, color: garis, thickness: .6});
    posisi = atas - 67;
    if (pertama) {
      const biodata = [
        ['Nama Calon', identitas.nama], ['NIK', identitas.nik], ['No Pendaftaran PMB', identitas.nomor],
        ['Program Studi', identitas.prodi], ['Periode', identitas.periode],
      ];
      for (const [nama, nilai] of biodata) {
        const baris = lipat(nilai.trim() || '-', bold, 9.5, lebar - 118);
        tulis(nama, margin, posisi, 9, regular, redup);
        tulis(':', margin + 103, posisi, 9, regular, redup);
        baris.forEach((teks, i) => tulis(teks, margin + 115, posisi - i * 13, 9.5, bold));
        posisi -= baris.length * 13 + 3;
      }
    } else {
      tulis(`No PMB ${identitas.nomor}  |  Versi ${hasil.versi}`, margin, posisi, 9, regular, redup);
      posisi -= 18;
    }
    posisi -= 7;
  }

  function bungkusKolom(data: readonly string[], font: PDFFont) {
    return data.map((nilai, i) => lipat(nilai || '-', font, ukuranTabel, lebarKolom[i] - bantalan * 2));
  }

  function gambarBaris(sel: string[][], indeks: number, kepala = false) {
    const tinggi = Math.max(...sel.map(baris => baris.length)) * tinggiBaris + bantalan * 2;
    const bawah = posisi - tinggi;
    const latar = kepala ? tinta : indeks % 2 === 0 ? putih : lembut;
    halaman.drawRectangle({x: margin, y: bawah, width: lebar, height: tinggi, color: latar, borderColor: garis, borderWidth: .35});
    let x = margin;
    const font = kepala ? bold : regular;
    sel.forEach((baris, i) => {
      if (i > 0) halaman.drawLine({start: {x, y: bawah}, end: {x, y: posisi}, color: garis, thickness: .35});
      baris.forEach((teks, j) => {
        const rataTengah = i === 2 || i >= 5;
        const jarak = rataTengah ? (lebarKolom[i] - font.widthOfTextAtSize(teks, ukuranTabel)) / 2 : bantalan;
        tulis(teks, x + jarak, posisi - bantalan - ukuranTabel - j * tinggiBaris, ukuranTabel, font, kepala ? putih : tinta);
      });
      x += lebarKolom[i];
    });
    posisi = bawah;
  }

  function kepalaTabel() {
    tulis('DAFTAR MATA KULIAH', margin, posisi, 10, bold);
    posisi -= 10;
    gambarBaris(bungkusKolom(kolomTranskrip, bold), 0, true);
  }

  halamanBaru(true);
  kepalaTabel();
  for (const [indeks, nilai] of isi.baris.entries()) {
    let sel = bungkusKolom(nilai, regular);
    const tinggi = () => Math.max(...sel.map(baris => baris.length)) * tinggiBaris + bantalan * 2;
    if (posisi - tinggi() < batasIsi) {
      halamanBaru();
      kepalaTabel();
    }
    while (posisi - tinggi() < batasIsi) {
      const muat = Math.floor((posisi - batasIsi - bantalan * 2) / tinggiBaris);
      gambarBaris(sel.map(baris => baris.slice(0, muat)), indeks);
      sel = sel.map(baris => baris.slice(muat));
      halamanBaru();
      kepalaTabel();
    }
    gambarBaris(sel, indeks);
  }

  const ringkasan = [
    ['Total SKS Program Studi', String(hasil.sksDasar)], ['SKS diakui', String(hasil.sksDiakui)],
    ['SKS harus ditempuh', String(hasil.sisaSks)], ['IPK hasil penyetaraan', isi.ipk],
  ];
  if (posisi - 89 < batasIsi) halamanBaru();
  posisi -= 14;
  for (const [nama, nilai] of ringkasan) {
    tulis(nama, margin, posisi, 9, regular, redup);
    tulis(nilai, margin + 137, posisi, 10, bold);
    posisi -= 14;
  }

  const komentar = lipat(hasil.komentar.trim() || '-', regular, 9.5, lebar);
  function judulKomentar() {
    tulis('Komentar Penilai', margin, posisi, 10, bold);
    posisi -= 15;
  }
  if (posisi - 30 < batasIsi) halamanBaru();
  judulKomentar();
  for (const baris of komentar) {
    if (posisi < batasIsi) {halamanBaru(); judulKomentar();}
    tulis(baris, margin, posisi, 9.5);
    posisi -= 13;
  }

  const pages = pdf.getPages();
  for (const [indeks, page] of pages.entries()) {
    halaman = page;
    page.drawLine({start: {x: margin, y: 70}, end: {x: margin + lebar, y: 70}, color: garis, thickness: .6});
    tulis('UNIVERSITAS TEKNOLOGI DIGITAL INDONESIA', margin, 56, 8, bold);
    tulis('Jl. Raya Janti No. 143, Banguntapan, Bantul, Yogyakarta', margin, 43, 8, regular, redup);
    tulis(`Dicetak ${cetak}  |  Versi ${hasil.versi}  |  Halaman ${indeks + 1} dari ${pages.length}`, margin, 30, 8, regular, redup);
  }
  return pdf.save();
}
