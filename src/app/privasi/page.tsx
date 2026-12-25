import type {Metadata} from 'next';
import Link from 'next/link';

export const metadata:Metadata={title:'Penggunaan data pendaftaran',robots:{index:false,follow:false}};

export default function PrivasiPage(){return <main className="v2"><div className="v2-main"><Link href="/buat-akun">← Kembali ke pembuatan akun</Link><section className="v2-panel"><h1>Penggunaan data PMB</h1><p>Nama, jenis kelamin, email, dan nomor WhatsApp yang kamu isi saat membuat akun digunakan untuk membuat akun PMB dan membantu tim admisi menindaklanjuti minatmu, termasuk sebelum formulir pendaftaran dikirim. Email dipakai untuk verifikasi akun. Nomor WhatsApp belum dipakai untuk mengirim OTP sampai integrasi layanan kampus tersedia.</p><p>UTDI juga menggunakan data formulir untuk mengelola pendaftaran, memeriksa persyaratan, dan menyampaikan hasil melalui akun serta email. Berkas pendaftaran disimpan sebagai dokumen privat; calon dapat melihat berkasnya sendiri dan petugas PMB yang berwenang dapat memeriksanya.</p><p>Jika ada data yang perlu diperbaiki atau pertanyaan tentang penggunaannya, hubungi <a href="mailto:admisi@utdi.ac.id">admisi@utdi.ac.id</a>.</p></section></div></main>}
