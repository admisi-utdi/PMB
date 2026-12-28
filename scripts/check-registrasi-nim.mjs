import assert from 'node:assert/strict';
import {registrasiTerverifikasi} from '../src/lib/pembayaran-pmb.ts';

const calon = {hasil_pembiayaan: 'langsung', rincian_biaya: {tagihan_pertama: 1500000}};
const ipi = {jenis: 'ipi', urutan: 1, nominal: 1000000, status: 'belum_bayar', pembayar: 'calon'};
const kuliah = {jenis: 'kuliah_pertama', nominal: 500000, status: 'lunas', pembayar: 'calon'};
const ipiLunas = {...ipi, status: 'lunas'};
const lunas = (tagihan, p = calon) => registrasiTerverifikasi(p, tagihan);

assert.equal(lunas([]), false);
assert.equal(lunas([ipi, kuliah]), false);
assert.equal(lunas([ipiLunas]), false);
assert.equal(lunas([ipiLunas, kuliah]), true);
assert.equal(lunas([{...ipiLunas, nominal: 1500000}]), true);
assert.equal(lunas([kuliah, {...ipi, urutan: 2}]), true);
assert.equal(lunas([kuliah, {...ipi, jenis: 'berkala'}]), true);
assert.equal(lunas([], {...calon, hasil_pembiayaan: 'menunggu'}), false);
assert.equal(lunas([], {...calon, hasil_pembiayaan: 'lolos'}), true);
assert.equal(lunas([ipi], {...calon, hasil_pembiayaan: 'lolos'}), false);
assert.equal(lunas([{...kuliah, nominal: 0}], {rincian_biaya: {individual: {}}}), true);
console.log('Syarat pembayaran untuk NIM lulus.');
