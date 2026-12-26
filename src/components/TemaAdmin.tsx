'use client';
import {useOrbitBusy} from '@/components/OrbitDot';
import {useEffect,useMemo,useState} from 'react';
import {createPmbClient} from '@/lib/supabase';
import {THEMES,DEFAULT_THEME,type ThemeId} from '../../config/themes';
type Pilihan=ThemeId|'otomatis';
function contohTema(pilihan:Pilihan):ThemeId{
 if(pilihan!=='otomatis')return pilihan;
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Jakarta',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
 const nilai=(tipe:string)=>parts.find(part=>part.type===tipe)?.value??'';
 const hari=`${nilai('month')}-${nilai('day')}`;
 return THEMES.find(({schedule})=>schedule&&(schedule.start<=schedule.end?hari>=schedule.start&&hari<=schedule.end:hari>=schedule.start||hari<=schedule.end))?.id??DEFAULT_THEME;
}
export function TemaAdmin(){
 const db=useMemo(()=>createPmbClient(),[]);
 const [tema,setTema]=useState<Pilihan>(DEFAULT_THEME),[tersimpan,setTersimpan]=useState<Pilihan>(DEFAULT_THEME),[muat,setMuat]=useState(true),[simpan,setSimpan]=useOrbitBusy('Menerapkan tema…'),[pesan,setPesan]=useState('');
 const contoh=contohTema(tema);
 useEffect(()=>{let aktif=true;void db.from('tema_landing').select('tema').eq('id',1).single().then(({data,error})=>{if(!aktif)return;if(error)setPesan('Pengaturan tema belum dapat dimuat.');else {const pilihan=data.tema==='nordic-blue-luxury'?'nordic-blue':data.tema as Pilihan;setTema(pilihan);setTersimpan(pilihan)}setMuat(false)});return()=>{aktif=false}},[db]);
 async function simpanTema(){setSimpan(true);setPesan('');const user=await db.auth.getUser();if(!user.data.user){setPesan('Sesi admin berakhir. Masuk kembali.');setSimpan(false);return}const result=await db.from('tema_landing').update({tema,diubah_pada:new Date().toISOString(),diubah_oleh:user.data.user.id}).eq('id',1).select('tema').single();setSimpan(false);if(result.error){setPesan('Gagal menyimpan tema: '+result.error.message);return}setTersimpan(result.data.tema as Pilihan);setPesan('Tema tersimpan dan berlaku untuk semua pengunjung.')}
 return <main className="v2-main"><h1>Tema landing page</h1><section className="v2-panel"><p>Pilih tema yang berlaku untuk semua pengunjung. Pratinjau tidak mengubah pilihan yang sedang terbit.</p>{muat?<p>Memuat tema…</p>:<><label htmlFor="tema-publik">Tema aktif</label><select id="tema-publik" value={tema} onChange={e=>{setTema(e.target.value as Pilihan);setPesan('')}}><option value="otomatis">Otomatis sesuai tanggal</option>{THEMES.map(t=><option value={t.id} key={t.id}>{t.label}</option>)}</select><p>{tema==='otomatis'?`Mengikuti jadwal perayaan; di luar jadwal memakai tema UTDI. Contoh saat ini: ${THEMES.find(t=>t.id===contoh)?.label}.`:THEMES.find(t=>t.id===tema)?.description}</p><div className="tema-preview" data-theme={contoh} data-mode="light" aria-label={`Sampel tema ${THEMES.find(t=>t.id===contoh)?.label}`}><div className="tema-preview-head"><span>PMB UTDI</span><span>Contoh navigasi</span></div><div className="tema-preview-body"><small>PENERIMAAN MAHASISWA BARU</small><h2>Pahami pilihanmu.<br/>Simulasikan dulu.</h2><p>Lihat jalur, biaya, dan cara daftar sesuai rencanamu.</p><div className="tema-preview-actions"><span className="tema-preview-button">Cek Jalur Saya</span><span className="tema-preview-outline">Informasi PMB</span></div><div className="tema-preview-card"><strong>Contoh kartu informasi</strong><p>Warna judul, tombol, latar, dan garis mengikuti tema yang dipilih.</p></div></div></div><div className="v2-toolbar"><a href={`/?theme=${contoh}`} target="_blank" rel="noopener noreferrer">Buka halaman penuh ↗</a><button className="v2-primary" disabled={simpan||tema===tersimpan} onClick={()=>void simpanTema()}>{simpan?'Menyimpan…':'Terapkan tema'}</button><button type="button" disabled={simpan||tema===tersimpan} onClick={()=>{setTema(tersimpan);setPesan('')}}>Batal</button></div><p role="status">{pesan}</p></>}</section></main>
}
