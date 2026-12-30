import 'server-only';

// Semua konten dinamis masuk sebagai teks. Hanya pembuat tata letak yang merangkai HTML.
const aman=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const baris=(s:string)=>aman(s).replace(/\r?\n/g,'<br>');
const kontak='admisi@utdi.ac.id';
const universitas='Universitas Teknologi Digital Indonesia';
const alamat='Jl. Raya Janti No. 143, Banguntapan, Bantul';
const wilayah='Daerah Istimewa Yogyakarta 55198';
const gayaJudul='color:#142b49;font-weight:700;line-height:1.3';
const gayaKecil='margin:0 0 16px;font-size:13px;line-height:1.6;color:#50637a';

type Blok=string
 |{judul:string}
 |{rincian:[string,string][]}
 |{kode:string}
 |{tautan:string;tombol:string}
 |{catatan:string}
 |{daftar:{judul:string;isi:string}[]};
type Konten={site:string;subject:string;kategori:string;judul:string;isi:Blok[]};

function alamatWeb(value:string){
 const url=new URL(value);
 if(!['https:','http:'].includes(url.protocol)||url.username||url.password)throw Error('Tautan email tidak valid.');
 return url;
}
export function situsPmb(){
 return alamatWeb(process.env.NEXT_PUBLIC_SITE_URL??'https://pmb-xi.vercel.app').origin;
}

// Hindari tautan dan markup dari catatan bebas yang bisa diaktifkan klien email.
export function catatanEmail(teks:string){
 const catatan=teks?.trim();
 if(!catatan||/(?:https?:|www\.|\b[a-z0-9-]+\.[a-z]{2,}\b|<[^>]*>|\b(?:data|javascript):)/i.test(catatan)){
  return 'Baca catatan lengkap di akun PMB Anda.';
 }
 return catatan;
}

export function bingkaiEmailPmb(isi:string,site:string){
 const logo=aman(alamatWeb(site).origin)+'/api/logo-utdi-1b';
 return `<!doctype html>
<html lang="id">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>PMB UTDI</title></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#24394f">
 <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="background:#f1f5f9"><tr><td align="center" style="padding:22px 10px">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:560px;table-layout:fixed;text-align:left;border:1px solid #d5e0eb;border-radius:12px;background:#ffffff;border-collapse:separate;overflow:hidden">
   <tr><td style="padding:20px 22px;background:#142b49;color:#ffffff;border-bottom:4px solid #62b3e3">
    <table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr>
     <td width="58" valign="middle"><img src="${logo}" alt="UTDI" width="46" height="46" style="display:block;width:46px;height:46px"></td>
     <td valign="middle" style="font-size:16px;line-height:1.3;font-weight:700;color:#ffffff">${universitas}<br><span style="font-size:11px;font-weight:400;letter-spacing:.06em;color:#dce9f6">PENERIMAAN MAHASISWA BARU</span></td>
    </tr></table>
   </td></tr>
   <tr><td style="padding:25px 22px 10px;font-size:15px;line-height:1.6;overflow-wrap:anywhere;word-break:break-word">${isi}</td></tr>
   <tr><td style="padding:18px 22px;border-top:1px solid #d5e0eb;background:#f7f9fc;font-size:12px;line-height:1.6;color:#50637a">
    <strong style="color:#142b49">Admisi ${universitas}</strong><br>${alamat}<br>${wilayah}<br><a href="mailto:${kontak}" style="color:#174992">${kontak}</a>
   </td></tr>
  </table>
 </td></tr></table>
</body></html>`;
}

function buatBlok(b:Blok){
 if(typeof b==='string')return {text:b,html:`<p style="margin:0 0 16px">${baris(b)}</p>`};
 if('judul' in b)return {text:b.judul,html:`<h2 style="${gayaJudul};margin:22px 0 10px;font-size:17px">${aman(b.judul)}</h2>`};
 if('kode' in b)return {text:b.kode,html:`<p style="margin:0 0 16px;padding:16px 6px;background:#eef5fc;border:1px solid #c8dced;border-radius:8px;text-align:center;font:bold 26px/1.2 monospace;letter-spacing:.1em;color:#142b49">${aman(b.kode)}</p>`};
 if('catatan' in b)return {text:b.catatan,html:`<p style="${gayaKecil}">${baris(b.catatan)}</p>`};
 if('tautan' in b){
  const url=alamatWeb(b.tautan).href;
  return {text:b.tombol+'\n'+url,html:`<p style="margin:20px 0"><a href="${aman(url)}" style="display:inline-block;max-width:100%;box-sizing:border-box;padding:12px 17px;border-radius:7px;background:#1b4d91;color:#ffffff;text-decoration:none;font-size:14px;font-weight:700;line-height:1.5">${aman(b.tombol)}</a></p>`};
 }
 if('daftar' in b)return {
  text:b.daftar.map((v,i)=>`${i+1}. ${v.judul}\n${v.isi}`).join('\n\n'),
  html:`<ol style="padding-left:20px;margin:0 0 16px;font-size:14px">${b.daftar.map(v=>`<li style="margin-bottom:12px"><strong>${aman(v.judul)}</strong><br>${baris(v.isi)}</li>`).join('')}</ol>`,
 };
 return {
  text:b.rincian.map(([k,v])=>`${k} — ${v}`).join('\n'),
  html:`<div style="margin:0 0 16px;padding:10px 16px;border-left:3px solid #3985ba;background:#eff5fb;border-radius:6px">${b.rincian.map(([k,v])=>`<p style="margin:6px 0;font-size:13px;color:#405b78">${aman(k)}<br><strong style="color:#142b49;font-size:15px">${baris(v)}</strong></p>`).join('')}</div>`,
 };
}

export function buatPesanPmb({site,subject,kategori,judul,isi}:Konten){
 const blok=isi.map(buatBlok);
 const html=bingkaiEmailPmb(`
    <p style="margin:0 0 8px;font-size:11px;font-weight:700;letter-spacing:.09em;color:#315a88">${aman(kategori.toUpperCase())}</p>
    <h1 style="${gayaJudul};margin:0 0 14px;font-size:22px">${aman(judul)}</h1>
    ${blok.map(b=>b.html).join('\n    ')}`,site);
 const text=['PMB UTDI · '+kategori,judul,...blok.map(b=>b.text),['Admisi '+universitas,alamat,wilayah,kontak].join('\n')].join('\n\n');
 return {subject:subject.replace(/[\r\n]+/g,' '),html,text};
}
