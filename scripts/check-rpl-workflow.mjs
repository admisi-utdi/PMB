import assert from 'node:assert/strict';
import {nextRplStatus} from '../src/lib/rpl/workflow.ts';

const base = {kodeProdi: 'IF', role: 'calon'};
assert.equal(nextRplStatus('kirim_pengajuan', {...base, status: 'draf', pendaftaranTerhubung: true}), 'validasi_biaya_pendaftaran');
assert.throws(() => nextRplStatus('kirim_pengajuan', {...base, status: 'draf'}), /belum terhubung/);
assert.equal(nextRplStatus('teruskan_asesmen', {kodeProdi:'IF',role:'admisi',status:'verifikasi_berkas',berkasSesuai:true}), 'menunggu_pengelola');
assert.throws(() => nextRplStatus('teruskan_kaprodi', {kodeProdi:'IF',role:'kaprodi',status:'menunggu_pengelola'}), /tidak berhak/);
assert.equal(nextRplStatus('teruskan_kaprodi', {kodeProdi:'IF',role:'pengelola',status:'menunggu_pengelola'}), 'asesmen');
assert.throws(() => nextRplStatus('terbitkan_hasil', {kodeProdi: 'IF', role: 'kaprodi', prodiKaprodi: ['TK'], status: 'asesmen', versiHasilAktif: 1}), /tidak memiliki akses/);
assert.equal(nextRplStatus('terbitkan_hasil', {kodeProdi: 'IF', role: 'kaprodi', prodiKaprodi: ['IF'], status: 'asesmen', versiHasilAktif: 2}), 'hasil_kaprodi');
assert.equal(nextRplStatus('serahkan_hasil_admisi', {kodeProdi:'IF',role:'pengelola',status:'hasil_kaprodi',versiHasilAktif:2}), 'hasil_admisi');
assert.equal(nextRplStatus('serahkan_hasil_admisi', {kodeProdi:'IF',role:'admisi',status:'hasil_kaprodi',versiHasilAktif:2}), 'hasil_admisi');
assert.throws(() => nextRplStatus('sampaikan_hasil',{kodeProdi:'IF',role:'admisi',status:'hasil_kaprodi',versiHasilAktif:2,versiHasilDisampaikan:2}), /tidak berlaku/);
assert.throws(() => nextRplStatus('setujui_hasil', {...base, status: 'menunggu_tanggapan', versiHasilAktif: 2, versiHasilDisampaikan: 2, versiHasilDisetujui: 1}), /versi hasil/);
assert.equal(nextRplStatus('setujui_hasil', {...base, status: 'menunggu_tanggapan', versiHasilAktif: 2, versiHasilDisampaikan: 2, versiHasilDisetujui: 2}), 'disetujui');
assert.throws(() => nextRplStatus('buat_tagihan', {kodeProdi: 'IF', role: 'admisi', status: 'disetujui', tarifResmiTersedia: true, versiHasilDisetujui: 2, tagihanDariVersi: 1}), /versi hasil/);
assert.throws(() => nextRplStatus('terbitkan_nim', {kodeProdi: 'IF', role: 'admisi', status: 'lunas'}), /belum lengkap/);
console.log('Aturan transisi RPL lulus.');
