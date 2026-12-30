import assert from 'node:assert/strict';

// Dipanggil dari check-seleksi-kip.mjs setelah penetapan pada prodi kedua (SI).
export async function ujiTinjauanKip({db,q,masuk,admin,pemilik,registrasi,nomor,siap,ekspor,filterProdi,terimaKip,cekVoucher,kuotaSi}){
 const tinjau=(web,rev=siap.revisi)=>q('select public.tinjau_penetapan_kip_pmb($1,$2,$3,$4,$5,$6)',
  [registrasi,rev,nomor,['IF','SI'],web,'SI']);
 async function ditolak(aksi,pesan){
  await db.exec('savepoint cek_tinjauan_kip');
  await assert.rejects(aksi(),pesan);
  await db.exec('rollback to cek_tinjauan_kip; release savepoint cek_tinjauan_kip');
 }
 await db.exec('savepoint sebelum_tinjauan_kip');
 await ekspor('IF','Teknik Komputer');
 await ditolak(()=>terimaKip(siap.revisi),/Tinjau ulang/);
 await ditolak(()=>q("select public.proses_pendaftaran($1,'diterima','Penerimaan umum')",[registrasi]),/Tinjau ulang/);
 await ditolak(()=>tinjau(['IF','TK']),/tetap tercantum/);
 await ekspor('SI','Teknik Komputer');
 await masuk(pemilik);
 await ditolak(()=>tinjau(['SI','TK']),/hanya untuk Admin/);
 await masuk(admin);
 await ditolak(()=>tinjau(['IF','TK']),/Data prodi berubah/);
 await tinjau(['SI','TK']);
 const cocok=(await filterProdi('cocok')).pmb[0];
 assert.deepEqual([cocok.kode_prodi,cocok.kode_prodi_2,cocok.prodi_dicalonkan],['SI','TK','SI']);
 assert.notEqual(cocok.revisi,siap.revisi);
 await ditolak(()=>terimaKip(siap.revisi),/Penetapan KIP berubah/);
 await terimaKip(cocok.revisi);
 assert.equal((await kuotaSi()).ditetapkan,1);
 await db.exec('reset role');
 await cekVoucher();
 await q("update pendaftaran set nama='Nama terkoreksi' where id=$1",[registrasi]);
 for (const perubahan of ["kode_prodi='TK'","paket_biaya_id=null","rincian_biaya='{}'","hasil_pembiayaan='tidak_lolos'"]){
  await ditolak(()=>q('update pendaftaran set '+perubahan+' where id=$1',[registrasi]),/terkunci/);
 }
 await cekVoucher();
 await db.exec('rollback to sebelum_tinjauan_kip; release savepoint sebelum_tinjauan_kip');
 console.log('PASS tinjauan Admin atas pilihan Web KIP, pengaman biaya, penetapan pilihan kedua, dan koreksi identitas');
}
