import type {Paket} from '../components/PengaturanPaket';

export function scholarshipPackages(packages:Paket[],wave:string|null){
 if(!wave)return [];
 return packages.filter(p=>p.aktif&&(p.gelombang_id===null||p.gelombang_id===wave)
  &&['langsung','menunggu'].includes(p.hasil)
  &&(p.kelompok==='kip'||/\b(beasiswa|subsidi|kip)\b/i.test(p.sumber_pembiayaan)))
  .sort((a,b)=>Number(b.kelompok==='kip')-Number(a.kelompok==='kip')||a.nama.localeCompare(b.nama,'id'));
}

export function scholarshipOutcomes(packages:Paket[],entry:Paket,wave:string|null){
 if(entry.hasil!=='menunggu'||!entry.program.trim()||!wave)return [];
 const outcomes=packages.filter(p=>p.aktif&&(p.gelombang_id===null||p.gelombang_id===wave)
  &&p.program===entry.program&&p.kode_prodi===entry.kode_prodi&&p.kelompok===entry.kelompok
  &&p.kelas===entry.kelas&&p.cara_kuliah===entry.cara_kuliah&&p.jalur===entry.jalur
  &&p.kategori_rpl===entry.kategori_rpl&&['lolos','tidak_lolos'].includes(p.hasil))
  .sort((a,b)=>Number(a.hasil==='tidak_lolos')-Number(b.hasil==='tidak_lolos')||a.nama.localeCompare(b.nama,'id'));
 // Tarif khusus gelombang lebih diutamakan daripada tarif umum untuk hasil yang sama.
 return outcomes.filter(p=>p.gelombang_id!==null||!outcomes.some(x=>x.hasil===p.hasil&&x.gelombang_id===wave));
}
