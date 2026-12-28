import 'server-only';
import sharp from 'sharp';
import {PDFDocument,PDFName,PDFDict,PDFArray,PDFRef} from 'pdf-lib';
const dilarang=new Set(['JS','JavaScript','OpenAction','AA','EmbeddedFiles','EF','Launch','XFA','RichMedia','RichMediaContent','SubmitForm','ImportData','GoToR','GoToE']);
export async function periksaBerkas(bytes:Uint8Array,mime:string){
 if(!bytes.length||bytes.length>6291456)throw Error('Ukuran dokumen tidak valid.');
 if(mime==='application/pdf'){
  if(Buffer.from(bytes.subarray(0,5)).toString()!=='%PDF-')throw Error('PDF tidak valid.');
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
