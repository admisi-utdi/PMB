import assert from 'node:assert/strict';
import {PDFDocument} from 'pdf-lib';
import {writeFileSync} from 'node:fs';
import {ringkasTranskripRpl, buatTranskripRplPdf} from '../src/lib/rpl/transcript.ts';
import {logoUtdi1bPngBase64} from '../src/lib/logo-utdi-1b.ts';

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
const urlHasil='https://pmb-xi.vercel.app/rpl/hasil?asesmen=12000000-0000-4000-8000-000000000001';
const logo=Buffer.from(logoUtdi1bPngBase64,'base64');
const bytes = await buatTranskripRplPdf({...data,statusHasil:'disampaikan'},urlHasil,logo);
assert.equal(Buffer.from(bytes.subarray(0, 5)).toString(), '%PDF-');
assert.equal((await PDFDocument.load(bytes)).getPageCount(), 1);
const panjang=await buatTranskripRplPdf({...data,statusHasil:'selesai',mataKuliah:[
  ...data.mataKuliah,...Array.from({length:77},(_,i)=>({...data.mataKuliah[1],kode:'IF'+(200+i),
    nama:'Mata kuliah tujuan dengan judul panjang untuk menguji pembungkus teks '+(i+1)})),
]},urlHasil,logo);
assert.ok((await PDFDocument.load(panjang)).getPageCount()>2);
if(process.argv[2])writeFileSync(process.argv[2],panjang);
console.log('Perhitungan dan PDF transkrip RPL lulus.');
