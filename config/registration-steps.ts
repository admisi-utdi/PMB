import type {Step} from '../src/components/landing/ui/Stepper';

// Mengikuti alur PMB yang tersedia. Tidak menjanjikan VA, OTP WhatsApp,
// unggah berkas, atau SLA pemeriksaan sebelum fitur tersebut diterapkan.
export const REGISTRATION_STEPS: Step[] = [
 {title:'Buat akun PMB',description:'Gunakan email aktif dan kata sandi. Jika diminta, konfirmasikan email lalu masuk ke ruang calon mahasiswa.'},
 {title:'Pilih prodi dan skema',description:'Pilih program studi, dasar seleksi, cara belajar, atau paket yang tersedia. Periksa syarat dan rincian biayanya sebelum melanjutkan.'},
 {title:'Lengkapi dan kirim formulir',description:'Isi nama, nomor WhatsApp, serta asal sekolah atau perguruan tinggi. Periksa kembali pilihanmu, lalu kirim pendaftaran.'},
 {title:'Periksa tagihan pendaftaran',description:'Buka menu Tagihan di akunmu. Perhatikan nominal dan jatuh tempo; ikuti petunjuk pembayaran dari Keuangan UTDI.'},
 {title:'Tunggu pemeriksaan admisi',description:'Operator memeriksa pendaftaran. Ikuti arahan admisi untuk persyaratan, seleksi, atau asesmen tambahan sesuai skema yang dipilih.'},
 {title:'Lihat hasil dan langkah berikutnya',description:'Pantau menu Status. Jika diterima, periksa rincian biaya dan tagihan kuliah pertama, lalu lanjutkan proses pembayaran melalui Keuangan UTDI.'},
];

// Tautan rujukan yang disediakan dalam panduan landing page.
export const REGISTRATION_VIDEO_URL='https://youtu.be/e5jgk2mTVho';
