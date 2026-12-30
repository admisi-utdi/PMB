import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

export async function ujiPaketKip({db,q,masuk,admin,pemilik,registrasi,versi,matriks,tetapkan,kelompok}){
 await db.exec('savepoint uji_paket;reset role');
 // Gunakan rumus produksi untuk menguji tagihan pertama yang sebenarnya.
 await db.exec(`create function public.gelombang_aktif_pmb(uuid) returns uuid language sql as
  'select id from public.gelombang_pmb where konfigurasi_id=$1 limit 1';
  drop function public.hitung_paket_biaya_pmb(uuid,integer);`);
 await db.exec(matriks.slice(matriks.indexOf('CREATE OR REPLACE FUNCTION public.matriks_pilihan_pmb('),
  matriks.indexOf('CREATE OR REPLACE FUNCTION pmb_private.hitung_biaya_gelombang(')));
 await db.exec(readFileSync('supabase/migrations/20261225175000_batas_gelombang_tagihan_bulanan.sql','utf8'));
 // Sejak migrasi 20261229101917, tagihan rutin berikutnya dikelola Keuangan.
 await db.exec('revoke execute on function public.terbitkan_tagihan_berkala_paket(uuid) from public,anon,authenticated');
 await q(`insert into paket_biaya_pmb(konfigurasi_id,kode_prodi,nama,kelompok,program,hasil,jalur,pembayar,
  biaya_berkala,ipi,tunggu_hasil,aktif)
  select $1,kode,'KIP','kip','KIP',h,'non_rpl',case when h='lolos' then 'program' else 'calon' end,
   case when h='tidak_lolos' then 500000 else 0 end,case when h='tidak_lolos' then 1000000 else 0 end,
   h='menunggu',h='menunggu' and kode<>'MR'
  from unnest(array['SI','TK','MR']) kode cross join unnest(array['menunggu','lolos','tidak_lolos']) h`,[versi]);
 await db.exec(readFileSync('supabase/migrations/20261230120004_kelengkapan_paket_kip.sql','utf8'));
 await db.exec(readFileSync('supabase/migrations/20261230140001_tarif_subsidi_kip_dinamis.sql','utf8'));
 const pratinjau=async()=>(await q('select pratinjau_subsidi_kip_pmb($1) harga',[registrasi])).rows[0].harga;
 assert.deepEqual((await q(`select kode_prodi,count(*) filter(where aktif)::int n from paket_biaya_pmb
   where kode_prodi in ('SI','TK','MR') group by 1 order by 1`)).rows.map(r=>r.n),[0,3,3]);
 await db.exec("update konfigurasi_pmb set status='rancangan' where status='terbit'");
 await db.exec("savepoint penerbitan; update paket_biaya_pmb set aktif=false where kode_prodi='TK' and hasil='lolos'");
 const terbit=()=>q("update konfigurasi_pmb set status='terbit' where id=$1",[versi]);
 await assert.rejects(terbit(),/TK.*Lolos/);
 await db.exec("rollback to penerbitan; update paket_biaya_pmb set aktif=false where kode_prodi='SI' and hasil='tidak_lolos'");
 await assert.rejects(terbit(),/SI.*Tidak lolos/);
 await db.exec("rollback to penerbitan; update paket_biaya_pmb set biaya_berkala=0 where kode_prodi='SI' and hasil='tidak_lolos'");
 await assert.rejects(terbit(),/SI.*Tidak lolos/);
 await db.exec("rollback to penerbitan; update paket_biaya_pmb set biaya_berkala=475000 where kode_prodi='SI' and hasil='tidak_lolos'");
 await terbit();
 await db.exec('rollback to penerbitan');
 await terbit();
 await masuk(admin);
 for(const kode of ['SI','TK']){
  await db.exec('savepoint prodi;reset role');
  await q(`update pendaftaran set kode_prodi=$1, paket_biaya_id=(select id from paket_biaya_pmb
     where kode_prodi=$1 and hasil='menunggu'),rincian_biaya='{"biaya_daftar":0,"kelompok":"kip"}' where id=$2`,[kode,registrasi]);
  const tarif=async hasil=>(await q("select (hitung_paket_biaya_pmb(id,null)->>'tagihan_pertama')::int nominal from paket_biaya_pmb where kode_prodi=$1 and hasil=$2",[kode,hasil])).rows[0].nominal;
  assert.equal(await tarif('lolos'),0);
  assert.equal(await tarif('tidak_lolos'),2500000);
  const subsidi=(await q("select id from paket_biaya_pmb where kode_prodi=$1 and hasil='tidak_lolos'",[kode])).rows[0];
  await masuk(admin);
  await q("select tetapkan_hasil_paket($1,'tidak_lolos',null,'Uji seleksi')",[registrasi]);
  const awal=await pratinjau();
  assert.deepEqual(awal,{paket_id:subsidi.id,biaya_berkala:500000,ipi:1000000,kemahasiswaan:0,bulan_awal:3,tagihan_pertama:2500000});
  await db.exec('savepoint tarif');
  await q("select verifikasi_tarif_kip($1,'subsidi','Uji subsidi')",[registrasi]);
  assert.equal((await kelompok()).pmb[0].verifikasi_tarif_kip,'subsidi');
  assert.equal((await kelompok()).pmb[0].biaya_berkala,500000);
  assert.equal(await pratinjau(),null);
  if(kode==='SI'){
   await db.exec('rollback to tarif');
   await q("select verifikasi_tarif_kip($1,'normal','Uji Mandiri')",[registrasi]);
   assert.equal((await kelompok()).pmb[0].verifikasi_tarif_kip,'normal');
   assert.equal((await kelompok()).pmb[0].biaya_berkala,null);
  }
  await db.exec('rollback to prodi');
 }
 for(const [spp,pertama] of [[475000,625000],[500000,650000]]){
  await db.exec('savepoint tarif_dinamis; reset role');
  // Gelombang asli calon pada versi arsip memiliki tarif sendiri, berbeda dari
  // tarif umum SI maupun prodi PMB terkini setelah penyesuaian dari Web KIP.
  await q(`update pendaftaran set kode_prodi='IF',paket_biaya_id=(select id from paket_biaya_pmb
   where kode_prodi='SI' and hasil='menunggu'),rincian_biaya='{"kelompok":"kip","biaya_daftar":0,"prodi_tarif_kip":"SI"}'
   where id=$1`,[registrasi]);
  const paket=(await q(`insert into paket_biaya_pmb(konfigurasi_id,gelombang_id,kode_prodi,nama,kelompok,program,hasil,jalur,
    biaya_berkala,kemahasiswaan,bulan_awal)
   select konfigurasi_id,gelombang_id,'SI','Subsidi SI','kip','KIP','tidak_lolos','non_rpl',$2,150000,1
   from pendaftaran where id=$1 returning id,gelombang_id`,[registrasi,spp])).rows[0];
  await q("update konfigurasi_pmb set status='arsip',selesai=current_date-interval '1 year' where id=$1",[versi]);
  await masuk(admin);
  await q("select tetapkan_hasil_paket($1,'tidak_lolos',null,'Seleksi selesai')",[registrasi]);
  await db.exec('savepoint sebelum_verifikasi');
  await masuk(pemilik);
  await assert.rejects(pratinjau(),/Hanya Admin/);
  await db.exec('rollback to sebelum_verifikasi; reset role');
  await q("update paket_biaya_pmb set aktif=false where kode_prodi='SI' and hasil='tidak_lolos'");
  await masuk(admin);
  assert.equal(await pratinjau(),null);
  await assert.rejects(q("select verifikasi_tarif_kip($1,'subsidi','Paket nonaktif')",[registrasi]),/Belum tersedia paket subsidi/);
  await db.exec('rollback to sebelum_verifikasi');
  const harga=await pratinjau();
  assert.deepEqual(harga,{paket_id:paket.id,biaya_berkala:spp,kemahasiswaan:150000,ipi:0,bulan_awal:1,tagihan_pertama:pertama});
  await q("select verifikasi_tarif_kip($1,'subsidi','Verifikasi subsidi dinamis')",[registrasi]);
  assert.equal((await kelompok()).pmb[0].biaya_berkala,spp);
  await q("select proses_pendaftaran($1,'diterima','Uji penerimaan subsidi')",[registrasi]);
  await db.exec('reset role');
  assert.equal((await q("select has_function_privilege('authenticated','public.terbitkan_tagihan_berkala_paket(uuid)','execute') bisa")).rows[0].bisa,false);
  // Hanya uji rumus internal untuk bulan kedua, tanpa memberi izin aplikasi.
  await q('select terbitkan_tagihan_berkala_paket($1)',[registrasi]);
  const snapshot=(await q('select rincian_biaya from pendaftaran where id=$1',[registrasi])).rows[0].rincian_biaya;
  assert.equal(snapshot.prodi_tarif_kip,'SI');
  assert.equal(snapshot.gelombang_id,paket.gelombang_id);
  assert.equal(snapshot.paket_id,paket.id);
  assert.equal(snapshot.biaya_daftar,0);
  const history=(await q("select catatan from riwayat_pendaftaran where pendaftaran_id=$1 and catatan like '%Verifikasi subsidi dinamis'",[registrasi])).rows;
  assert.equal(history[0].catatan,`Tarif setelah verifikasi KIP: Rp${spp.toLocaleString('id-ID')}/bulan. Verifikasi subsidi dinamis`);
  const tagihan=(await q("select jenis,urutan,nominal::int,rincian from tagihan where pendaftaran_id=$1 and aktif order by urutan",[registrasi])).rows;
  assert.deepEqual(tagihan.map(t=>[t.jenis,t.urutan,t.nominal,t.rincian.filter(x=>x.nominal>0).map(x=>x.kode)]),
    [['kuliah_pertama',1,pertama,['kemahasiswaan','berkala_1']],['berkala',2,spp,['berkala_2']]]);
  await db.exec('rollback to tarif_dinamis');
 }
 console.log('PASS subsidi KIP dinamis, pratinjau Admin, tarif versi arsip, kemahasiswaan sekali dan SPP bulan 1–2');
 await tetapkan();
 await db.exec('reset role');
 assert.deepEqual((await q(`select b.kode_prodi,t.status,t.nominal::int from pendaftaran p join paket_biaya_pmb b on p.paket_biaya_id=b.id
  join tagihan t on t.pendaftaran_id=p.id where p.id=$1 and t.jenis='kuliah_pertama'`,[registrasi])).rows,
  [{kode_prodi:'SI',status:'lunas',nominal:0}]);
 await db.exec('rollback to uji_paket');
 console.log('PASS paket SI/TK, MR tutup, validasi terbit, registrasi Rp0, subsidi dan Mandiri normal');
}
