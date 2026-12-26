import 'server-only';

const aman=(nilai:string)=>nilai.replace(/[&<>"']/g,karakter=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[karakter]!));

export function buatEmailVerifikasi(kode:string,situs:string){
 const url=aman(situs.replace(/\/$/,''));
 return `<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:16px;background:#f3f6fa;font-family:Arial,Helvetica,sans-serif;color:#14253d">
 <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:420px;margin:0 auto;border:1px solid #d9e3eb;border-radius:10px;background:#fff;border-collapse:separate;overflow:hidden">
  <tr><td style="padding:20px;background:#142b49;color:#fff"><table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="width:48px;vertical-align:middle"><img src="${url}/api/logo-utdi-1b" alt="Logo UTDI" width="40" height="40" style="display:block"></td><td style="padding-left:8px;vertical-align:middle;font-size:14px;line-height:1.2;font-weight:700">Universitas Teknologi<br>Digital Indonesia<br><span style="font-size:9px;font-weight:400;letter-spacing:.08em">PENERIMAAN MAHASISWA BARU</span></td></tr></table></td></tr>
  <tr><td style="padding:20px"><p style="margin:0 0 8px;color:#315ca8;font-size:10px;font-weight:700;letter-spacing:.12em">VERIFIKASI EMAIL</p><h1 style="margin:0 0 10px;font-size:20px;line-height:1.25;color:#142b49">Konfirmasi akun PMB-mu</h1><p style="margin:0 0 16px;font-size:13px;line-height:1.5">Masukkan kode berikut pada halaman verifikasi akun PMB UTDI.</p><p style="margin:0 0 16px;padding:16px;background:#f4f7fc;border:1px solid #cbd9eb;border-radius:8px;text-align:center;font:bold 25px/1.2 monospace;letter-spacing:.16em;color:#142b49">${aman(kode)}</p><p style="margin:0 0 16px;font-size:11px;line-height:1.5">Kode ini berlaku 10 menit. Jangan berikan kepada siapa pun.</p><p style="margin:0 0 14px"><a href="${url}/verifikasi-akun" style="display:inline-block;padding:11px 15px;background:#1d4aa7;color:#fff;text-decoration:none;border-radius:6px;font-size:12px;font-weight:700">Buka halaman verifikasi</a></p><p style="margin:0;font-size:11px;line-height:1.5">Jika kamu tidak membuat akun PMB UTDI, abaikan email ini.</p></td></tr>
  <tr><td style="padding:15px 20px;border-top:1px solid #d9e3eb;background:#f7f9fc;font-size:11px;line-height:1.45;color:#52657b"><strong>Universitas Teknologi Digital Indonesia</strong><br>Jl. Raya Janti No. 143, Banguntapan, Bantul<br>Daerah Istimewa Yogyakarta 55198<br><a href="mailto:admisi@utdi.ac.id" style="color:#315ca8">admisi@utdi.ac.id</a></td></tr>
 </table></body></html>`;
}

