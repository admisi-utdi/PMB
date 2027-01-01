'use client';
import {PemilihWaktu} from '@/components/PemilihWaktu';
import {useOrbitBusy} from '@/components/OrbitDot';
import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {DEFAULT_CMS,normalizeCms,safeCmsImage,safeCmsLink,type Announcement,type CmsContent} from '@/lib/cms-content';
import {bacaKip,simpanKip} from '@/lib/kip-content';
import {KipAdminFields} from '@/components/KipAdminFields';
import {AnnouncementDialog} from '@/components/landing/AnnouncementDialog';
import {ConfirmDialog} from '@/components/ConfirmDialog';
import {pindahTabDenganKeyboard} from '@/lib/tab-keyboard';
import {useSlidingPill} from '@/components/useSlidingPill';

type Row={id:string;status:'rancangan'|'terbit';revisi:number;isi:unknown;terbit_pada:string|null;diperbarui_pada:string};
type Tab='beranda'|'pengumuman'|'prodi'|'jalur'|'kip'|'faq'|'galeri'|'testimoni'|'kontak';
const tabs:[Tab,string][]=[['beranda','Beranda'],['pengumuman','Pengumuman'],['prodi','Program studi'],['jalur','Jalur masuk'],['kip','Informasi KIP'],['faq','FAQ'],['galeri','Galeri'],['testimoni','Testimoni'],['kontak','Kontak']];
const lines=(v:string)=>v.split('\n').map(s=>s.trim()).filter(Boolean),joined=(v:string[])=>v.join('\n');
const when=(v:string|null)=>v?new Intl.DateTimeFormat('id-ID',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Jakarta'}).format(new Date(v)):'Belum terbit';
const uid=()=>crypto.randomUUID();
function Field({label,value,onChange,multi=false,type='text'}:{label:string;value:string|number;onChange:(v:string)=>void;multi?:boolean;type?:string}){return <label className="cms-field"><span>{label}</span>{multi?<textarea value={value} rows={4} onChange={e=>onChange(e.target.value)}/>:type==='date'?<PemilihWaktu type="date" value={value} onChange={e=>onChange(e.target.value)}/>:<input type={type} value={value} onChange={e=>onChange(e.target.value)}/>}</label>}
function Item({title,children,onRemove,onUp,onDown}:{title:string;children:ReactNode;onRemove?:()=>void;onUp?:()=>void;onDown?:()=>void}){return <div className="cms-item"><div className="cms-item-head"><h3>{title}</h3><div>{onUp&&<button type="button" onClick={onUp} aria-label={'Naikkan '+title}>↑</button>}{onDown&&<button type="button" onClick={onDown} aria-label={'Turunkan '+title}>↓</button>}{onRemove&&<button className="v2-danger" type="button" onClick={onRemove}>Hapus</button>}</div></div><div className="cms-fields">{children}</div></div>}
export default function KelolaKontenWeb(){
 const db=useMemo(()=>createPmbClient(),[]);
 const [rows,setRows]=useState<Row[]>([]),[content,setContent]=useState<CmsContent>(DEFAULT_CMS),[tab,setTab]=useState<Tab>('beranda');
 const pill=useSlidingPill<HTMLDivElement>(tab);
 const [busy,setBusy]=useOrbitBusy('Memproses konten web…'),[ready,setReady]=useState(false),[dirty,setDirty]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[previewed,setPreviewed]=useState<number|null>(null),[confirm,setConfirm]=useState(false);
 const [kipSource,setKipSource]=useState('');
 const [welcomePreview,setWelcomePreview]=useState<{item:Announcement;device:'desktop'|'mobile'}|null>(null);
 const draft=rows.find(r=>r.status==='rancangan'),published=rows.find(r=>r.status==='terbit');
 async function load(){
  setReady(false);
  const {data,error}=await db.from('konten_web_pmb').select('id,status,revisi,isi,terbit_pada,diperbarui_pada').in('status',['rancangan','terbit']);
  if(error)throw error;
  const list=(data??[]) as Row[];
  const next=normalizeCms((list.find(r=>r.status==='rancangan')??list.find(r=>r.status==='terbit'))?.isi);
  let imported=false;setKipSource('');
  if(!next.kip){
   const legacy=await db.from('konfigurasi_pmb').select('beasiswa,status,nama').in('status',['rancangan','terbit']).order('dibuat_pada',{ascending:false});
   if(legacy.error)throw legacy.error;
   const source=legacy.data?.find(r=>r.status==='rancangan')??legacy.data?.find(r=>r.status==='terbit');
   next.kip=bacaKip(source?.beasiswa);imported=true;
   setKipSource(source?'Naskah awal diambil dari '+(source.status==='rancangan'?'rancangan':'versi terbit')+' Pengaturan PMB '+source.nama+'.':'Naskah awal menggunakan panduan bawaan.');
  }
  setRows(list);setContent(next);setDirty(imported);setPreviewed(null);setReady(true);
 }
 useEffect(()=>{void load().catch(e=>{setError(e.message);setReady(false)})},[]);
 function change(p:Partial<CmsContent>){setContent(v=>({...v,...p}));setDirty(true);setPreviewed(null);setMessage('')}
 function edit<K extends keyof CmsContent>(name:K,i:number,p:object){const list=[...(content[name] as unknown[])];list[i]={...list[i] as object,...p};change({[name]:list} as Partial<CmsContent>)}
 function remove<K extends keyof CmsContent>(name:K,i:number){change({[name]:(content[name] as unknown[]).filter((_,n)=>n!==i)} as Partial<CmsContent>)}
 function move<K extends keyof CmsContent>(name:K,i:number,dir:number){const a=[...(content[name] as unknown[])],j=i+dir;if(j<0||j>=a.length)return;[a[i],a[j]]=[a[j],a[i]];change({[name]:a} as Partial<CmsContent>)}
 function add<K extends keyof CmsContent>(name:K,item:object){change({[name]:[...(content[name] as unknown[]),item]} as Partial<CmsContent>)}
 const itemOps=<K extends keyof CmsContent>(name:K,i:number)=>({onRemove:()=>remove(name,i),onUp:()=>move(name,i,-1),onDown:()=>move(name,i,1)});
 async function save(){
  const invalid=content.announcements.find(a=>a.popup&&(
   !a.title.trim()||(a.startsOn&&a.endsOn&&a.startsOn>a.endsOn)||
   (a.imageUrl?.trim()&&(!safeCmsImage(a.imageUrl.trim())||!a.imageAlt?.trim()))||
   (a.href.trim()&&!safeCmsLink(a.href.trim()))));
  if(invalid){
   setTab('pengumuman');
   setError('Periksa pengumuman pembuka. Isi judul, pastikan tanggal mulai tidak melebihi tanggal selesai, gunakan tautan yang valid, dan isi teks alternatif jika ada gambar.');
   return null;
  }
  setBusy(true);setError('');try{const {data,error}=await db.rpc('simpan_rancangan_konten_web',{p_isi:content,p_revisi:draft?.revisi??0});if(error)throw error;const row=data as Row;setRows(v=>[row,...v.filter(x=>x.id!==row.id)]);setDirty(false);setPreviewed(null);setMessage('Rancangan tersimpan.');return row}catch(e){setError((e as Error).message);return null}finally{setBusy(false)}}
 function preview(){if(!draft||dirty)return;setPreviewed(draft.revisi);window.open('/?cms_preview=draft','_blank','noopener')}
 async function publish(){if(!draft)return;setBusy(true);setError('');try{const {error}=await db.rpc('terbitkan_konten_web',{p_id:draft.id,p_revisi:draft.revisi});if(error)throw error;await load();setMessage('Konten web berhasil diterbitkan.');setConfirm(false)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}

 return <main className="v2-main portal-content cms-admin"><h1>Kelola Konten Web</h1><p>Konten halaman publik. Tarif, periode, persyaratan unggah, dan ketersediaan jalur tetap di Pengaturan PMB.</p>
 {error&&<p className="v2-error" role="alert">{error}</p>}{message&&<p className="cms-success" role="status">{message}</p>}
 <section className="v2-panel cms-toolbar"><div><strong>{draft?'Rancangan tersedia':'Belum ada rancangan'}</strong><p>Tayang: {when(published?.terbit_pada??null)}{dirty?' · Perubahan belum disimpan':''}</p><p>Simpan rancangan, buka pratinjau, lalu terbitkan.</p></div><div className="cms-actions"><button className={dirty||!draft?'v2-primary':undefined} disabled={!ready||busy||!dirty&&!!draft} onClick={()=>void save()}>Simpan rancangan</button><button className={draft&&!dirty&&previewed!==draft.revisi?'v2-primary':undefined} disabled={!draft||dirty||busy} onClick={preview}>Pratinjau</button><button className="v2-primary" disabled={!draft||dirty||previewed!==draft.revisi||busy} onClick={()=>setConfirm(true)}>Terbitkan</button></div></section>
 <div ref={pill.ref} className="v2-tabs v2-config-tabs sliding-pill-track" role="tablist" aria-label="Bagian konten web" onKeyDown={pindahTabDenganKeyboard}><span className="sliding-pill-indicator" style={pill.style} aria-hidden="true"/>{tabs.map(([id,label])=><button key={id} id={'tab-konten-'+id} type="button" role="tab" className={tab===id?'aktif':''} aria-selected={tab===id} aria-controls="panel-konten-web" tabIndex={tab===id?0:-1} onClick={()=>setTab(id)}>{label}</button>)}</div>
 <section id="panel-konten-web" role="tabpanel" tabIndex={0} aria-labelledby={'tab-konten-'+tab} className="v2-panel cms-editor">{!ready?<p>{error?'Konten belum dapat dimuat. Muat ulang halaman untuk mencoba lagi.':'Memuat konten…'}</p>:<>
 {tab==='beranda'&&<><h2>Beranda</h2><p>Judul dan pengantar kosong mengikuti Pengaturan PMB. Jumlah lulusan ditampilkan pada bar informasi.</p><div className="cms-fields"><Field label="Judul utama" value={content.hero.title} onChange={title=>change({hero:{...content.hero,title}})}/><Field label="Pengantar" value={content.hero.description} multi onChange={description=>change({hero:{...content.hero,description}})}/><Field label="Foto utama (URL publik atau /images/...)" value={content.hero.imageUrl} onChange={imageUrl=>change({hero:{...content.hero,imageUrl}})}/><Field label="Jumlah lulusan" type="number" value={content.hero.alumniCount} onChange={v=>change({hero:{...content.hero,alumniCount:Math.max(0,Number(v)||0)}})}/></div></>}
 {tab==='pengumuman'&&<><h2>Pengumuman</h2><p>Pengumuman aktif tampil sesuai jadwal WIB. Jika beberapa banner pembuka tayang bersamaan, urutan teratas diprioritaskan.</p>{content.announcements.map((a,i)=><Item key={a.id} title={a.title||'Pengumuman baru'} {...itemOps('announcements',i)}><Field label="Judul" value={a.title} onChange={title=>edit('announcements',i,{title})}/><Field label="Isi" value={a.body} multi onChange={body=>edit('announcements',i,{body})}/><Field label="Tautan" value={a.href} onChange={href=>edit('announcements',i,{href})}/><Field label="Teks tombol tautan (opsional)" value={a.linkLabel??''} onChange={linkLabel=>edit('announcements',i,{linkLabel})}/><Field label="Mulai" value={a.startsOn} type="date" onChange={startsOn=>edit('announcements',i,{startsOn})}/><Field label="Selesai" value={a.endsOn} type="date" onChange={endsOn=>edit('announcements',i,{endsOn})}/><label className="cms-check"><input type="checkbox" checked={a.active} onChange={e=>edit('announcements',i,{active:e.target.checked})}/> Aktif</label>
  <label className="cms-check"><input type="checkbox" checked={!!a.popup} onChange={e=>edit('announcements',i,{popup:e.target.checked})}/> Tampilkan sebagai banner pembuka</label>
  {a.popup&&<>
   <Field label="Gambar banner (URL HTTPS atau /images/..., opsional)" value={a.imageUrl??''} onChange={imageUrl=>edit('announcements',i,{imageUrl})}/>
   <Field label="Teks alternatif gambar" value={a.imageAlt??''} onChange={imageAlt=>edit('announcements',i,{imageAlt})}/>
   <div className="cms-actions cms-banner-preview-actions">
    <button type="button" disabled={!a.title.trim()} onClick={()=>setWelcomePreview({item:a,device:'desktop'})}>Pratinjau desktop</button>
    <button type="button" disabled={!a.title.trim()} onClick={()=>setWelcomePreview({item:a,device:'mobile'})}>Pratinjau HP</button>
   </div>
  </>}
 </Item>)}<button onClick={()=>add('announcements',{id:uid(),title:'',body:'',href:'',startsOn:'',endsOn:'',active:false})}>+ Tambah pengumuman</button></>}
 {tab==='prodi'&&<><h2>Informasi program studi</h2><p>Ringkasan ini untuk halaman publik. Prodi yang dibuka dan tarif tetap mengikuti Pengaturan PMB.</p>{content.programs.map((p,i)=><Item key={p.id} title={p.degree+' '+p.name} {...itemOps('programs',i)}><Field label="Nama" value={p.name} onChange={name=>edit('programs',i,{name})}/><label className="cms-field"><span>Jenjang</span><select value={p.degree} onChange={e=>edit('programs',i,{degree:e.target.value})}><option>S1</option><option>S2</option></select></label><Field label="Akreditasi" value={p.accreditation} onChange={accreditation=>edit('programs',i,{accreditation})}/><Field label="Ringkasan" value={p.summary} multi onChange={summary=>edit('programs',i,{summary})}/><Field label="Contoh karier (satu per baris)" value={joined(p.careers)} multi onChange={v=>edit('programs',i,{careers:lines(v)})}/><Field label="Bidang belajar (satu per baris)" value={joined(p.subjects)} multi onChange={v=>edit('programs',i,{subjects:lines(v)})}/><Field label="Tautan resmi" value={p.href} onChange={href=>edit('programs',i,{href})}/><Field label="Foto (URL publik, opsional)" value={p.imageUrl??''} onChange={imageUrl=>edit('programs',i,{imageUrl})}/></Item>)}</>}
 {tab==='jalur'&&<><h2>Penjelasan jalur</h2><p>Nama dan penjelasan kartu dapat diubah; aturan seleksi tetap di Pengaturan PMB.</p>{content.pathways.map((p,i)=><Item key={p.id} title={p.title}><Field label="Judul" value={p.title} onChange={title=>edit('pathways',i,{title})}/><Field label="Poin (satu per baris)" value={joined(p.points)} multi onChange={v=>edit('pathways',i,{points:lines(v)})}/></Item>)}</>}
 {tab==='kip'&&<><h2>Informasi KIP Kuliah</h2><p>Kelola naskah KIP di sini. Pilihan paket, tarif, dan kewajiban unggah tetap di Pengaturan PMB.</p>{kipSource&&<p className="v2-note">{kipSource} Periksa naskah, simpan rancangan, lalu pratinjau dan terbitkan agar tampil di web.</p>}<KipAdminFields value={content.kip?simpanKip(content.kip):''} disabled={busy||!!error&&!content.kip} onChange={value=>change({kip:bacaKip(value)})}/></>}
 {tab==='faq'&&<><h2>Pertanyaan umum</h2>{content.faq.map((f,i)=><Item key={f.id} title={f.question||'FAQ baru'} {...itemOps('faq',i)}><Field label="Pertanyaan" value={f.question} onChange={question=>edit('faq',i,{question})}/><Field label="Jawaban" value={f.answer} multi onChange={answer=>edit('faq',i,{answer})}/><Field label="Tautan terkait" value={f.href??''} onChange={href=>edit('faq',i,{href})}/><Field label="Label tautan" value={f.linkLabel??''} onChange={linkLabel=>edit('faq',i,{linkLabel})}/></Item>)}<button onClick={()=>add('faq',{id:uid(),question:'',answer:'',href:'',linkLabel:''})}>+ Tambah FAQ</button></>}
 {tab==='galeri'&&<><h2>Galeri kampus</h2><p>Gunakan URL foto publik atau aset /public, serta teks alternatif yang menjelaskan foto.</p>{content.gallery.map((g,i)=><Item key={g.id} title={g.title||'Foto baru'} {...itemOps('gallery',i)}><Field label="Judul" value={g.title} onChange={title=>edit('gallery',i,{title})}/><Field label="Keterangan" value={g.caption} onChange={caption=>edit('gallery',i,{caption})}/><Field label="URL foto" value={g.src} onChange={src=>edit('gallery',i,{src})}/><Field label="Teks alternatif" value={g.alt} onChange={alt=>edit('gallery',i,{alt})}/><label className="cms-check"><input type="checkbox" checked={!!g.featured} onChange={e=>edit('gallery',i,{featured:e.target.checked})}/> Foto unggulan</label></Item>)}<button onClick={()=>add('gallery',{id:uid(),title:'',caption:'',src:'',alt:'',featured:false})}>+ Tambah foto</button></>}
 {tab==='testimoni'&&<><h2>Testimoni alumni</h2><p>Gunakan nama, kutipan, dan sumber yang telah mendapat izin.</p>{content.testimonials.map((t,i)=><Item key={t.id} title={t.name||'Testimoni baru'} {...itemOps('testimonials',i)}><Field label="Nama" value={t.name} onChange={name=>edit('testimonials',i,{name})}/><Field label="Peran" value={t.role} onChange={role=>edit('testimonials',i,{role})}/><Field label="Perusahaan" value={t.company??''} onChange={company=>edit('testimonials',i,{company})}/><Field label="Program studi" value={t.program??''} onChange={program=>edit('testimonials',i,{program})}/><Field label="Tahun lulus" type="number" value={t.graduationYear??''} onChange={v=>edit('testimonials',i,{graduationYear:v?Number(v):null})}/><Field label="Kutipan" value={t.quoteExcerpt} multi onChange={quoteExcerpt=>edit('testimonials',i,{quoteExcerpt})}/><Field label="Ringkasan" value={t.summary} multi onChange={summary=>edit('testimonials',i,{summary})}/><Field label="URL sumber" value={t.sourceUrl} onChange={sourceUrl=>edit('testimonials',i,{sourceUrl})}/><Field label="URL foto" value={t.photo?.src??''} onChange={src=>edit('testimonials',i,{photo:src?{src,alt:t.photo?.alt??t.name}:null})}/></Item>)}<button onClick={()=>add('testimonials',{id:uid(),name:'',role:'',company:null,program:null,graduationYear:null,quoteExcerpt:'',summary:'',sourceUrl:'',photo:null})}>+ Tambah testimoni</button></>}
 {tab==='kontak'&&<><h2>Kontak admisi</h2><p>Perubahan ini untuk tampilan halaman publik. Nomor pengirim WhatsApp API diatur terpisah.</p><div className="cms-fields">{([['email','Email'],['phone','Telepon'],['whatsappHref','Tautan WhatsApp'],['hours','Jam layanan'],['address','Alamat kampus'],['mapUrl','Tautan peta']] as const).map(([k,label])=><Field key={k} label={label} value={content.contact[k]} multi={k==='address'} onChange={v=>change({contact:{...content.contact,[k]:v}})}/>)}</div><h2>Media sosial resmi UTDI</h2><p>Ikon tampil di hero dan footer. Kosongkan tautan untuk menyembunyikan ikon.</p><div className="cms-fields">{([['facebook','Facebook'],['instagram','Instagram'],['tiktok','TikTok'],['youtube','YouTube']] as const).map(([k,label])=><Field key={k} label={label} value={content.social[k]} type="url" onChange={v=>change({social:{...content.social,[k]:v}})}/>)}</div></>}
 </>}</section>
 {welcomePreview&&<AnnouncementDialog item={welcomePreview.item} preview={welcomePreview.device} onClose={()=>setWelcomePreview(null)}/>}
 <ConfirmDialog open={confirm} title="Terbitkan konten web?" description="Rancangan ini akan menggantikan konten web yang sedang tayang untuk semua pengunjung." confirmLabel="Terbitkan" busy={busy} onCancel={()=>setConfirm(false)} onConfirm={()=>void publish()}/>
 </main>
}

