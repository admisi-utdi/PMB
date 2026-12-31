import {strToU8,zipSync} from 'fflate';

export type LampiranVervalKip={
  id:string|null;nomor:string|null;nama:string;nisn:string|null;prodi:string|null;jenjang:string|null;
  akreditasi:'A'|'B'|'C'|null;status:'Ya'|'Tidak';keterangan:string;
};

const xml=(value:unknown)=>String(value??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'')
  .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const huruf=(index:number)=>String.fromCharCode(65+index);
const sel=(isi:unknown,baris:number,kolom:number,gaya=0)=>`<c r="${huruf(kolom)}${baris}" t="inlineStr" s="${gaya}"><is><t xml:space="preserve">${xml(isi)}</t></is></c>`;
const baris=(index:number,nilai:unknown[],gaya=0)=>`<row r="${index}">${nilai.map((isi,i)=>sel(isi,index,i,gaya)).join('')}</row>`;

export function xlsxLampiranKip(data:LampiranVervalKip[],tahun:number,jenis:'reguler'|'aspirasi'){
  const judul='LAMPIRAN BERITA ACARA VERIFIKASI DAN VALIDASI CALON PENERIMA KIP KULIAH';
  const kolom=['No','Nama Mahasiswa','NISN','Nama Prodi','Jenjang','Akreditasi Prodi','Status Lolos Verval','Keterangan (jika tidak lolos verval)'];
  const isi=data.map((calon,i)=>baris(i+5,[i+1,calon.nama,calon.nisn,calon.prodi,calon.jenjang,
    calon.akreditasi,calon.status,calon.keterangan],i%2?2:0)).join('');
  const akhir=Math.max(5,data.length+4);
  const sheet=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetViews><sheetView workbookViewId="0"><pane ySplit="4" topLeftCell="A5" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
<cols><col min="1" max="1" width="6" customWidth="1"/><col min="2" max="2" width="30" customWidth="1"/>
<col min="3" max="3" width="16" customWidth="1"/><col min="4" max="4" width="28" customWidth="1"/>
<col min="5" max="5" width="14" customWidth="1"/><col min="6" max="6" width="18" customWidth="1"/>
<col min="7" max="7" width="23" customWidth="1"/><col min="8" max="8" width="44" customWidth="1"/></cols>
<sheetData>${baris(1,[judul],3)}${baris(2,[`UNIVERSITAS TEKNOLOGI DIGITAL INDONESIA · TA ${tahun}/${tahun+1} · KIP ${jenis.toUpperCase()}`],3)}
${baris(4,kolom,1)}${isi}</sheetData>
<mergeCells count="2"><mergeCell ref="A1:H1"/><mergeCell ref="A2:H2"/></mergeCells>
<autoFilter ref="A4:H${akhir}"/></worksheet>`;
  const styles=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts>
<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1C3A5B"/><bgColor indexed="64"/></patternFill></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const berkas={
    '[Content_Types].xml':`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    '_rels/.rels':`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml':`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Lampiran Verval" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    'xl/_rels/workbook.xml.rels':`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
    'xl/worksheets/sheet1.xml':sheet,
    'xl/styles.xml':styles,
  };
  return zipSync(Object.fromEntries(Object.entries(berkas).map(([nama,isi])=>[nama,strToU8(isi)])),{level:6});
}

