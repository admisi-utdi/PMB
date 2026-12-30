import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PGlite} from '@electric-sql/pglite';

const db=new PGlite();
const q=(sql,args=[])=>db.query(sql,args);
const one=async(sql,args)=>(await q(sql,args)).rows[0];
const migration=name=>readFileSync('supabase/migrations/'+name+'.sql','utf8');
const admin='11111111-1111-4111-8111-111111111111';
const operator='22222222-2222-4222-8222-222222222222';
const subsidi={biaya_daftar:0,biaya_berkala:500000,ipi:0,kemahasiswaan:175000,bulan_awal:1};
const khusus={biaya_daftar:75000,biaya_berkala:625000,ipi:850000,kemahasiswaan:0,bulan_awal:2};
try{
 await db.exec(`create role anon; create role authenticated;
  create schema pmb_private; create schema auth;
  create function auth.uid() returns uuid language sql stable as
   $$select nullif(current_setting('test.uid',true),'')::uuid$$;
  create function public.admin_pmb() returns boolean language sql stable as
   $$select auth.uid()='${admin}'::uuid$$;
  create function public.petugas_pmb() returns boolean language sql stable as
   $$select auth.uid() in ('${admin}'::uuid,'${operator}'::uuid)$$;
  set test.uid='${admin}';`);
 await db.exec(readFileSync('scripts/fixtures/paket-matriks-schema.sql','utf8'));
 await db.exec(`create function public.gelombang_aktif_pmb(uuid) returns uuid language sql stable as
  $$select id from public.gelombang_pmb where konfigurasi_id=$1 and aktif order by mulai limit 1$$`);
 await db.exec(migration('20261228150000_paket_dari_matriks'));
 await db.exec(migration('20261230140002_tarif_kip_serentak'));

 const {id:k}=await one("insert into konfigurasi_pmb(nama,tahun_akademik_mulai) values('Rancangan',2028) returning id");
 const {id:lama}=await one("insert into konfigurasi_pmb(nama,tahun_akademik_mulai,status) values('Lama',2027,'terbit') returning id");
 await q(`insert into program_studi(kode,nama,jenjang) values
  ('IF','Informatika','S1'),('TK','Teknik Komputer','S1'),('MTI','Teknologi Informasi','S2')`);
 await q('insert into pengaturan_prodi(konfigurasi_id,kode_prodi) select $1,kode from program_studi',[k]);
 const gelombang=(await q(`insert into gelombang_pmb(konfigurasi_id,nama,mulai,selesai) values
  ($1,'I','2028-01-01','2028-04-30'),($1,'II','2028-05-01','2028-08-31') returning id`,[k])).rows;
 const {id:g2}=gelombang[1];
 await q("update gelombang_pmb set kombinasi_tutup=array['TK|non_rpl|reguler|kip|-|hasil'] where id=$1",[g2]);
 const matriks=async()=>(await q(`select g.id,m.kode,m.paket_id,m.buka from gelombang_pmb g
  cross join lateral matriks_pilihan_pmb(g.id) m where m.dana='kip' order by g.id,m.kode`)).rows;
 // IF memakai satu paket lintas gelombang, TK punya paket tersendiri untuk setiap gelombang.
 await q(`insert into paket_biaya_pmb(konfigurasi_id,kode_prodi,gelombang_id,nama,kelompok,program,hasil,
   jalur,pembayar,tunggu_hasil,biaya_berkala,ipi,syarat)
  select $1,kode,g,kode||' KIP '||hasil,'kip','KIP',hasil,'non_rpl',
   case when hasil='lolos' then 'program' else 'calon' end,hasil='menunggu',
   case when hasil='tidak_lolos' then 500000 else 0 end,
   case when hasil='tidak_lolos' then 1000000 else 0 end,'Pertahankan syarat'
  from (select 'IF' kode,null::uuid g union all select 'TK',id from gelombang_pmb where konfigurasi_id=$1) p
  cross join unnest(array['menunggu','lolos','tidak_lolos']) hasil`,[k]);
 await q(`insert into paket_biaya_pmb(konfigurasi_id,kode_prodi,nama,kelompok,program,hasil,jalur,kategori_rpl,kelas,aktif) values
  ($1,'IF','Nonaktif','kip','KIP','tidak_lolos','non_rpl',null,'reguler',false),
  ($1,'MTI','S2 terlindungi','kip','KIP','tidak_lolos','non_rpl',null,'reguler',true),
  ($1,'IF','RPL terlindungi','kip','KIP','tidak_lolos','rpl','internal','reguler',true),
  ($1,'IF','Karyawan','kip','KIP','tidak_lolos','non_rpl',null,'karyawan',true),
  ($1,'TK','Mandiri','mandiri','','langsung','non_rpl',null,'reguler',true),
  ($2,'IF','Versi terbit','kip','KIP','tidak_lolos','non_rpl',null,'reguler',true)`,[k,lama]);
 const semua=async()=>(await one('select jsonb_agg(to_jsonb(p) order by id) paket from paket_biaya_pmb p')).paket;
 const snapshot=async(prodi=null)=>(await semua()).filter(p=>p.konfigurasi_id===k && p.aktif &&
  p.kelompok==='kip' && p.program==='KIP' && p.jalur==='non_rpl' && p.kelas==='reguler' &&
  ['menunggu','lolos','tidak_lolos'].includes(p.hasil) && (prodi?p.kode_prodi===prodi:['IF','TK'].includes(p.kode_prodi)));
 async function simpan({prodi=null,tarif=subsidi,sebelum,user=admin}={}){
  const data=sebelum===undefined?await snapshot(prodi):sebelum;
  await db.exec(`set test.uid='${user}';set role authenticated`);
  try{
   return (await one('select public.simpan_tarif_kip_s1($1,$2,$3,$4) jumlah',[k,prodi,tarif,JSON.stringify(data)])).jumlah;
  }finally{await db.exec(`reset role;set test.uid='${admin}'`)}
 }
 async function ditolak(input,alasan){
  const awal=await semua();
  await assert.rejects(simpan(input),alasan);
  assert.deepEqual(await semua(),awal,'Kegagalan harus membatalkan semua perubahan');
 }
 const asli=await semua(),lamaSemua=await snapshot(),pilihan=await matriks();
 assert.equal(lamaSemua.length,9);
 assert.equal(pilihan.length,4);
 assert.equal(pilihan.filter(m=>!m.buka).length,1);
 assert.equal((await one("select has_function_privilege('anon','public.simpan_tarif_kip_s1(uuid,text,jsonb,jsonb)','execute') izin")).izin,false);
 await ditolak({user:operator},/admin/i);
 await ditolak({user:''},/admin|masuk|akses/i);
 await ditolak({prodi:'MTI'},/S1|prodi|program studi/i);
 await ditolak({prodi:'X'},/S1|prodi|program studi/i);
 for(const patch of [{biaya_berkala:0},{biaya_daftar:-1},{bulan_awal:0},{bulan_awal:13},{ipi:1000000},
  {bulan_awal:1.5},{biaya_berkala:'500000'},{kemahasiswaan:null},{biaya_daftar:undefined}]){
  await ditolak({tarif:{...subsidi,...patch}},/tarif|biaya|nominal|bulan|IPI|kemahasiswaan|SPP/i);
 }
 const cek=async(prodi,tarif)=>{
  const aktif=await snapshot(prodi);
  assert.equal(aktif.length,prodi==='IF'?3:6);
  for(const p of aktif){
   const {harga}=await one('select hitung_paket_biaya_pmb($1,null) harga',[p.id]);
   assert.equal(p.biaya_daftar,p.hasil==='menunggu'?tarif.biaya_daftar:0);
   assert.equal(p.pembayar,p.hasil==='lolos'?'program':'calon');
   assert.equal(p.tunggu_hasil,p.hasil==='menunggu');
   assert.equal(p.ipi_saat_daftar,false);
   if(p.hasil!=='tidak_lolos'){
    assert.equal(harga.tagihan_pertama,0);
    continue;
   }
   assert.equal(p.satuan_berkala,'bulan');
   for(const key of ['ipi','kemahasiswaan','biaya_berkala','bulan_awal'])assert.equal(p[key],tarif[key]);
   assert.equal(harga.tagihan_pertama,tarif.ipi+tarif.kemahasiswaan+tarif.biaya_berkala*tarif.bulan_awal);
   assert.equal(harga.rincian.filter(x=>x.kode.startsWith('berkala_')).length,tarif.bulan_awal);
  }
 };
 const tk=await snapshot('TK');
 assert.equal(await simpan({prodi:'TK',tarif:khusus,sebelum:tk.reverse()}),1);
 await cek('TK',khusus);
 assert.deepEqual((await semua()).filter(p=>!tk.some(t=>t.id===p.id)),asli.filter(p=>!tk.some(t=>t.id===p.id)));
 await ditolak({sebelum:lamaSemua},/berubah|muat ulang|konflik/i);
 await ditolak({sebelum:(await snapshot()).slice(1)},/berubah|muat ulang|konflik|lengkap/i);
 const aktifkan=aktif=>q("update paket_biaya_pmb set aktif=$1 where gelombang_id=$2 and hasil='lolos'",[aktif,g2]);
 await aktifkan(false);
 await ditolak({},/lengkap|lolos|aktif|gelombang/i);
 await aktifkan(true);
 await q("update paket_biaya_pmb set aktif=true where nama='Nonaktif'");
 await ditolak({},/ganda|rangkap|lengkap|aktif|gelombang|duplikat/i);
 await q("update paket_biaya_pmb set aktif=false where nama='Nonaktif'");
 assert.equal(await simpan({sebelum:(await snapshot()).reverse()}),2);
 await cek('IF',subsidi);
 await cek('TK',subsidi);
 assert.deepEqual(await matriks(),pilihan,'Menyimpan tarif harus mempertahankan pilihan dan status buka Matriks');
 const akhir=await semua();
 assert.deepEqual(akhir.map(p=>p.id),asli.map(p=>p.id),'Semua ID harus dipertahankan');
 for(const p of asli){
  const sesudah=akhir.find(b=>b.id===p.id);
  if(!lamaSemua.some(b=>b.id===p.id))assert.deepEqual(sesudah,p);
  else for(const key of ['nama','syarat','gelombang_id','kode_prodi','hasil'])assert.equal(sesudah[key],p[key]);
 }
 await q("update konfigurasi_pmb set status='terbit' where id=$1",[k]);
 await ditolak({tarif:khusus},/rancangan/i);
 console.log('PASS tarif KIP serentak: izin, rancangan, konflik, paket hilang/ganda, lingkup S1, tarif khusus, kemahasiswaan + 1 bulan dan pelestarian data lain.');
}finally{await db.close()}
