import 'server-only';
import sharp from 'sharp';
import {PDFDocument,PDFName,PDFDict,PDFArray,PDFRef} from 'pdf-lib';
const dilarang=new Set(['JS','JavaScript','OpenAction','AA','EmbeddedFiles','EF','Launch','XFA','RichMedia','RichMediaContent','SubmitForm','ImportData','GoToR','GoToE']);
export const ekstensiBerkas:Record<string,string>={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png'};
export function cocokIsi(bytes:Uint8Array,mime:string){
 if(mime==='application/pdf')return Buffer.from(bytes.subarray(0,5)).toString()==='%PDF-';
 if(mime==='image/jpeg')return bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff;
 if(mime==='image/png')return Buffer.from(bytes.subarray(0,8)).equals(Buffer.from([137,80,78,71,13,10,26,10]));
 return false;
}

export function pesanBerkasTidakValid(error:unknown,mime:string){
 const detail=error instanceof Error?`${error.name} ${error.message}`:'';
 if(/encrypted|enkripsi/i.test(detail))return 'PDF masih terenkripsi. Simpan ulang sebagai PDF tanpa kata sandi, lalu unggah kembali.';
 if(error instanceof Error&&/^PDF (tidak valid|harus memuat|memuat skrip)|^Struktur PDF/.test(error.message))return error.message;
 if(error instanceof Error&&error.message==='Isi berkas tidak cocok.')return 'Isi file tidak sesuai dengan format yang dipilih. Pilih PDF atau gambar asli yang valid.';
 if(error instanceof Error&&error.message==='Ukuran dokumen tidak valid.')return 'Berkas kosong atau melebihi batas 6 MB.';
 return mime==='application/pdf'?'PDF tidak dapat dibaca. Pastikan file utuh, tanpa kata sandi, skrip, atau lampiran.':'Gambar tidak dapat dibaca. Gunakan JPG atau PNG yang valid.';
}
export async function periksaBerkas(bytes:Uint8Array,mime:string){
 if(!bytes.length||bytes.length>6291456)throw Error('Ukuran dokumen tidak valid.');
 if(mime==='application/pdf'){
  if(!cocokIsi(bytes,mime))throw Error('PDF tidak valid.');
  const pdf=await PDFDocument.load(bytes,{ignoreEncryption:false,throwOnInvalidObject:true});
  if(pdf.getPageCount()<1||pdf.getPageCount()>200)throw Error('PDF harus memuat 1 sampai 200 halaman.');
  const seen=new Set<unknown>();
  function inspect(obj:unknown,depth=0){
   if(depth>100)throw Error('Struktur PDF terlalu kompleks.');
   if(obj instanceof PDFRef){const val=pdf.context.lookup(obj);if(seen.has(val))return;seen.add(val);inspect(val,depth+1)}
   else if(obj instanceof PDFDict){for(const [k,v] of obj.entries()){if(dilarang.has(k.decodeText())||v instanceof PDFName&&dilarang.has(v.decodeText()))throw Error('PDF memuat skrip, aksi, atau lampiran yang tidak diizinkan.');inspect(v,depth+1)}}
   else if(obj instanceof PDFArray)for(const v of obj.asArray())inspect(v,depth+1);
  }
  for(const [,obj]of pdf.context.enumerateIndirectObjects())inspect(obj);
  // Do not rewrite signed PDFs: validate structural content, retain document signatures.
  return bytes;
 }
 if(!['image/jpeg','image/png'].includes(mime))throw Error('Format tidak diizinkan.');
 const image=sharp(bytes,{limitInputPixels:25000000,failOn:'warning'}).rotate();
 return new Uint8Array(await (mime==='image/png'?image.png():image.jpeg({quality:92})).toBuffer());
}
