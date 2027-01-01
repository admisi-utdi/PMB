import assert from 'node:assert/strict';
import {PDFDocument} from 'pdf-lib';
import {ringkasTranskripRpl, buatTranskripRplPdf} from '../src/lib/rpl/transcript.ts';

const data = {
  nomorPendaftaran: 'UJI-RPL-01', namaCalon: 'Mahasiswa Uji', prodi: 'Informatika',
  periode: '2027/2028 Ganjil', versi: 2, sksDasar: 144,
  diterbitkanPada: new Date('2027-01-01T00:00:00Z'),
  mataKuliah: [
    {kode: 'IF101', nama: 'Basis Data', sks: 3, jenis: 'transfer', bukti: 'Transkrip D3', sksLama: 3, nilai: 'A', bobot: 4, catatan: 'Setara'},
    {kode: 'IF102', nama: 'Algoritma', sks: 2, jenis: null, bukti: null, nilai: null, bobot: null},
  ],
};
assert.deepEqual(ringkasTranskripRpl(data), {sksDiakui: 3, sisaSks: 141, ipk: 4});
assert.throws(() => ringkasTranskripRpl({...data, mataKuliah: [...data.mataKuliah, data.mataKuliah[0]]}), /berulang/);
assert.throws(() => ringkasTranskripRpl({...data, mataKuliah: [{...data.mataKuliah[0], bukti: ''}]}), /belum lengkap/);
const bytes = await buatTranskripRplPdf(data);
assert.equal(Buffer.from(bytes.subarray(0, 5)).toString(), '%PDF-');
assert.equal((await PDFDocument.load(bytes)).getPageCount(), 1);
console.log('Perhitungan dan PDF transkrip RPL lulus.');
