// Kontrak awal kanal OTP WhatsApp. Pengiriman dan verifikasi baru diaktifkan
// setelah API resmi kampus, pembatasan permintaan, dan pengikatan akun tersedia.
const headers = { 'Cache-Control': 'no-store' };

export async function GET() {
  return Response.json({ kanal: 'whatsapp', tersedia: false, kode: 'INTEGRASI_BELUM_TERSEDIA' }, { headers });
}

export async function POST() {
  return Response.json(
    { kanal: 'whatsapp', tersedia: false, kode: 'INTEGRASI_BELUM_TERSEDIA', pesan: 'OTP WhatsApp belum tersedia. Gunakan konfirmasi email.' },
    { status: 503, headers },
  );
}
