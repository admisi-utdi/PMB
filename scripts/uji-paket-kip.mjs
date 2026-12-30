import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

export async function ujiPaketKip({db,q,masuk,admin,registrasi,versi,matriks,tetapkan,kelompok}){
 await db.exec('savepoint uji_paket;reset role');
 // Gunakan rumus produksi untuk menguji tagihan pertama yang sebenarnya.
 await db.exec(`create function public.gelombang_aktif_pmb(uuid) returns uuid language sql as
  'select id from public.gelombang_pmb where konfigurasi_id=$1 limit 1';
  drop function public.hitung_paket_biaya_pmb(uuid,integer);`);
 await db.exec(matriks.slice(matriks.indexOf('CREATE OR REPLACE FUNCTION public.matriks_pilihan_pmb('),
  matriks.indexOf('CREATE OR REPLACE FUNCTION public.terbitkan_tagihan_berkala_paket(')));
 await q(`insert into paket_biaya_pmb(konfigurasi_id,kode_prodi,nama,kelompok,program,hasil,jalur,pembayar,
  biaya_berkala,ipi,tunggu_hasil,aktif)
  select $1,kode,'KIP','kip','KIP',h,'non_rpl',case when h='lolos' then 'program' else 'calon' end,
   case when h='tidak_lolos' then 500000 else 0 end,case when h='tidak_lolos' then 1000000 else 0 end,
   h='menunggu',h='menunggu' and kode<>'MR'
  from unnest(array['SI','TK','MR']) kode cross join unnest(array['menunggu','lolos','tidak_lolos']) h`,[versi]);
 await db.exec(readFileSync('supabase/migrations/20261230120004_kelengkapan_paket_kip.sql','utf8'));
 assert.deepEqual((await q(`select kode_prodi,count(*) filter(where aktif)::int n from paket_biaya_pmb
   where kode_prodi in ('SI','TK','MR') group by 1 order by 1`)).rows.map(r=>r.n),[0,3,3]);
 await db.exec("update konfigurasi_pmb set status='rancangan' where status='terbit'");
 await db.exec("savepoint penerbitan; update paket_biaya_pmb set aktif=false where kode_prodi='TK' and hasil='lolos'");
 const terbit=()=>q("update konfigurasi_pmb set status='terbit' where id=$1",[versi]);
 await assert.rejects(terbit(),/TK.*Lolos/);
 await db.exec("rollback to penerbitan; update paket_biaya_pmb set aktif=false where kode_prodi='SI' and hasil='tidak_lolos'");
 await assert.rejects(terbit(),/SI.*Tidak lolos/);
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
  await masuk(admin);
  await q("select tetapkan_hasil_paket($1,'tidak_lolos',null,'Uji seleksi')",[registrasi]);
  await db.exec('savepoint tarif');
  await q("select verifikasi_tarif_kip($1,'subsidi','Uji subsidi')",[registrasi]);
  assert.equal((await kelompok()).pmb[0].verifikasi_tarif_kip,'subsidi');
  if(kode==='SI'){
   await db.exec('rollback to tarif');
   await q("select verifikasi_tarif_kip($1,'normal','Uji Mandiri')",[registrasi]);
   assert.equal((await kelompok()).pmb[0].verifikasi_tarif_kip,'normal');
  }
  await db.exec('rollback to prodi');
 }
 await tetapkan();
 await db.exec('reset role');
 assert.deepEqual((await q(`select b.kode_prodi,t.status,t.nominal::int from pendaftaran p join paket_biaya_pmb b on p.paket_biaya_id=b.id
  join tagihan t on t.pendaftaran_id=p.id where p.id=$1 and t.jenis='kuliah_pertama'`,[registrasi])).rows,
  [{kode_prodi:'SI',status:'lunas',nominal:0}]);
 await db.exec('rollback to uji_paket');
 console.log('PASS paket SI/TK, MR tutup, validasi terbit, registrasi Rp0, subsidi dan Mandiri normal');
}
