import {strToU8,zipSync} from 'fflate';

export type PesertaBulkRekeningKip={
  id:string;nomor:string;nama:string;nim:string;kode_prodi:string;prodi:string;
  jenis_kip:'reguler'|'aspirasi';nik:string|null;tempat_lahir:string|null;
  tanggal_lahir:string|null;nama_ibu:string|null;jenis_kelamin:string|null;
  alamat_tinggal:string|null;provinsi_tinggal:string|null;kabupaten_tinggal:string|null;
  kecamatan_tinggal:string|null;desa_kelurahan_tinggal:string|null;whatsapp:string|null;
  email:string|null;dusun:string|null;rt:string|null;rw:string|null;
  nama_ptki:string;nspts:string;alamat_pts:string;kode_pos:string;
};

export const kolomBulkRekeningKip=[
  'NO','NAMA MAHASISWA','NIK KTP','TEMPAT LAHIR','TANGGAL LAHIR','NAMA IBU KANDUNG',
  'JENIS KELAMIN','ALAMAT','PROVINSI','KABUPATEN/KOTA','KECAMATAN','DESA/KEL',
  'NO. WHATSAPP/HANDPON','NAMA PTKI','NSPTS','ALAMAT PTS','KODE POS','EMAIL ADDRESS',
] as const;

const xml=(value:unknown)=>String(value??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'')
  .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const huruf=(index:number)=>String.fromCharCode(65+index);
const baris=(nomor:number,nilai:readonly unknown[],gaya=0)=>`<row r="${nomor}">${nilai.map((isi,i)=>
  `<c r="${huruf(i)}${nomor}" t="inlineStr" s="${gaya}"><is><t xml:space="preserve">${xml(isi)}</t></is></c>`).join('')}</row>`;
const isi=(value:string|null|undefined)=>value?.trim()??'';
const tanggal=(value:string|null)=>value&&/^\d{4}-\d{2}-\d{2}/.test(value)
  ?`${value.slice(8,10)}/${value.slice(5,7)}/${value.slice(0,4)}`:isi(value);
const alamat=(p:PesertaBulkRekeningKip)=>[
  isi(p.alamat_tinggal),isi(p.dusun)&&`Dusun ${isi(p.dusun)}`,
  isi(p.rt)&&`RT ${isi(p.rt)}`,isi(p.rw)&&`RW ${isi(p.rw)}`,
].filter(Boolean).join(', ');

export function dataBulkRekeningKip(p:PesertaBulkRekeningKip,no:number):string[]{
  return [String(no),p.nama,isi(p.nik),isi(p.tempat_lahir),tanggal(p.tanggal_lahir),
    isi(p.nama_ibu),p.jenis_kelamin==='L'?'Laki-laki':p.jenis_kelamin==='P'?'Perempuan':'',
    alamat(p),isi(p.provinsi_tinggal),isi(p.kabupaten_tinggal),isi(p.kecamatan_tinggal),
    isi(p.desa_kelurahan_tinggal),isi(p.whatsapp),p.nama_ptki,isi(p.nspts),p.alamat_pts,
    p.kode_pos,isi(p.email)];
}

export function kolomKosongBulkRekeningKip(p:PesertaBulkRekeningKip){
  const data=dataBulkRekeningKip(p,1);
  return kolomBulkRekeningKip.filter((_,i)=>i>0&&!data[i]);
}

export function xlsxBulkRekeningKip(peserta:PesertaBulkRekeningKip[]){
  const isi=peserta.map((p,i)=>baris(i+2,dataBulkRekeningKip(p,i+1),i%2?2:0)).join('');
  const akhir=Math.max(2,peserta.length+1);
  const sheet=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols><col min="1" max="1" width="7" customWidth="1"/><col min="2" max="2" width="31" customWidth="1"/>
<col min="3" max="3" width="22" customWidth="1"/><col min="4" max="4" width="23" customWidth="1"/>
<col min="5" max="5" width="18" customWidth="1"/><col min="6" max="6" width="27" customWidth="1"/>
<col min="7" max="7" width="20" customWidth="1"/><col min="8" max="8" width="45" customWidth="1"/>
<col min="9" max="12" width="24" customWidth="1"/><col min="13" max="13" width="25" customWidth="1"/>
<col min="14" max="14" width="44" customWidth="1"/><col min="15" max="15" width="17" customWidth="1"/>
<col min="16" max="16" width="60" customWidth="1"/><col min="17" max="17" width="15" customWidth="1"/>
<col min="18" max="18" width="34" customWidth="1"/></cols>
<sheetData>${baris(1,kolomBulkRekeningKip,1)}${isi}</sheetData>
<autoFilter ref="A1:R${akhir}"/></worksheet>`;
  const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1C3A5B"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const berkas={
    '[Content_Types].xml':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
    '_rels/.rels':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Bulk Rekening KIP" sheetId="1" r:id="rId1"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml':sheet,'xl/styles.xml':styles,
  };
  return zipSync(Object.fromEntries(Object.entries(berkas).map(([nama,teks])=>[nama,strToU8(teks)])),{level:6});
}

