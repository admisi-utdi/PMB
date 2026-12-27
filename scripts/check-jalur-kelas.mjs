import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const file=name=>readFileSync(name,'utf8');
try {
 await db.exec(`create role anon;create role authenticated;create schema auth;
 create table auth.users(id uuid primary key,raw_user_meta_data jsonb,email text,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 grant usage on schema auth to authenticated,anon;
 create table public.profiles(user_id uuid,role text);`);
 const admin='11111111-1111-4111-8111-111111111111';
 await db.query('insert into auth.users values($1,$2,$3,now())',[admin,{},'admin@utdi.ac.id']);
 await db.query("insert into profiles values($1,'admin')",[admin]);
 for(const name of ['001_pmb_indonesia.sql','003_penyempurnaan_biaya.sql','004_pengguna_hak_akses.sql','005_skema_potongan_ipi.sql','006_aturan_potongan_spa.sql','007_gelombang_paket_tagihan.sql','008_potongan_ipi_gelombang.sql'])
  await db.exec(file(`supabase/rebuild/${name}`));
 await db.exec(file('supabase/migrations/20261225173000_spp_bulanan_tiga_bulan_dan_rpl_karyawan.sql'));
 await db.exec(file('supabase/migrations/20261227120000_jalur_kelas_dan_bulan_awal.sql'));
 await db.exec(`set test.uid='${admin}';set role authenticated;`);
 const config=(await db.query("select buat_rancangan_pmb('Uji jalur dan kelas') id")).rows[0].id;
 const seed={id:'',konfigurasi_id:config,gelombang_id:null,kode_prodi:'MR',nama:'RPL Manajemen Ritel Uji',kelompok:'rpl',program:'RPL',hasil:'langsung',jalur:'rpl',kategori_rpl:'internal',kelas:'karyawan',cara_kuliah:'tatap_muka',sumber_pembiayaan:'mandiri',pembayar:'calon',biaya_daftar:100000,ipi:0,kemahasiswaan:1000000,anvullen_per_sks:25000,biaya_berkala:1200000,satuan_berkala:'bulan',bulan_awal:4,ipi_saat_daftar:false,tunggu_hasil:false,syarat:'Uji',aktif:true};
 const id=(await db.query('select simpan_paket_biaya_pmb($1) id',[seed])).rows[0].id;
 const quote=(await db.query('select hitung_paket_biaya_pmb($1,0) harga',[id])).rows[0].harga;
 assert.equal(quote.bulan_awal,4);
 assert.equal(quote.tagihan_pertama,seed.kemahasiswaan+seed.biaya_berkala*4);
 assert.equal(quote.rincian.filter(x=>x.kode.startsWith('berkala_')).length,4);
 await assert.rejects(db.query('select simpan_paket_biaya_pmb($1)',[{...seed,id,kelas:'reguler'}]),/RPL S1 wajib kelas Karyawan/);
 await assert.rejects(db.query('select simpan_paket_biaya_pmb($1)',[{...seed,kelompok:'karyawan',jalur:'non_rpl',kategori_rpl:null,kelas:'karyawan'}]),/Kelas Karyawan Non-RPL hanya/);
 const worker={...seed,id:'',kode_prodi:'IF',nama:'Karyawan Informatika Uji',kelompok:'karyawan',jalur:'non_rpl',kategori_rpl:null};
 delete worker.bulan_awal;
 const workerId=(await db.query('select simpan_paket_biaya_pmb($1) id',[worker])).rows[0].id;
 const workerQuote=(await db.query('select hitung_paket_biaya_pmb($1,null) harga',[workerId])).rows[0].harga;
 assert.equal(workerQuote.bulan_awal,3);
 assert.equal(workerQuote.tagihan_pertama,worker.kemahasiswaan+worker.biaya_berkala*3);
 const s2={...seed,id:'',kode_prodi:'MTI',nama:'RPL S2 uji',kelas:'reguler',ipi:0};
 await db.query('select simpan_paket_biaya_pmb($1)',[s2]);
 await assert.rejects(db.query('select simpan_paket_biaya_pmb($1)',[{...s2,kelas:'karyawan'}]),/S2 tidak menggunakan pilihan kelas/);
 await assert.rejects(db.query('select simpan_paket_biaya_pmb($1)',[{...s2,ipi:1000000}]),/RPL harus tanpa IPI/);
 await db.exec('reset role; create table public.persyaratan_pmb(id uuid primary key)');
 await db.exec(file('supabase/migrations/20261227121000_seleksi_paket_non_rpl.sql'));
 console.log('Jalur RPL S1, batas Karyawan Non-RPL, dan SPP awal sesuai pengaturan: lulus.');
} finally {await db.close()}
