/** Aturan proses RPL. Pemanggil wajib menyimpan perubahan status dan riwayat dalam satu transaksi. */
export type RplStatus =
  | 'draf' | 'validasi_biaya_pendaftaran' | 'menunggu_berkas'
  | 'verifikasi_berkas' | 'revisi_berkas' | 'menunggu_pengelola' | 'asesmen'
  | 'hasil_kaprodi' | 'hasil_admisi' | 'menunggu_tanggapan' | 'peninjauan'
  | 'disetujui' | 'tagihan_registrasi' | 'lunas' | 'nim_terbit';

export type RplRole = 'calon' | 'admisi' | 'pengelola' | 'kaprodi';
export type RplAction =
  | 'kirim_pengajuan' | 'validasi_biaya' | 'kirim_berkas'
  | 'minta_perbaikan' | 'kirim_perbaikan' | 'teruskan_asesmen' | 'teruskan_kaprodi'
  | 'terbitkan_hasil' | 'serahkan_hasil_admisi' | 'sampaikan_hasil' | 'setujui_hasil'
  | 'ajukan_peninjauan' | 'teruskan_peninjauan' | 'buat_tagihan'
  | 'validasi_registrasi' | 'terbitkan_nim';

export type RplWorkflowContext = {
  status: RplStatus;
  kodeProdi: string;
  role: RplRole;
  prodiKaprodi?: readonly string[];
  pendaftaranTerhubung?: boolean;
  biayaPendaftaranValid?: boolean;
  berkasWajibLengkap?: boolean;
  berkasSesuai?: boolean;
  versiHasilAktif?: number;
  versiHasilDisampaikan?: number;
  versiHasilDisetujui?: number;
  alasanPeninjauan?: string;
  tarifResmiTersedia?: boolean;
  tagihanDariVersi?: number;
  registrasiLunas?: boolean;
  syaratNimLengkap?: boolean;
};

type Rule = {from: RplStatus; to: RplStatus; role: RplRole | readonly RplRole[]; requires?: (c: RplWorkflowContext) => boolean; reason?: string};

const rules: Record<RplAction, Rule> = {
  kirim_pengajuan: {from: 'draf', to: 'validasi_biaya_pendaftaran', role: 'calon', requires: c => !!c.pendaftaranTerhubung, reason: 'Pendaftaran PMB belum terhubung.'},
  validasi_biaya: {from: 'validasi_biaya_pendaftaran', to: 'menunggu_berkas', role: 'admisi', requires: c => !!c.biayaPendaftaranValid, reason: 'Biaya pendaftaran belum tervalidasi atau dibebaskan secara sah.'},
  kirim_berkas: {from: 'menunggu_berkas', to: 'verifikasi_berkas', role: 'calon', requires: c => !!c.berkasWajibLengkap, reason: 'Berkas wajib belum lengkap.'},
  minta_perbaikan: {from: 'verifikasi_berkas', to: 'revisi_berkas', role: 'admisi'},
  kirim_perbaikan: {from: 'revisi_berkas', to: 'verifikasi_berkas', role: 'calon', requires: c => !!c.berkasWajibLengkap, reason: 'Berkas wajib belum lengkap.'},
  teruskan_asesmen: {from: 'verifikasi_berkas', to: 'menunggu_pengelola', role: 'admisi', requires: c => !!c.berkasSesuai, reason: 'Berkas belum dinyatakan sesuai.'},
  teruskan_kaprodi: {from: 'menunggu_pengelola', to: 'asesmen', role: 'pengelola'},
  terbitkan_hasil: {from: 'asesmen', to: 'hasil_kaprodi', role: 'kaprodi', requires: c => Number.isInteger(c.versiHasilAktif) && (c.versiHasilAktif ?? 0) > 0, reason: 'Versi hasil asesmen belum diterbitkan.'},
  serahkan_hasil_admisi: {from:'hasil_kaprodi',to:'hasil_admisi',role:['pengelola','admisi'],
    requires:c=>Number.isInteger(c.versiHasilAktif)&&(c.versiHasilAktif??0)>0,reason:'Versi hasil asesmen belum tersedia.'},
  sampaikan_hasil: {from: 'hasil_admisi', to: 'menunggu_tanggapan', role: 'admisi', requires: c => c.versiHasilDisampaikan === c.versiHasilAktif && !!c.versiHasilAktif, reason: 'Versi hasil yang disampaikan tidak cocok.'},
  setujui_hasil: {from: 'menunggu_tanggapan', to: 'disetujui', role: 'calon', requires: c => c.versiHasilDisetujui === c.versiHasilDisampaikan && c.versiHasilDisampaikan === c.versiHasilAktif && !!c.versiHasilAktif, reason: 'Persetujuan harus merujuk versi hasil yang sedang disampaikan.'},
  ajukan_peninjauan: {from: 'menunggu_tanggapan', to: 'peninjauan', role: 'calon', requires: c => c.versiHasilDisampaikan === c.versiHasilAktif && !!c.alasanPeninjauan?.trim(), reason: 'Versi hasil atau alasan peninjauan belum lengkap.'},
  teruskan_peninjauan: {from: 'peninjauan', to: 'menunggu_pengelola', role: 'admisi'},
  buat_tagihan: {from: 'disetujui', to: 'tagihan_registrasi', role: 'admisi', requires: c => !!c.tarifResmiTersedia && !!c.versiHasilDisetujui && c.tagihanDariVersi === c.versiHasilDisetujui, reason: 'Tagihan harus memakai tarif resmi dan versi hasil yang disetujui.'},
  validasi_registrasi: {from: 'tagihan_registrasi', to: 'lunas', role: 'admisi', requires: c => !!c.registrasiLunas, reason: 'Pembayaran registrasi belum tervalidasi.'},
  terbitkan_nim: {from: 'lunas', to: 'nim_terbit', role: 'admisi', requires: c => !!c.syaratNimLengkap, reason: 'Syarat penerbitan NIM belum lengkap.'},
};

export function nextRplStatus(action: RplAction, context: RplWorkflowContext): RplStatus {
  const rule = rules[action];
  if (context.status !== rule.from) throw new Error(`Tindakan ${action} tidak berlaku pada status ${context.status}.`);
  const diizinkan=typeof rule.role==='string'?context.role===rule.role:rule.role.includes(context.role);
  if (!diizinkan) throw new Error(`Peran ${context.role} tidak berhak melakukan ${action}.`);
  if (context.role === 'kaprodi' && !context.prodiKaprodi?.includes(context.kodeProdi)) {
    throw new Error('Kaprodi tidak memiliki akses ke prodi pengajuan.');
  }
  if (rule.requires && !rule.requires(context)) throw new Error(rule.reason ?? 'Syarat perpindahan tahap belum terpenuhi.');
  return rule.to;
}
