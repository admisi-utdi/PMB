import assert from 'node:assert/strict';
import {progresRpl} from '../src/lib/rpl/progress.ts';
for(const [status,step] of Object.entries({menunggu_berkas:4,revisi_berkas:4,verifikasi_berkas:5,menunggu_pengelola:6,
 asesmen:7,hasil_kaprodi:8,menunggu_tanggapan:8,peninjauan:8,disetujui:9,tagihan_registrasi:10,lunas:10,nim_terbit:10})){
 const p=progresRpl(status,true,false);assert.equal(p.step,step);assert.equal(p.complete,false);
}
assert.equal(progresRpl(null,false,false).step,2);
assert.equal(progresRpl(null,true,false).step,3);
assert.equal(progresRpl('nim_terbit',true,true).complete,true);
assert.equal(progresRpl('asesmen',true,true,true).complete,false);
console.log('Progres khusus RPL lulus.');

