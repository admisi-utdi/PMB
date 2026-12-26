import type {Step} from '../src/components/landing/ui/Stepper';

// Selaraskan panduan publik dengan enam tahap pada beranda calon.
export const REGISTRATION_STEPS: Step[] = [
 {title:'Daftar',description:'Buat akun, pilih program studi, lengkapi data dan berkas, lalu kirim formulir pendaftaran.'},
 {title:'Bayar pendaftaran',description:'Periksa biaya pendaftaran dan petunjuk pembayaran di akun PMB. Ikuti ketentuan pada tagihan yang berlaku untuk pilihanmu.'},
 {title:'Pemeriksaan',description:'Setelah pembayaran pendaftaran dikonfirmasi Keuangan, Admisi memeriksa berkas dan persyaratan pilihanmu.'},
 {title:'Diterima',description:'Lihat keputusan dan surat penerimaan di akun PMB setelah pemeriksaan selesai.'},
 {title:'Bayar registrasi',description:'Periksa tagihan resmi setelah diterima, lalu ikuti petunjuk pembayaran dari Keuangan UTDI.'},
 {title:'NIM aktif',description:'Setelah pembayaran registrasi diverifikasi dan NIM diterbitkan, lengkapi data untuk mengaktifkan akses NIM di aplikasi.'},
];

// Tautan rujukan yang disediakan dalam panduan landing page.
export const REGISTRATION_VIDEO_URL='https://youtu.be/e5jgk2mTVho';
