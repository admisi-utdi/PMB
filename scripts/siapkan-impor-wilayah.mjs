import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';

// wilayah.id menyatakan data API berasal dari repositori ini. Satu dump jauh
// lebih hemat daripada ribuan permintaan API desa saat impor pertama.
const sumber='https://raw.githubusercontent.com/cahyadsn/wilayah/master/db/wilayah.sql';
const hasil=await fetch(sumber);
if(!hasil.ok)throw Error(`Unduh referensi gagal: HTTP ${hasil.status}`);
const mentah=await hasil.text();
const hash=createHash('sha256').update(mentah).digest('hex');
const baris=[...mentah.matchAll(/\('((?:''|[^'])*)','((?:''|[^'])*)'\)/g)]
  .map(([,kode,nama])=>({kode,nama:nama.replaceAll("''", "'")}));
const unik=new Set(baris.map(x=>x.kode));
if(unik.size!==baris.length)throw Error('Kode wilayah ganda dalam sumber.');
const tingkat=[[],[],[],[]];
for(const row of baris){
  const bagian=row.kode.split('.');
  if(bagian.length<1||bagian.length>4)throw Error(`Kode tidak dikenali: ${row.kode}`);
  if(bagian.length>1&&!unik.has(bagian.slice(0,-1).join('.')))throw Error(`Induk tidak ditemukan: ${row.kode}`);
  if(bagian.length===2){row.provinsi_kode=bagian[0];row.jenis=/^Kota\b/i.test(row.nama)?'kota':'kabupaten'}
  if(bagian.length===3)row.kabupaten_kota_kode=bagian.slice(0,2).join('.');
  if(bagian.length===4){
    row.kecamatan_kode=bagian.slice(0,3).join('.');
    row.jenis=bagian[3][0]==='1'?'kelurahan':bagian[3][0]==='2'?'desa':bagian[3][0]==='3'?'desa_adat':null;
    if(!row.jenis)throw Error(`Jenis desa/kelurahan tidak dikenali: ${row.kode}`);
  }
  tingkat[bagian.length-1].push(row);
}
if(tingkat[0].length!==38||tingkat[3].length<70000)throw Error('Jumlah referensi tidak wajar.');
const out='.qa/impor-wilayah';await mkdir(out,{recursive:true});
const tabel=['wilayah_provinsi','wilayah_kabupaten_kota','wilayah_kecamatan','wilayah_desa_kelurahan'];
const kolom=[['kode','nama'],['kode','provinsi_kode','nama','jenis'],['kode','kabupaten_kota_kode','nama'],['kode','kecamatan_kode','nama','jenis']];
const berkas=[];
for(let i=0;i<4;i++){
  let batch=[],nomor=0,ukuran=2;
  async function simpan(){
    if(!batch.length)return;
    const json=JSON.stringify(batch);
    const columns=kolom[i].join(',');
    const sql=`insert into public.${tabel[i]} (${columns},aktif) select ${columns},false from jsonb_to_recordset($wilayah$${json}$wilayah$::jsonb) as x(${kolom[i].map(c=>`${c} text`).join(',')}) on conflict (kode) do update set ${kolom[i].filter(c=>c!=='kode').map(c=>`${c}=excluded.${c}`).join(',')},aktif=false;`;
    const nama=`${i+1}-${String(++nomor).padStart(3,'0')}.sql`;
    await writeFile(`${out}/${nama}`,sql);berkas.push(nama);batch=[];ukuran=2;
  }
  for(const row of tingkat[i]){batch.push(row);ukuran+=Buffer.byteLength(JSON.stringify(row))+1;if(ukuran>380000)await simpan()}
  await simpan();
}
const metadata={sumber,sha256:hash,jumlah:tingkat.map(x=>x.length),berkas,diambil:new Date().toISOString()};
await writeFile(`${out}/manifest.json`,JSON.stringify(metadata,null,2));
console.log(JSON.stringify(metadata));
