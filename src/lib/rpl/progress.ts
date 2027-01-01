export const tahapRpl=['Daftar','Bayar pendaftaran','Syarat awal','Berkas RPL','Pemeriksaan Admisi','Pengelola RPL','Asesmen Kaprodi','Persetujuan hasil','Penerimaan','Registrasi & NIM'];
export function progresRpl(status:string|null,biayaLunas:boolean,nimAktif:boolean,berhenti=false){
 const hasil=(step:number,pesan:string,complete=false)=>({step,pesan,complete,status:berhenti?'Pendaftaran ditutup':complete?'Selesai':`Tahap ${step} dari ${tahapRpl.length}`});
 if(berhenti)return hasil(3,'Pendaftaran telah ditutup. Hubungi Admisi untuk informasi lebih lanjut.');
 if(nimAktif)return hasil(10,'NIM sudah aktif. Proses RPL dan registrasi selesai.',true);
 switch(status){
  case 'menunggu_berkas':return hasil(4,'Lengkapi biodata dan unggah berkas RPL, lalu kirim ke Admisi.');
  case 'revisi_berkas':return hasil(4,'Perbaiki berkas sesuai catatan Admin, lalu kirim kembali.');
  case 'verifikasi_berkas':return hasil(5,'Berkas sudah dikirim. Menunggu pemeriksaan kelengkapan dan keterbacaan oleh Admin.');
  case 'menunggu_pengelola':return hasil(6,'Berkas lengkap telah diserahkan ke Pengelola RPL.');
  case 'asesmen':return hasil(7,'Kaprodi sedang menyetarakan mata kuliah dan pengalaman yang dapat diakui.');
  case 'hasil_kaprodi':return hasil(8,'Kaprodi selesai menilai. Hasil sedang ditinjau Pengelola RPL.');
  case 'hasil_admisi':return hasil(8,'Hasil sudah diterima Admisi dan sedang disiapkan untuk disampaikan kepada Anda.');
  case 'menunggu_tanggapan':return hasil(8,'Baca hasil penyetaraan, lalu setujui atau ajukan peninjauan.');
  case 'peninjauan':return hasil(8,'Permintaan peninjauan sedang diproses. Lengkapi bukti tambahan bila diperlukan.');
  case 'disetujui':return hasil(9,'Persetujuan Anda tersimpan. Menunggu penerimaan dan surat dari Admin.');
  case 'tagihan_registrasi':return hasil(10,'Lanjutkan pembayaran registrasi sesuai hasil RPL yang telah disetujui.');
  case 'lunas':return hasil(10,'Registrasi lunas. Lengkapi persyaratan untuk penerbitan dan aktivasi NIM.');
  case 'nim_terbit':return hasil(10,'NIM telah terbit. Lanjutkan aktivasi melalui Registrasi & NIM.');
  default:return biayaLunas?hasil(3,'Menunggu Admin memeriksa pembayaran dan syarat awal pendaftaran PMB.'):hasil(2,'Lunasi biaya pendaftaran sebelum pemeriksaan syarat awal.');
 }
}
