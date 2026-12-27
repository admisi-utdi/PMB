import Link from 'next/link';
import {ArrowRight,ExternalLink,Clock3} from 'lucide-react';
import {Stepper} from './ui/Stepper';
import {REGISTRATION_STEPS,REGISTRATION_VIDEO_URL} from '../../../config/registration-steps';

type Props={afterRegistration?:string|null;hasPublishedPeriod:boolean;loading:boolean};

export function LandingRegistration({afterRegistration,hasPublishedPeriod,loading}:Props){
 return <section id="alur-pendaftaran" className="landing-registration" aria-labelledby="registration-title">
  <div className="landing-registration-inner">
   <div className="landing-registration-heading"><h2 id="registration-title">Siapkan langkah <span>pendaftaranmu.</span></h2><p>Kenali enam tahap dari pendaftaran sampai NIM aktif. Sebelum mendaftar, gunakan simulasi untuk memahami biaya yang perlu disiapkan.</p><Link prefetch={false} href="#simulasi">Lihat simulasi biaya <ArrowRight size={18} aria-hidden="true"/></Link></div>
   {!loading&&!hasPublishedPeriod&&<p className="landing-registration-notice">Periode pendaftaran belum diumumkan. Alur ini membantu kamu mempersiapkan diri; pilihan pendaftaran mengikuti periode dan gelombang yang dibuka kampus.</p>}
   <Stepper steps={REGISTRATION_STEPS}/>
   <div className="landing-registration-timing"><div className="landing-registration-timing-title"><Clock3 size={24} aria-hidden="true"/><h3>Bedakan dua waktu pembayaran</h3></div><dl><div><dt>Biaya daftar Reguler</dt><dd><strong>7 hari</strong><span>setelah formulir dikirim, bukan sejak akun dibuat.</span></dd></div><div><dt>Tagihan kuliah pertama Reguler</dt><dd><strong>30 hari</strong><span>sejak dinyatakan diterima, sesuai komponen yang ditetapkan kampus.</span></dd></div></dl><p>Untuk RPL, kerja sama, KIP, dan paket khusus, ikuti ketentuan paket serta jatuh tempo pada tagihan.</p></div>
   <div className="landing-registration-followup"><div><h3>Setelah formulir dikirim</h3><p>Masuk kembali menggunakan akun yang sama. Gunakan menu berikut sesuai tahapmu:</p><ul><li><strong>Beranda</strong> — lihat perkembangan enam tahap dan tindakan berikutnya.</li><li><strong>Pendaftaran</strong> — periksa data, berkas, keputusan, dan surat penerimaan.</li><li><strong>Pembayaran</strong> — lihat biaya, petunjuk pembayaran, dan status tagihan.</li><li><strong>Registrasi &amp; NIM</strong> — lengkapi data dan aktifkan akses NIM setelah diterbitkan.</li></ul>{afterRegistration?.trim()&&<div className="landing-registration-admin-note"><h4>Arahan admisi</h4><p>{afterRegistration}</p></div>}<Link prefetch={false} className="landing-registration-account" href="/masuk">Buka akun PMB <ArrowRight size={18} aria-hidden="true"/></Link></div>
    <aside className="landing-registration-video" aria-labelledby="registration-video-title"><span className="landing-registration-play" aria-hidden="true">▶</span><h3 id="registration-video-title">Panduan video kampus</h3><p>Tersedia tautan video rujukan dari kampus. Tampilan pada video dapat berbeda; ikuti langkah dan ketentuan terbaru di halaman ini.</p><a href={REGISTRATION_VIDEO_URL} target="_blank" rel="noopener noreferrer">Buka video di YouTube <ExternalLink size={18} aria-hidden="true"/><span className="landing-registration-sr"> (tab baru)</span></a><small>Video dibuka saat kamu memilih tautannya. Tidak ada pemutar yang dimuat otomatis.</small></aside>
   </div>
  </div>
 </section>;
}
