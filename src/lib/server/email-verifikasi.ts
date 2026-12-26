import 'server-only';
import {bingkaiEmailPmb} from './email-layout';

const aman=(nilai:string)=>nilai.replace(/[&<>"']/g,karakter=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[karakter]!));

export function buatEmailVerifikasi(kode:string,situs:string){
 const url=aman(situs.replace(/\/$/,''));
 return bingkaiEmailPmb(`<p style="margin:0 0 8px;color:#315ca8;font-size:10px;font-weight:700;letter-spacing:.12em">VERIFIKASI EMAIL</p><h1 style="margin:0 0 10px;font-size:20px;line-height:1.25;color:#142b49">Konfirmasi akun PMB-mu</h1><p style="margin:0 0 16px;font-size:13px;line-height:1.5">Masukkan kode berikut pada halaman verifikasi akun PMB UTDI.</p><p style="margin:0 0 16px;padding:16px;background:#f4f7fc;border:1px solid #cbd9eb;border-radius:8px;text-align:center;font:bold 25px/1.2 monospace;letter-spacing:.16em;color:#142b49">${aman(kode)}</p><p style="margin:0 0 16px;font-size:11px;line-height:1.5">Kode ini berlaku 10 menit. Jangan berikan kepada siapa pun.</p><p style="margin:0 0 14px"><a href="${url}/verifikasi-akun" style="display:inline-block;padding:11px 15px;background:#1d4aa7;color:#fff;text-decoration:none;border-radius:6px;font-size:12px;font-weight:700">Buka halaman verifikasi</a></p><p style="margin:0;font-size:11px;line-height:1.5">Jika kamu tidak membuat akun PMB UTDI, abaikan email ini.</p>`,url);
}
