import 'server-only';
import {adminDb} from './pmb-auth';

export class BatasPermintaan extends Error {status=413;constructor(){super('Data permintaan terlalu besar.')}}
export async function bacaBytes(request:Request,maksimum=65536){
 if(Number(request.headers.get('content-length')??0)>maksimum)throw new BatasPermintaan();
 const reader=request.body?.getReader();if(!reader)return new Uint8Array();
 const chunks:Uint8Array[]=[];let size=0;let expired=false;const timeout=setTimeout(()=>{expired=true;void reader.cancel()},15000);
 try{while(true){const part=await reader.read();if(expired)throw Error('Permintaan kedaluwarsa. Coba lagi.');if(part.done)break;size+=part.value.byteLength;if(size>maksimum){await reader.cancel();throw new BatasPermintaan()}chunks.push(part.value)}}finally{clearTimeout(timeout);reader.releaseLock()}
 const result=new Uint8Array(size);let offset=0;for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length}return result;
}
export async function bacaTeks(request:Request,maksimum=65536){return new TextDecoder().decode(await bacaBytes(request,maksimum))}
export async function bacaJson(request:Request){return JSON.parse(await bacaTeks(request))}
export async function bacaForm(request:Request){const bytes=await bacaBytes(request,7*1024*1024);return new Request(request.url,{method:'POST',headers:request.headers,body:Buffer.from(bytes)}).formData()}
export function insidenKeamanan(kategori:string,actor?:string){const id=crypto.randomUUID();console.warn('PMB_SECURITY',JSON.stringify({id,kategori,actor:actor??null,pada:new Date().toISOString()}));return id}
export function galatPublik(kategori:string){return `Proses belum berhasil. Coba kembali atau hubungi admisi dengan kode ${insidenKeamanan(kategori)}.`}
export class BatasUnggahan extends Error {status=429;constructor(){super('Batas unggahan tercapai. Coba lagi nanti atau hubungi admisi.')}}
export async function kuotaUnggah(actor:string,ukuran:number){
 const {data,error}=await adminDb().rpc('ambil_kuota_unggah_pmb',{p_pengguna:actor,p_ukuran:ukuran});
 if(error||data!==true){insidenKeamanan('upload_quota',actor);throw new BatasUnggahan()}
}

export function gagalAman(error:unknown,kategori:string){
 if(error instanceof BatasPermintaan||error instanceof BatasUnggahan)return Response.json({pesan:error.message},{status:error.status});
 return Response.json({pesan:galatPublik(kategori)},{status:502});
}
