import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const files = [
  'rpl_pmb_anvullen_400.sql',
  'rpl_fondasi_tertutup.sql',
  'rpl_akses_baca.sql',
  'rpl_akun_kaprodi.sql',
  'rpl_pengajuan_calon.sql',
  'rpl_aturan_dokumen.sql',
  'rpl_berkas_dan_tahap.sql',
  'rpl_draf_asesmen.sql',
  'rpl_penilaian_mk.sql',
  'rpl_data_transkrip.sql',
  'rpl_penyampaian_hasil.sql',
  'rpl_tanggapan_hasil.sql',
  'rpl_registrasi_dan_katalog.sql',
  'rpl_email.sql',
];
const bagian = files.map(nama => {
  const source = readFileSync(join('supabase', 'drafts', nama), 'utf8');
  const start = source.indexOf('begin;');
  const end = source.lastIndexOf('commit;');
  if (start < 0 || end < start || source.slice(end + 7).trim()) throw new Error(`Pembungkus transaksi ${nama} tidak valid.`);
  return `-- ${nama}\n${source.slice(start + 6, end).trim()}\n`;
});
mkdirSync(join('supabase', 'releases'), {recursive: true});
const tujuan = join('supabase', 'releases', 'rpl_workflow_review.sql');
writeFileSync(tujuan, `-- PAKET TINJAUAN: belum diterapkan ke produksi. Terapkan setelah rekonsiliasi migrasi PMB.\nbegin;\n${bagian.join('\n')}\ncommit;\n`);
console.log(`${tujuan}: ${files.length} bagian dalam satu transaksi.`);
