import {parse} from 'csv-parse/sync';
import {unzipSync} from 'fflate';
import {DOMParser,type Element} from '@xmldom/xmldom';
import {posix} from 'node:path';

const label = (input: unknown) => typeof input === 'string'
  ? input.trim().toLowerCase().replace(/[._\s]+/g, ' ') : '';
const teks = (input: unknown) => typeof input === 'string' ? input.trim() : null;

function temukanHeader(rows: unknown[][]) {
  return rows.slice(0, 10).findIndex(row => {
    const kolom = row.map(label);
    return kolom.includes('nik') && kolom.some(value => ['no pendaftaran','no pendaftaran kip','nomor pendaftaran kip'].includes(value));
  });
}

function nodeXml(bytes:Uint8Array|undefined):Element {
  if(!bytes)throw Error('Bagian lembar Excel belum tersedia.');
  const xml=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  if(/<!DOCTYPE|<!ENTITY/i.test(xml))throw Error('Format XML tidak didukung.');
  const doc=new DOMParser({onError:()=>{throw Error('XML Excel tidak terbaca.');}}).parseFromString(xml,'application/xml');
  if(!doc.documentElement)throw Error('Bagian Excel tidak terbaca.');
  return doc.documentElement;
}

const elemen=(root:Element,nama:string)=>Array.from(root.getElementsByTagNameNS('*',nama));
const isiTeks=(root:Element)=>elemen(root,'t').filter(node=>node.parentNode?.nodeName!=='rPh').map(node=>node.textContent??'').join('');

function bacaLembarExcel(bytes:Buffer) {
  let ukuran=0, jumlah=0;
  const file=unzipSync(bytes,{filter(info){
    ukuran+=info.originalSize;
    if(++jumlah>200||ukuran>36*1024*1024)throw Error('Isi berkas Excel terlalu besar.');
    return ['xl/workbook.xml','xl/_rels/workbook.xml.rels','xl/sharedStrings.xml'].includes(info.name)||
      /^xl\/worksheets\/[^/]+\.xml$/.test(info.name);
  }});
  const workbook=nodeXml(file['xl/workbook.xml']);
  const firstSheet=elemen(workbook,'sheet')[0];
  const relationId=firstSheet?.getAttribute('r:id');
  const relations=nodeXml(file['xl/_rels/workbook.xml.rels']);
  const target=elemen(relations,'Relationship').find(item=>item.getAttribute('Id')===relationId)?.getAttribute('Target');
  if(!target)throw Error('Lembar Excel tidak ditemukan.');
  const path=posix.normalize(target.startsWith('/')?target.slice(1):'xl/'+target);
  if(!/^xl\/worksheets\/[^/]+\.xml$/.test(path))throw Error('Lokasi lembar Excel tidak valid.');
  const sheet=nodeXml(file[path]);
  const shared=file['xl/sharedStrings.xml']?elemen(nodeXml(file['xl/sharedStrings.xml']),'si').map(isiTeks):[];
  const rows:unknown[][]=[];
  for(const row of elemen(sheet,'row')){
    const index=row.hasAttribute('r')?Number(row.getAttribute('r')):rows.length+1;
    if(!Number.isInteger(index)||index<1||index>5010)throw Error('Ukuran lembar ekspor tidak sesuai.');
    const values:unknown[]=[];
    for(const cell of elemen(row,'c')){
      const address=/^([A-Z]{1,3})[0-9]+$/.exec(cell.getAttribute('r')??'');
      const column=address?[...address[1]].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1:values.length;
      if(column>=150)throw Error('Ukuran lembar ekspor tidak sesuai.');
      if(elemen(cell,'f').length)continue;
      const type=cell.getAttribute('t'), value=elemen(cell,'v')[0]?.textContent;
      if(type==='s')values[column]=value?shared[Number(value)]??null:null;
      else if(type==='inlineStr')values[column]=isiTeks(cell);
      else if((!type||type==='n')&&value&&/^[0-9]+$/.test(value))values[column]=Number(value);
    }
    rows[index-1]=values;
  }
  return Array.from(rows,row=>row??[]);
}

export async function bacaEksporKip(bytes: Buffer, nama: string) {
  let rows: unknown[][] = [];
  if (/\.xlsx$/i.test(nama)) {
    rows = bacaLembarExcel(bytes);
  } else if (/\.csv$/i.test(nama)) {
    const isi = new TextDecoder('utf-8', {fatal: true}).decode(bytes);
    for (const delimiter of [',',';','\t']) {
      try {
        const kandidat: string[][] = parse(isi, {bom:true,delimiter,relax_column_count:true,max_record_size:262144});
        if (temukanHeader(kandidat) >= 0) {rows = kandidat;break;}
      } catch { /* Coba pemisah CSV yang lain. */ }
    }
  } else throw Error('Pilih ekspor KIP dengan format XLSX atau CSV.');

  const index = temukanHeader(rows);
  if (index < 0) throw Error('Kolom NIK dan No. Pendaftaran tidak ditemukan di 10 baris awal.');
  if (rows.length - index - 1 > 5000) throw Error('Maksimal 5.000 baris data per berkas.');
  const header = rows[index].map(label);
  const kolom = (...namaKolom: string[]) => header.findIndex(value => namaKolom.includes(value));
  const nik = kolom('nik'), nomor = kolom('no pendaftaran','no pendaftaran kip','nomor pendaftaran kip');
  if (header.filter(value=>value==='nik').length!==1 ||
      header.filter(value=>['no pendaftaran','no pendaftaran kip','nomor pendaftaran kip'].includes(value)).length!==1) {
    throw Error('Kolom identitas muncul lebih dari satu kali.');
  }
  const namaSiswa = kolom('nama siswa','nama'), nisn = kolom('nisn');
  const kartu = kolom('no kip','nomor kartu kip','no kartu kip');
  const isiKolom = (value:unknown) => typeof value==='number' && Number.isSafeInteger(value) ? String(value) : teks(value);
  const desil = kolom('desil dtsen','desil','desil p3ke'), prodi1 = kolom('pilihan prodi 1'), prodi2 = kolom('pilihan prodi 2');
  const emailKip=kolom('alamat email','email address','email'), tanggalDaftar=kolom('tanggal daftar','tgl daftar');
  function tanggalIso(value:unknown){
    const raw=teks(value);if(!raw)return null;
    const cocok=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw);
    if(!cocok)return null;
    const iso=`${cocok[3]}-${cocok[2].padStart(2,'0')}-${cocok[1].padStart(2,'0')}`;
    const date=new Date(iso+'T00:00:00Z');
    return !Number.isNaN(date.getTime())&&date.toISOString().startsWith(iso)?iso:null;
  }

  // Ekspor Kementerian menulis nomor pendaftaran sebagai lima kelompok digit.
  function nomorPendaftaran(value:unknown){
    const nomor=teks(value);
    return nomor && /^\d{4}\.\d{3}\.\d{5}\.\d{4}\.\d{3}$/.test(nomor)?nomor.replaceAll('.',''):nomor;
  }
  return rows.slice(index+1).flatMap((row,i) => row.some(value=>value!==null&&value!==undefined&&value!=='') ? [{
    baris:i+index+2,
    nik:teks(row[nik]),
    // A numeric Excel cell may already have lost digits. Only accept text for a KIP number.
    nomor_kip:nomorPendaftaran(row[nomor]),
    nama:teks(row[namaSiswa])?.slice(0,150),
    nisn:(typeof row[nisn]==='number'&&Number.isSafeInteger(row[nisn])?String(row[nisn]):teks(row[nisn]))?.slice(0,25),
    kartu_kip:isiKolom(row[kartu])?.slice(0,80),
    desil:isiKolom(row[desil])?.slice(0,80),
    prodi_1:teks(row[prodi1])?.slice(0,150),
    prodi_2:teks(row[prodi2])?.slice(0,150),
    email_kip:teks(row[emailKip])?.slice(0,254)??null,
    tanggal_daftar:tanggalIso(row[tanggalDaftar]),
  }] : []);
}
