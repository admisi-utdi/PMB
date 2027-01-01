import 'server-only';
import {adminDb} from './pmb-auth';
import {kirimPesanNotifikasi, type PesanNotifikasi} from './email-notifikasi';

type Tugas = {id: string; kunci: string} & (PesanNotifikasi | {jenis: 'lewati'});
type Hasil = 'terkirim' | 'lewati' | 'gagal' | 'cek_smtp';

export async function jalankanAntreanEmailRpl() {
  try {
    const db = adminDb();
    for (let i = 0; i < 4; i++) {
      const {data, error} = await db.rpc('rpl_ambil_email', {p_pengajuan: null});
      // Saat paket RPL belum diaktifkan, pekerja PMB tetap berjalan normal.
      if (error) return;
      const tugas = data as Tugas | null;
      if (!tugas) return;
      let hasil: Hasil = 'lewati';
      if (tugas.jenis !== 'lewati') {
        try {await kirimPesanNotifikasi(tugas); hasil = 'terkirim';}
        catch (error) {const smtp = error as {command?: string; responseCode?: number} | null;
          hasil = smtp?.command === 'DATA' && !smtp.responseCode ? 'cek_smtp' : 'gagal';
          console.warn('RPL_EMAIL', tugas.id, hasil);}
      }
      const ack = await db.rpc('rpl_selesaikan_email', {p_id: tugas.id, p_kunci: tugas.kunci, p_hasil: hasil});
      if (ack.error || ack.data !== true) throw new Error('Status email RPL belum tercatat.');
    }
  } catch {console.warn('RPL_EMAIL', 'Antrean tertunda.');}
}
