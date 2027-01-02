import sharp from 'sharp';

export type JenisTelegram='akun'|'registrasi'|'rekap';
export type DataTelegram={
 tahun:number|null; waktu:string; nama?:string; wa?:string; nomor?:string; id?:string;
 prodi?:string|{kode:string;nama:string;jenjang:string;aktif:number}[]; jalur?:string; kelas?:string; kip?:boolean;
 nominal?:number; hari?:number; total?:number; target?:number|null;
 angka?:Record<string,[number,number]>; rpl?:Record<string,number>;
};
const fmt=new Intl.DateTimeFormat('id-ID',{dateStyle:'long',timeStyle:'short',timeZone:'Asia/Jakarta'});
const waktu=(d:DataTelegram)=>fmt.format(new Date(d.waktu))+' WIB';
const tahun=(d:DataTelegram)=>d.tahun?d.tahun+'/'+(d.tahun+1):'Belum diatur';
const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
export function samarkan(wa?:string){
 const n=(wa??'').replace(/\D/g,'');
 return n.length>=9?n.slice(0,4)+'-XXXX-'+n.slice(-4):n?'XXXX':'Belum diisi';
}
export function pesanTelegram(j:Exclude<JenisTelegram,'rekap'>,d:DataTelegram){
 const akun=j==='akun';
 const rows: [string,string|number|undefined][] = akun
 ? [['Nama',d.nama],['No. WA',samarkan(d.wa)],['Sekolah','Belum diisi'],['Domisili','Belum diisi'],['Status','Akun terdaftar']]
 : [['No. PMB',d.nomor],['Nama',d.nama],['No. WA',samarkan(d.wa)],['Prodi',String(d.prodi??'')],['Jalur',d.jalur==='rpl'?'RPL':'Non-RPL'],['Kelas',d.kelas],['Skema',d.kip?'KIP':'Non-KIP'],['Nominal',new Intl.NumberFormat('id-ID',{style:'currency',currency:'IDR',maximumFractionDigits:0}).format(d.nominal??0)],['Status',d.kip&&d.nominal===0?'LUNAS · Ditanggung KIP':'LUNAS']];
 return '<b>'+(akun?'👤 AKUN BARU':'💰 REGISTRASI BERHASIL')+'</b>\nPMB UTDI | TA '+tahun(d)+'\n<pre>'+rows.map(([k,v])=>k.padEnd(9)+' : '+escape(String(v||'Belum diisi').slice(0,200))).join('\n')+'</pre>\n'+(akun?'Akun':'Registrasi')+' hari ini: '+d.hari+'\nTotal: '+d.total+'\n'+waktu(d);
}
export function tombolTelegram(j:JenisTelegram,d:DataTelegram,origin:string){
 const path=j==='akun'?'/admin/calon-baru':j==='rekap'?'/admin/dashboard':'/admin/pendaftaran?'+new URLSearchParams({cari:d.nomor??'',detail:d.id??''});
 return {inline_keyboard:[[{text:j==='akun'?'Lihat Data Calon ↗':j==='registrasi'?'Lihat Data Pendaftar ↗':'Buka Dashboard PMB ↗',url:new URL(path,origin).href}]]};
}
export async function gambarTelegram(d:DataTelegram){
 const svg:string[]=[];
 const rect=(x:number,y:number,w:number,h:number,fill:string,r=12)=>svg.push(`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`);
 const tx=(x:number,y:number,s:string|number,size=28,color='#fff',bold=false)=>svg.push(`<text x="${x}" y="${y}" font-family="sans-serif" font-size="${size}" font-weight="${bold?700:400}" fill="${color}">${escape(String(s))}</text>`);
 rect(0,0,1080,1350,'#102844',0);tx(46,62,'UTDI  /  ADMISI',30,'#99d9ff',true);tx(46,137,'Daily Admission Report',57,'white',true);
 tx(46,192,'TA '+tahun(d)+'   ·   Snapshot '+waktu(d),26);
 rect(40,232,1000,330,'#193954');tx(68,281,'Aktivitas PMB',35,'white',true);tx(662,280,'Hari ini',25,'#99d9ff');tx(862,280,'Total TA',25,'#99d9ff');
 for(const [i,k] of ['Akun baru','Pendaftar','Diterima','Registrasi lunas','NIM aktif'].entries()){
  const [hari,total]=d.angka?.[k]??[0,0],y=334+i*48;tx(68,y,k);tx(684,y,hari);tx(885,y,total);
 }
 const n=d.angka?.['NIM aktif']?.[1]??0,t=d.target??0;
 rect(40,585,1000,155,'#193954');tx(68,634,'Capaian target',34,'white',true);
 tx(68,680,t>0?`${n} / ${t} NIM aktif    ·    ${(100*n/t).toFixed(1)}%    ·    Kurang ${Math.max(0,t-n)}`:d.target===0?'Tanpa target':'Belum diatur');
 rect(68,704,940,12,'#35536c',6);if(t&&n)rect(68,704,Math.min(1,n/t)*940,12,'#56dca4',6);
 const ps=Array.isArray(d.prodi)?d.prodi:[],max=Math.max(1,...ps.map(p=>p.aktif)),step=Math.min(45,258/Math.max(1,ps.length));
 rect(40,765,1000,330,'#193954');tx(68,815,'NIM aktif per program studi',34,'white',true);
 ps.forEach((p,i)=>{const y=850+i*step;tx(68,y,p.jenjang+' '+p.nama,Math.min(step*.78,25));rect(565,y-12,345,10,'#35536c',5);if(p.aktif)rect(565,y-12,345*p.aktif/max,10,'#90cfff',5);tx(942,y,p.aktif,24);});
 rect(40,1116,1000,146,'#193954');tx(68,1161,'Antrean RPL',34,'white',true);
 ['Admisi','Pengelola','Kaprodi','Calon'].forEach((k,i)=>{tx(68+i*247,1202,k,24,'#99d9ff');tx(68+i*247,1243,d.rpl?.[k]??0,30,'white',true);});
 tx(46,1317,'PMB UTDI — Admisi & Marketing',24,'#99d9ff');
 return sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350">'+svg.join('')+'</svg>')).png().toBuffer();
}
export function contohTelegram():DataTelegram {
 return {tahun:2027,waktu:'2027-01-02T10:00:00Z',nama:'Calon Contoh',wa:'081200000000',nomor:'CONTOH',prodi:'S1 Informatika',jalur:'non_rpl',kelas:'Pagi',hari:1,total:2,nominal:4500000};
}
