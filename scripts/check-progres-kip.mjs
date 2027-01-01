import assert from 'node:assert/strict';
import {labelTarifPenggantiKip,menggunakanProgresKip,progresKip,tahapKip} from '../src/lib/progres-kip.ts';

const p={id:'a',status:'dikirim',hasil_pembiayaan:'menunggu',rincian_biaya:{kelompok:'kip'}};
const seleksi={id:p.id,portal_cocok:true,nilai_tpa:0,hasil_wawancara:'lulus'};
const calon={...seleksi,dicalonkan:true,bisa_unggah:true};
const wajib={wajib:true,status:'belum_unggah',berkas_id:null};
const opsional={...wajib,wajib:false};
const sesuai={...wajib,berkas_id:'ktp',status:'sesuai'};
const sosial=[{...wajib,prioritas_kip:1},{...sesuai,prioritas_kip:2,berkas_id:'sktm'}];
const progres=(s,berkas=[])=>progresKip(p,true,undefined,s,berkas);

assert.equal(tahapKip.length,7);
assert.equal(labelTarifPenggantiKip('menunggu',600000),null);
assert.equal(labelTarifPenggantiKip('normal',600000),'Mandiri normal');
assert.equal(labelTarifPenggantiKip('subsidi',600000),'Rp600.000 per bulan');
assert.equal(labelTarifPenggantiKip('subsidi',500000),'Rp500.000 per bulan');
for(const nominal of [null,undefined,NaN,0,-1])assert.equal(labelTarifPenggantiKip('subsidi',nominal),'Subsidi');
assert(menggunakanProgresKip(p));
assert(!menggunakanProgresKip({...p,rincian_biaya:{kelompok:'beasiswa'}}));
for(const tarif of ['normal','subsidi']){
 const rincian_biaya={kelompok:tarif==='subsidi'?'kip':undefined,verifikasi_tarif_kip:tarif};
 assert(!menggunakanProgresKip({...p,hasil_pembiayaan:'tidak_lolos',rincian_biaya}));
}
assert.equal(progresKip(p,false,undefined,null,[]).step,1);
assert.equal(progres(null).step,2);
assert.equal(progres({...calon,id:'b',ditetapkan:true}).step,2);
assert.match(progres({...seleksi,nilai_tpa:null}).pesan,/TPA/);
const tesUlang={...seleksi,nilai_tpa:null,jadwal_tpa:'2099-01-01T08:00:00+07:00',tpa_ulang:true};
assert.match(progres(tesUlang).pesan,/jadwal TPA/);
assert.match(progres({...tesUlang,hasil_wawancara:'belum',jadwal_wawancara:'2099-01-01T10:00:00+07:00'}).pesan,/TPA dan wawancara/);
assert.match(progres({...tesUlang,nilai_tpa:80}).pesan,/keputusan pencalonan/);
assert.match(progres({...seleksi,hasil_wawancara:'belum'}).pesan,/jadwal wawancara/);
assert.match(progres({...seleksi,hasil_wawancara:'pending'}).pesan,/jadwal wawancara ulang/);
assert.match(progres({...seleksi,portal_cocok:false}).pesan,/pencocokan/);
assert.match(progres(seleksi).pesan,/keputusan pencalonan/);
assert.equal(progres(calon,[wajib]).step,3);
assert.match(progres(calon,[opsional]).pesan,/penetapan/);
assert.equal(progres(calon,[sesuai,wajib]).step,4);
assert.match(progres(calon,[sesuai,wajib]).pesan,/Lengkapi/);
assert.match(progres(calon,[sesuai,sosial[0]]).pesan,/Lengkapi/);
assert.match(progres(calon,[sesuai,...sosial,opsional]).pesan,/penetapan/);
for(const status of ['menunggu','perbaiki']){
 const tambahan={...opsional,berkas_id:'prestasi',status};
 assert.match(progres(calon,[sesuai,...sosial,tambahan]).pesan,status==='menunggu'?/pemeriksaan/:/Perbaiki/);
}
assert.equal(progres({...calon,ditetapkan:true}).step,5);
const lolos={...p,hasil_pembiayaan:'lolos'};
assert.equal(progresKip(lolos,true,undefined,null,[]).step,5);
const diterima={...lolos,status:'diterima'};
assert.equal(progresKip(diterima,true,undefined,null,[]).step,6);
const disiapkan=progresKip(diterima,true,{terbit:true,aktif:false,ada_pdf:false},null,[]);
assert.equal(disiapkan.step,7);
assert.equal(disiapkan.pesan,'Bukti NIM sedang disiapkan.');
assert.match(progresKip(diterima,true,{terbit:true,aktif:false,ada_pdf:true},null,[]).pesan,/Segera aktifkan NIM/);
assert(progresKip(diterima,true,{terbit:true,aktif:true},null,[]).complete);
assert.equal(progres({...calon,mundur:true}).status,'Mengundurkan diri');
assert.equal(progresKip({...p,status:'ditolak'},true,undefined,calon,[]).status,'Tidak diterima');
const verifikasi={...p,rincian_biaya:{kelompok:'kip',verifikasi_tarif_kip:'menunggu'}};
assert.match(progresKip(verifikasi,true,undefined,calon,[]).pesan,/verifikasi tarif/);
console.log('OK: progres seleksi KIP, berkas, keputusan, aktivasi NIM dan peralihan ke Mandiri.');
