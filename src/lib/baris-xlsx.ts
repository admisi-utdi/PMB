const xml=(value:unknown)=>String(value??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'')
  .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
// Ketiga ekspor KIP memakai kolom A sampai Z dan menyimpan isi sebagai teks.
const huruf=(index:number)=>String.fromCharCode(65+index);
export const barisXlsx=(nomor:number,nilai:readonly unknown[],gaya=0)=>`<row r="${nomor}">${nilai.map((isi,i)=>
  `<c r="${huruf(i)}${nomor}" t="inlineStr" s="${gaya}"><is><t xml:space="preserve">${xml(isi)}</t></is></c>`).join('')}</row>`;
