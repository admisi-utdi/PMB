import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const db=new PGlite();
const users=['11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333','44444444-4444-4444-8444-444444444444','55555555-5555-4555-8555-555555555555','66666666-6666-4666-8666-666666666666'];
const q=(sql,params=[])=>db.query(sql,params);
const uid=id=>db.exec(`reset role;set test.uid='${id}';set role authenticated;`);
const paket=(konfigurasi_id,nama,kelompok,prodi,overrides={})=>({id:'',konfigurasi_id,gelombang_id:null,kode_prodi:prodi,nama,kelompok,program:nama,hasil:'langsung',jalur:kelompok==='rpl'?'rpl':'non_rpl',kategori_rpl:kelompok==='rpl'?'internal':null,kelas:kelompok==='karyawan'?'karyawan':'reguler',cara_kuliah:'tatap_muka',sumber_pembiayaan:'mandiri',pembayar:'calon',biaya_daftar:0,ipi:0,kemahasiswaan:0,anvullen_per_sks:0,biaya_berkala:0,satuan_berkala:'bulan',ipi_saat_daftar:false,tunggu_hasil:false,syarat:'',aktif:true,...overrides});
async function simpanPaket(data){return (await q('select simpan_paket_biaya_pmb($1) id',[data])).rows[0].id}
async function daftar(user,paketId){await uid(user);const h=(await q('select hitung_paket_biaya_pmb($1,null) h',[paketId])).rows[0].h;assert.ok(h);return (await q("select kirim_pendaftaran_paket($1,'Calon Uji','08123456789','SMA Uji',$2) id",[paketId,h])).rows[0].id}
async function tagihan(app,jenis){return (await q('select nominal from tagihan where pendaftaran_id=$1 and jenis=$2',[app,jenis])).rows.map(x=>x.nominal)}

try{
 await db.exec(`create role anon;create role authenticated;create schema auth;
 create table auth.users(id uuid primary key,raw_user_meta_data jsonb,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 grant usage on schema auth to authenticated,anon;create table public.profiles(user_id uuid,role text);`);
 for(let i=0;i<users.length;i++)await q('insert into auth.users values($1,$2,$3,now())',[users[i],{},`test${i}@utdi.ac.id`]);
 await q("insert into profiles values($1,'admin')",[users[0]]);
 for(const f of ['001_pmb_indonesia.sql','003_penyempurnaan_biaya.sql','004_pengguna_hak_akses.sql','005_skema_potongan_ipi.sql','006_aturan_potongan_spa.sql','007_gelombang_paket_tagihan.sql','008_potongan_ipi_gelombang.sql'])await db.exec(readFileSync('supabase/rebuild/'+f,'utf8'));
 await uid(users[0]);
 const config=(await q("select buat_rancangan_pmb('PMB Uji Paket') id")).rows[0].id;
 const k=(await q('select * from konfigurasi_pmb where id=$1',[config])).rows[0];
 const tarif=(await q('select * from pengaturan_prodi where konfigurasi_id=$1',[config])).rows.map(x=>({...x,biaya_daftar:100000}));
 k.mulai='2020-01-01';k.selesai='2099-01-01';
 await q('select simpan_rancangan_pmb($1,$2,$3)',[config,k,tarif]);
 const gel=(await q("select simpan_gelombang_pmb(null,$1,'Gelombang Uji','2020-01-01T00:00:00Z','2099-01-01T00:00:00Z',true,40) id",[config])).rows[0].id;
 await q('select simpan_tarif_gelombang_reguler($1,$2,$3)',[gel,'IF',{biaya_daftar:100000,ipi:12000000,spp_tetap:null,tarif_sks:null,spp_bulanan:null}]);
 for(const persen of [40,30,20,10]){
  await q("select simpan_gelombang_pmb($1,$2,'Gelombang Uji','2020-01-01T00:00:00Z','2099-01-01T00:00:00Z',true,$3)",[gel,config,persen]);
  const h=(await q("select hitung_biaya_pmb($1,'IF') h",[config])).rows[0].h;
  assert.equal(h.potongan_ipi,Math.round(12000000*persen/100));
  assert.equal(h.ipi_bersih,12000000-h.potongan_ipi);
 }
 await q("select simpan_gelombang_pmb($1,$2,'Gelombang Uji','2020-01-01T00:00:00Z','2099-01-01T00:00:00Z',true,40)",[gel,config]);
 await q('select simpan_rancangan_pmb($1,$2,$3)',[config,k,tarif.map(r=>r.kode_prodi==='IF'?{...r,potongan_jenis:'persen',potongan_nilai:5,potongan_keterangan:'Pengecualian uji'}:r)]);
 assert.equal((await q("select hitung_biaya_pmb($1,'IF') h",[config])).rows[0].h.potongan_ipi,600000);
 await q('select simpan_rancangan_pmb($1,$2,$3)',[config,k,tarif]);
 assert.match((await q("select simulasi_potongan_spa($1,'IF','rapor',false) h",[config])).rows[0].h.opsi[0].nama,/Gelombang Uji/);
 const rpl=await simpanPaket(paket(config,'RPL Internal','rpl','IF',{program:'RPL',biaya_daftar:350000,kemahasiswaan:1000000,anvullen_per_sks:25000,biaya_berkala:1200000}));
 const karyawan=await simpanPaket(paket(config,'IF Karyawan','karyawan','IF',{program:'Karyawan',biaya_daftar:100000,kemahasiswaan:1000000,biaya_berkala:1200000}));
 const awal=await simpanPaket(paket(config,'KIP Menunggu','kip','SI',{program:'KIP',hasil:'menunggu',tunggu_hasil:true}));
 const gagal=await simpanPaket(paket(config,'KIP Tidak Lolos','kip','SI',{program:'KIP',hasil:'tidak_lolos',ipi:1000000,biaya_berkala:500000}));
 const lolos=await simpanPaket(paket(config,'KIP Lolos','kip','SI',{program:'KIP',hasil:'lolos',sumber_pembiayaan:'kip',pembayar:'program'}));
 await q('select terbitkan_pmb($1)',[config]);
 const ar=await daftar(users[1],rpl);
 assert.deepEqual(await tagihan(ar,'pendaftaran'),[350000]);
 await uid(users[0]);
 await assert.rejects(q("select proses_pendaftaran($1,'diterima','Sesuai asesmen')",[ar]),/Tetapkan SKS/);
 await q("select tetapkan_sks_anvullen($1,20,'Asesmen transkrip')",[ar]);
 await q("select proses_pendaftaran($1,'diterima','Sesuai asesmen')",[ar]);
 assert.deepEqual(await tagihan(ar,'kuliah_pertama'),[2700000]);
 await assert.rejects(q('select terbitkan_tagihan_berkala_paket($1)',[ar]),/belum mendekati/);
 const idTagihan=(await q("select id from tagihan where pendaftaran_id=$1 and jenis='kuliah_pertama'",[ar])).rows[0].id;
 await q("select catat_nomor_tagihan_keuangan($1,'KU-2027-001')",[idTagihan]);
 await assert.rejects(q("select tetapkan_sks_anvullen($1,22,'Asesmen revisi')",[ar]),/sudah dikirim/);
 const ak=await daftar(users[2],karyawan);
 await uid(users[0]);await q("select proses_pendaftaran($1,'diterima','Kelas karyawan')",[ak]);
 assert.deepEqual(await tagihan(ak,'pendaftaran'),[100000]);
 assert.deepEqual(await tagihan(ak,'kuliah_pertama'),[2200000]);
 const ag=await daftar(users[3],awal);
 assert.deepEqual(await tagihan(ag,'pendaftaran'),[]);
 await uid(users[0]);await q("select proses_pendaftaran($1,'diterima','KIP menunggu')",[ag]);
 assert.deepEqual(await tagihan(ag,'kuliah_pertama'),[]);
 await q("select tetapkan_hasil_paket($1,'tidak_lolos',$2,'Hasil KIP resmi')",[ag,gagal]);
 assert.deepEqual(await tagihan(ag,'kuliah_pertama'),[1500000]);
 const al=await daftar(users[4],awal);
 await uid(users[0]);await q("select proses_pendaftaran($1,'diterima','KIP menunggu')",[al]);
 await q("select tetapkan_hasil_paket($1,'lolos',$2,'Hasil KIP resmi')",[al,lolos]);
 assert.deepEqual(await tagihan(al,'kuliah_pertama'),[]);
 assert.equal((await q('select hasil_pembiayaan from pendaftaran where id=$1',[al])).rows[0].hasil_pembiayaan,'lolos');
 await uid(users[5]);
 const hargaReg=(await q("select hitung_biaya_pmb($1,'IF') h",[config])).rows[0].h;
 assert.equal(hargaReg.ipi_awal,12000000);
 assert.equal(hargaReg.potongan_ipi,4800000);
 assert.equal(hargaReg.gelombang_potongan_persen,40);
 const reg=(await q("select kirim_pendaftaran($1,'IF','rapor','tatap_muka','Calon Reguler','08123456789','SMA Uji',$2) id",[config,hargaReg])).rows[0].id;
 assert.equal((await q('select gelombang_id from pendaftaran where id=$1',[reg])).rows[0].gelombang_id,gel);
 assert.equal((await q('select rincian_biaya from pendaftaran where id=$1',[reg])).rows[0].rincian_biaya.potongan_ipi,4800000);
 console.log('PASS RPL, Karyawan, KIP, potongan gelombang 40/30/20/10, dan tagihan Keuangan');
}finally{await db.close()}

