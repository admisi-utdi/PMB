const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ts=require('typescript');

// SMTP dan proses Node asli tidak diberikan pada modul yang diuji.
const site='https://pmb.example.invalid';
const env={NEXT_PUBLIC_SITE_URL:site,PMB_SMTP_HOST:'mail.invalid',PMB_SMTP_PORT:'465',PMB_SMTP_USER:'uji',PMB_SMTP_APP_PASSWORD:'simulasi'};
const dikirim=[];
const nodemailer={createTransport:()=>({sendMail:async m=>dikirim.push(m)})};
const modul={'server-only':{},nodemailer};
function baca(file){
 const m={exports:{}};
 const js=ts.transpileModule(fs.readFileSync(`src/lib/${file}.ts`,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
 vm.runInNewContext(js,{module:m,exports:m.exports,URL,process:{env},require:k=>{assert(Object.hasOwn(modul,k),k);return modul[k]}});
 return m.exports;
}
modul['./email-layout']=baca('server/email-layout');
modul['../panduan-kip']=baca('panduan-kip');
const otp=baca('server/email-verifikasi');
const reset=baca('server/email-reset-sandi');
const terima=baca('server/email-penerimaan');
const daftarKip=baca('server/email-daftar-kip');
const notif=baca('server/email-notifikasi');
const rpl=baca('server/email-rpl');
const pemohon={id:'simulasi',email:'mahasiswa@example.invalid',nama:'Ayu Pratama',nomor:'UJI-001'};
const prodi='S1 Informatika';
const daftar={...pemohon,jenis:'pendaftaran',prodi,biayaDaftar:100000};
const panduan={...pemohon,panduan:{tautan:null,dicalonkan:false,syarat:[
 {jenis:'kip_pasca_kk',nama:'Kartu Keluarga',wajib:true},
 {jenis:'kip_pasca_ijazah_skl',nama:'Ijazah atau SKL',wajib:true},
 {jenis:'kip_pasca_prestasi',nama:'Sertifikat prestasi',wajib:false},
]}};
const reguler={...pemohon,prodi,url:site+'/calon/status'};
const penerimaKip={...reguler,kip:true,url:site+'/calon/pendaftaran'};
const perbaikan={...pemohon,jenis:'koreksi_kip',berkas:'Kartu Keluarga',jenisBerkas:'kip_pasca_kk',catatan:'Bagian bawah dokumen terpotong. Mohon pindai ulang seluruh halaman agar semua baris terbaca.'};
const registrasi={...perbaikan,jenis:'koreksi_tahap3',jenisBerkas:'surat_bebas_narkoba',berkas:'Surat Keterangan Bebas Narkoba',catatan:'Tanggal penerbitan surat kurang jelas. Mohon unggah kembali surat yang lebih mudah dibaca.'};
const urlReset=site+'/atur-ulang-sandi#simulasi';
const contoh=[
 ['Verifikasi akun',otp.buatPesanVerifikasi('01234567',site)],
 ['Pendaftaran',notif.buatPesanNotifikasi(daftar)],
 ['Pendaftaran KIP',daftarKip.buatPesanKip(panduan)],
 ['Diterima',terima.buatPesanPenerimaan(reguler)],
 ['Diterima melalui KIP',terima.buatPesanPenerimaan(penerimaKip)],
 ['Perbaikan KIP',notif.buatPesanNotifikasi(perbaikan)],
 ['Perbaikan registrasi',notif.buatPesanNotifikasi(registrasi)],
 ['NIM aktif',notif.buatPesanNimAktif()],
 ['Reset dari Admisi',reset.buatPesanResetSandi(urlReset,pemohon.nama)],
 ['Lupa kata sandi',reset.buatPesanResetSandi(urlReset)],
 ['RPL · Jadwal wawancara (nonaktif)',rpl.buatContohEmailRpl({...daftar,jenis:'wawancara',jadwal:new Date('2027-06-02T03:00:00.000Z')})],
 ['RPL · Perbaikan berkas (nonaktif)',rpl.buatContohEmailRpl({...daftar,jenis:'perbaikan',berkas:'Transkrip nilai',catatan:'Mohon lengkapi halaman kedua agar semua nilai terbaca.'})],
 ['RPL · Hasil penyetaraan (nonaktif)',rpl.buatContohEmailRpl({...daftar,jenis:'hasil',diteruskanAdmisi:true})],
 ['RPL · Perbaikan berkas',notif.buatPesanNotifikasi({...pemohon,jenis:'perbaikan_berkas'})],
 ['RPL · Hasil asesmen',notif.buatPesanNotifikasi({...pemohon,jenis:'hasil_asesmen'})],
 ['RPL · Tagihan registrasi',notif.buatPesanNotifikasi({...pemohon,jenis:'tagihan_registrasi'})],
];

function periksaTemplat(){
 const auth=(html)=>html.replaceAll(site,'{{ .SiteURL }}')+'\n';
 const konfirmasi=auth(otp.buatEmailVerifikasi('{{ .Token }}',site));
 const pemulihan=auth(reset.buatPesanResetSandi(urlReset).html.replace(urlReset,'{{ .ConfirmationURL }}'));
 for(const [file,html] of [['emails/konfirmasi-akun.html',konfirmasi],['supabase/email/konfirmasi-akun.html',konfirmasi],['emails/pemulihan-sandi.html',pemulihan]]){
  if(process.argv.includes('--sinkronkan-templat'))fs.writeFileSync(file,html);
  assert.equal(fs.readFileSync(file,'utf8').replace(/\r\n/g,'\n'),html,'Perbarui '+file+' dengan --sinkronkan-templat');
  assert(!html.includes('example.invalid')&&!html.includes('simulasi'));
 }
 assert(konfirmasi.includes('{{ .Token }}')&&pemulihan.includes('href="{{ .ConfirmationURL }}"'));
}

function buatContoh(file){
 const logo=fs.readFileSync('src/app/api/logo-utdi-1b/route.ts','utf8').match(/const png="([^"]+)"/)[1];
 const isi=contoh.map(([nama,pesan],i)=>{
  const email=pesan.html.split(/<body[^>]*>/)[1].split('</body>')[0]
   .replaceAll(site+'/api/logo-utdi-1b','data:image/png;base64,'+logo)
   .replace(/href="[^"]+"/g,'aria-disabled="true"');
  return `<section id="contoh-${i}"><h2>${i+1}. ${nama}</h2><p class="subject">${pesan.subject}</p>${email}<a href="#awal">Kembali ke daftar ↑</a></section>`;
 }).join('\n');
 const nav=contoh.map(([nama],i)=>`<a href="#contoh-${i}">${i+1}. ${nama}</a>`).join('');
 fs.mkdirSync(path.dirname(file),{recursive:true});
 fs.writeFileSync(file,`<!doctype html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Contoh email PMB UTDI</title><style>
 body{margin:auto;max-width:680px;font:15px/1.55 Arial,Helvetica,sans-serif;color:#24394f;background:#f1f5f9}
 header{padding:30px 16px 18px}h1,h2{color:#142b49;margin:0}header p{margin:8px 0 18px}
 nav{display:flex;flex-wrap:wrap;gap:7px}a{color:#174992}nav a{padding:5px 10px;background:white;border:1px solid #c8dced;border-radius:6px;text-decoration:none}
 section{padding:20px 0;border-top:1px solid #c8dced}section>h2,section>a,.subject{margin:0 16px}.subject{margin-top:4px;color:#405b78;font-size:14px}
 @media print{header,section>a{display:none}section{break-before:page;border:0}section:first-of-type{break-before:auto}body{print-color-adjust:exact}}
 </style></head><body id="awal"><header><h1>Contoh email PMB UTDI</h1><p>Simulasi dengan data fiktif. Tombol dalam email dinonaktifkan.</p><nav>${nav}</nav></header>${isi}</body></html>`);
}

(async()=>{
 const [awal,akhir]=[contoh[0][1].html.split('<p style="margin:0 0 8px')[0],contoh[0][1].html.split('border-top:1px solid #d5e0eb')[1]];
 assert(awal.includes('PENERIMAAN MAHASISWA BARU')&&akhir.includes('admisi@utdi.ac.id'));
 for(const [nama,p] of contoh){
  assert(p.html.startsWith(awal)&&p.html.endsWith(akhir),nama);
  assert(p.subject&&p.text.includes('Admisi Universitas Teknologi Digital Indonesia')&&p.text.includes('admisi@utdi.ac.id'));
  assert(p.html.includes('<h1')&&p.html.length<50000);
 }
 assert(otp.buatEmailVerifikasi('01234567',site)===contoh[0][1].html);
 for(const key of ['text','html']){
  for(const s of ['KIP Kuliah (100%)','LUNAS','Rp0',prodi])assert(contoh[4][1][key].includes(s));
  assert(!/voucher|ikuti petunjuk Keuangan/i.test(contoh[4][1][key]));
  assert(contoh[3][1][key].includes('Pembayaran'));
  assert(contoh[1][1][key].includes('Rp100.000')&&contoh[1][1][key].includes('/calon/tagihan'));
  assert(notif.buatPesanNotifikasi({...daftar,biayaDaftar:0})[key].includes('Rp0'));
  const biayaBelumAda=notif.buatPesanNotifikasi({...daftar,biayaDaftar:null})[key];
  assert(biayaBelumAda.includes('Beranda')&&!biayaBelumAda.includes('Rp0'));
  assert(contoh[5][1][key].includes('/calon/pendaftaran#kip_pasca_kk')&&contoh[5][1][key].includes(perbaikan.catatan));
  assert(contoh[6][1][key].includes('/calon/registrasi#tahap3-surat_bebas_narkoba')&&contoh[6][1][key].includes(registrasi.catatan));
  assert(contoh[7][1][key].includes('/calon/nim')&&contoh[7][1][key].includes('sudah aktif'));
  assert.match(contoh[10][1][key],/10[.:]00 WIB/);
  assert(contoh[11][1][key].includes('Transkrip nilai')&&contoh[12][1][key].includes('persetujuan'));
  const jahat=notif.buatPesanNotifikasi({...perbaikan,nama:'<script>alert(1)</script>',catatan:'<a href="https://asing.invalid">tautan</a>',jenisBerkas:'kk uji#contoh'});
  assert(!jahat[key].includes('asing.invalid')&&jahat[key].includes('kk%20uji%23contoh'));
  assert(!jahat.html.includes('<script>'));
 }
 assert.throws(()=>reset.buatPesanResetSandi('javascript:alert(1)'));
 assert.throws(()=>notif.buatPesanNotifikasi({...daftar,biayaDaftar:-1}));
 assert.throws(()=>rpl.buatContohEmailRpl({...daftar,jenis:'hasil',diteruskanAdmisi:false}),/belum diteruskan/);
 assert.equal(dikirim.length,0);
 await notif.kirimPesanNotifikasi(perbaikan);
 await notif.kirimPesanNotifikasi(perbaikan);
 await notif.kirimPesanNotifikasi(daftar);
 await terima.kirimEmailPenerimaan(penerimaKip);
 await reset.kirimEmailResetSandi({...pemohon,url:urlReset});
 assert.equal(dikirim.length,5);
 for(const item of dikirim)assert(item.to.address===pemohon.email&&item.html&&item.text&&item.subject);
 assert.equal(dikirim[0].messageId,dikirim[1].messageId);
 assert.notEqual(dikirim[0].messageId,dikirim[2].messageId);
 periksaTemplat();
 if(process.argv.includes('--contoh'))buatContoh(process.argv[process.argv.indexOf('--contoh')+1]);
 console.log('PASS '+contoh.length+' email PMB, tampilan seragam, HTML/teks, tautan, SMTP simulasi, dan templat Supabase.');
})().catch(err=>{console.error(err);process.exitCode=1});
