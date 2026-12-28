import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';
const db=new PGlite(),q=(s,p=[])=>db.query(s,p),file=p=>readFileSync(p,'utf8');
try{
 await db.exec(`create role anon;create role authenticated;create schema pmb_private;
 create function public.admin_pmb() returns boolean language sql stable as $$select coalesce(current_setting('test.admin',true),'on')='on'$$;
 create function public.petugas_pmb() returns boolean language sql stable as $$select public.admin_pmb()$$;`);
 await db.exec(file('scripts/fixtures/paket-matriks-schema.sql'));
 await db.exec(`create function public.gelombang_aktif_pmb(k uuid) returns uuid language sql stable as $$select id from public.gelombang_pmb where konfigurasi_id=k and aktif order by mulai limit 1$$;`);
 await db.exec(file('supabase/migrations/20261228150000_paket_dari_matriks.sql'));
 const k=(await q("insert into konfigurasi_pmb(nama,tahun_akademik_mulai) values('Simulasi',2027) returning id")).rows[0].id;
 const g=(await q("insert into gelombang_pmb(konfigurasi_id,nama,mulai,selesai) values($1,'Gel 1','2020-01-01','2099-01-01') returning id",[k])).rows[0].id;
 const g2=(await q("insert into gelombang_pmb(konfigurasi_id,nama,mulai,selesai) values($1,'Gel 2','2100-01-01','2100-12-31') returning id",[k])).rows[0].id;
 await q("insert into program_studi(kode,nama,jenjang) values('IF','Informatika','S1'),('MR','Manajemen Ritel','S1'),('MTI','Teknologi Informasi','S2')");
 await q("insert into pengaturan_prodi(konfigurasi_id,kode_prodi,ipi,kemahasiswaan,spp_tetap,biaya_daftar) values($1,'IF',6000000,1000000,1200000,100000),($1,'MTI',0,500000,0,100000)",[k]);
 const make=(extra={})=>({id:'',konfigurasi_id:k,gelombang_id:g,kode_prodi:'MR',nama:'Paket simulasi',kelompok:'mandiri',program:'',hasil:'langsung',jalur:'non_rpl',kategori_rpl:null,kelas:'reguler',cara_kuliah:'tatap_muka',sumber_pembiayaan:'Mandiri',pembayar:'calon',biaya_daftar:100000,ipi:0,kemahasiswaan:200000,anvullen_per_sks:0,biaya_berkala:600000,satuan_berkala:'bulan',bulan_awal:3,ipi_saat_daftar:false,tunggu_hasil:false,syarat:'',aktif:true,...extra});
 const key=p=>[p.kode_prodi,p.jalur,p.kode_prodi==='MTI'?'-':p.kelas,p.kelompok==='kip'?'kip':p.kelompok==='kerjasama'?'kerjasama':'mandiri',p.kategori_rpl??'-',p.kelompok==='kip'?'hasil':({bulan:'bulanan',semester:'semesteran',sekali:'lunas'})[p.satuan_berkala]].join('|');
 const save=async p=>(await q('select simpan_paket_biaya_pmb($1) id',[{...p,kunci_matriks:key(p)}])).rows[0].id;
 const choose=async p=>q("update gelombang_pmb set kombinasi_diminta=array_append(kombinasi_diminta,$2) where id=$1",[p.gelombang_id,key(p)]);
 const price=async(id,sks=0)=>(await q('select hitung_paket_biaya_pmb($1,$2) h',[id,sks])).rows[0].h;
 const p=make();await assert.rejects(save(p),/belum dicentang/);
 await choose(p);const id=await save(p);assert.equal((await price(id)).tagihan_pertama,2000000);
 await assert.rejects(save(p),/sudah tersedia/);
 assert.equal((await q('select count(*)::int n from paket_biaya_pmb')).rows[0].n,1);
 const before=(await q('select * from paket_biaya_pmb where id=$1',[id])).rows[0];
 await save({...before,sebelum:before,biaya_berkala:650000});
 await assert.rejects(save({...before,sebelum:before,biaya_berkala:700000}),/petugas lain/);
 await assert.rejects(save({...before,kelas:'karyawan'}),/Identitas paket/);
 const semester=make({satuan_berkala:'semester',ipi:1000000,kemahasiswaan:900000});
 await choose(semester);const sid=await save(semester),sq=await price(sid);assert.equal(sq.tagihan_pertama,1600000);assert.equal(sq.kemahasiswaan,0);
 const once=make({satuan_berkala:'sekali',biaya_berkala:12000000});
 await choose(once);const oid=await save(once);assert.equal((await price(oid)).tagihan_pertama,12200000);
 for(const unit of ['bulan','semester','sekali']){
  const rpl=make({kode_prodi:'IF',kelompok:'rpl',jalur:'rpl',kategori_rpl:'eksternal',kelas:'karyawan',satuan_berkala:unit,anvullen_per_sks:25000});
  await choose(rpl);const rid=await save(rpl);assert.equal((await price(rid,10)).tagihan_pertama,450000+600000*(unit==='bulan'?3:1));assert.equal((await price(rid,null)).tagihan_pertama,null);
 }
 const karyawan=make({kelompok:'karyawan',kelas:'karyawan',satuan_berkala:'semester'});
 await choose(karyawan);assert.equal((await price(await save(karyawan))).tagihan_pertama,800000);
 for(const unit of ['bulan','semester','sekali']){
  const s2=make({kode_prodi:'MTI',jalur:'rpl',kelompok:'rpl',kategori_rpl:'internal',satuan_berkala:unit});
  await choose(s2);assert((await price(await save(s2))).tagihan_pertama>0);
 }
 const kip=make({kelompok:'kip',hasil:'menunggu',tunggu_hasil:true,biaya_daftar:0,biaya_berkala:0,kemahasiswaan:0});
 await choose(kip);await save(kip);await save({...kip,hasil:'lolos',tunggu_hasil:false,pembayar:'program'});
 await save({...kip,hasil:'tidak_lolos',tunggu_hasil:false,biaya_berkala:500000});
 const base=make({kode_prodi:'IF',satuan_berkala:'semester'});
 await assert.rejects(save(base),/Tarif Prodi/);
 const rows=(await q('select * from matriks_pilihan_pmb($1)',[g])).rows;
 assert(rows.some(r=>r.paket_id===oid&&r.bayar==='lunas'));
 assert(!((await q('select * from matriks_pilihan_pmb($1)',[g2])).rows.some(r=>r.paket_id===oid)));
 const h=(await q("select pmb_private.hitung_biaya_gelombang($1,'IF',$2) h",[k,g])).rows[0].h;
 assert.equal(h.kemahasiswaan,0);assert.equal(h.potongan_ipi,0);
 await q("update pengaturan_prodi set ipi=0 where kode_prodi='IF'");
 const noIpi=(await q("select pmb_private.hitung_biaya_gelombang($1,'IF',$2) h",[k,g])).rows[0].h;
 assert.equal(noIpi.kemahasiswaan,1000000);assert(noIpi.rincian.find(r=>r.kode==='kemahasiswaan').pertama);
 const app=(await q(`insert into pendaftaran(pengguna_id,konfigurasi_id,kode_prodi,nomor,nama,telepon,asal_sekolah,dasar_seleksi,cara_kuliah,status,rincian_biaya,kelompok_periode_id,paket_biaya_id)
 values(gen_random_uuid(),$1,'MR','UJI','Uji','+628123456789','Sekolah','rapor','tatap_muka','diterima','{}',gen_random_uuid(),$2) returning id`,[k,oid])).rows[0].id;
 await assert.rejects(q('select terbitkan_tagihan_berkala_paket($1)',[app]),/Sekaligus tidak memiliki/);
 await q("update konfigurasi_pmb set status='terbit' where id=$1",[k]);await assert.rejects(save({...before}),/hanya diubah pada rancangan/);
 await db.exec("set test.admin='off'");await assert.rejects(save(p),/Hanya admin/);
 assert.equal((await q("select has_function_privilege('anon','public.simpan_paket_biaya_pmb(jsonb)','execute') ok")).rows[0].ok,false);
 assert.equal((await q("select has_function_privilege('authenticated','pmb_private.simpan_paket_biaya_matriks_internal(jsonb)','execute') ok")).rows[0].ok,false);
 console.log('PASS: matriks -> biaya; tanpa duplikasi; konflik edit; isolasi gelombang; RPL/kelas/S2; bulanan/semesteran/sekaligus; KIP; dana IPI/registrasi; akses rancangan.');
}finally{await db.close()}

