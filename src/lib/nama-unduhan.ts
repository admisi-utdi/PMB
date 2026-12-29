/** Gunakan nama yang diberikan server, termasuk nomor pendaftaran dan revisi. */
export function namaUnduhan(response:Pick<Response,'headers'>,cadangan:string){
 const header=response.headers.get('Content-Disposition')??'';
 const encoded=/filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header)?.[1];
 let nama:string|undefined;
 if(encoded){try{nama=decodeURIComponent(encoded.trim())}catch{/* Gunakan filename biasa atau cadangan. */}}
 nama??=/filename\s*=\s*"([^"]+)"/i.exec(header)?.[1]??/filename\s*=\s*([^;]+)/i.exec(header)?.[1];
 return (nama?.replace(/[\x00-\x1f\x7f/\\]/g,'-').trim()||cadangan);
}
