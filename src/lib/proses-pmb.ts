export type TahapProses='semua'|'pemeriksaan'|'pembayaran'|'nim'|'selesai'|'ditolak';
export type KelompokProses='belum'|'selesai'|'ditutup'|'semua';
export function kelompokProses(tahap:TahapProses):KelompokProses{
 return tahap==='selesai'?'selesai':tahap==='ditolak'?'ditutup':'belum';
}
export function tahapProses(calon:{status:string;mundur_pada:string|null},nim:{status_nim:string;diaktivasi_pada:string|null}|undefined,daftarSah:boolean,registrasiSah:boolean):TahapProses{
 if(calon.mundur_pada||calon.status==='ditolak'||nim?.status_nim==='dilepas')return 'ditolak';
 if(nim?.diaktivasi_pada)return 'selesai';
 if(nim)return 'nim';
 if(calon.status==='diterima')return daftarSah&&registrasiSah?'nim':'pembayaran';
 return daftarSah?'pemeriksaan':'pembayaran';
}
