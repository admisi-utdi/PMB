import {bacaKip,simpanKip,type KipContent} from '@/lib/kip-content';

export function KipAdminFields({value,disabled,onChange}:{value:string;disabled:boolean;onChange:(value:string)=>void}){
 const kip=bacaKip(value);
 const change=(patch:Partial<KipContent>)=>onChange(simpanKip({...kip,...patch}));
 return <div className="v2-form">
  <label>Judul beasiswa<input value={kip.judul} disabled={disabled} onChange={e=>change({judul:e.target.value})}/></label>
  <label>Pengantar<textarea value={kip.pengantar} disabled={disabled} onChange={e=>change({pengantar:e.target.value})}/></label>
  <label>Tentang KIP Kuliah<textarea rows={3} value={kip.tentang} disabled={disabled} onChange={e=>change({tentang:e.target.value})}/></label>
  <label>Persyaratan, satu poin per baris<textarea rows={5} value={kip.syarat.join('\n')} disabled={disabled} onChange={e=>change({syarat:e.target.value.split('\n')})}/></label>
  <label>Manfaat, satu poin per baris<textarea rows={4} value={kip.manfaat.join('\n')} disabled={disabled} onChange={e=>change({manfaat:e.target.value.split('\n')})}/></label>
  <label>Seleksi, satu poin per baris<textarea rows={4} value={kip.seleksi.join('\n')} disabled={disabled} onChange={e=>change({seleksi:e.target.value.split('\n')})}/></label>
  <label>Alur KIP di PMB UTDI, satu langkah per baris<textarea rows={7} value={kip.alur.join('\n')} disabled={disabled} onChange={e=>change({alur:e.target.value.split('\n')})}/></label>
  <label>Berkas wajib, satu poin per baris<textarea rows={8} value={kip.berkasWajib.join('\n')} disabled={disabled} onChange={e=>change({berkasWajib:e.target.value.split('\n')})}/></label>
  <label>Berkas tambahan, satu poin per baris<textarea rows={3} value={kip.berkasTambahan.join('\n')} disabled={disabled} onChange={e=>change({berkasTambahan:e.target.value.split('\n')})}/></label>
  <label>Petunjuk berkas<textarea rows={3} value={kip.petunjukBerkas} disabled={disabled} onChange={e=>change({petunjukBerkas:e.target.value})}/></label>
  <label>Jadwal KIP<textarea rows={3} value={kip.jadwal} disabled={disabled} onChange={e=>change({jadwal:e.target.value})}/></label>
  <label>Tautan portal resmi KIP Kuliah<input type="url" value={kip.tautanResmi} disabled={disabled} onChange={e=>change({tautanResmi:e.target.value})}/></label>
  <label>Catatan<textarea value={kip.catatan} disabled={disabled} onChange={e=>change({catatan:e.target.value})}/></label>
 </div>;
}
