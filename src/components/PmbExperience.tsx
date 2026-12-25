'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { flushSync } from 'react-dom';
import type { User } from '@supabase/supabase-js';
import { createPmbClient, supabaseConfigured } from '@/lib/supabase';
import { PmbGuide } from '@/components/PmbGuide';

type Program = { id: string; name: string; degree: string; description: string; visible: boolean };
type Pathway = { id: string; name: string; kind: string };
type Wave = { id: string; name: string; starts_on: string; ends_on: string; visible: boolean };
type Offer = { id: string; name: string; program_id: string; pathway_id: string; wave_id: string | null; learning_mode: string; class_type: string; rpl_variant: string; funding_type: string; payment_mode: string; starts_on: string; ends_on: string; visible: boolean; terms: string };
type Component = { code: string; label: string; amount_idr: number; charge_at: string; semester_multiplier: number };
type Quote = { offer_id: string; config_version_id: string; registration_fee_idr: number; first_installment_idr: number; first_semester_idr: number; components: Component[]; breakdown?: {code:string;label:string;amount_idr:number;charge_at:string;percent?:number}[] };
type Application = { id: string; application_number: string; status: string; submitted_at: string; offer_id: string };
type Invoice = { id: string; application_id: string; kind: string; amount_idr: number; due_at: string; status: string };

const rupiah = (n: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n);
const tanggal = (s: string) => new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'Asia/Jakarta' }).format(new Date(s));
const today = () => {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Jakarta', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date());
  const value = (kind: string) => parts.find(part => part.type === kind)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
};
const caraBayar: Record<string, string> = { monthly: 'Bulanan', semester: 'Semesteran', full: 'Lunas' };
const caraKuliah: Record<string, string> = { offline: 'Tatap muka', smart_learning: 'Smart Learning', hybrid: 'Hybrid' };

export function PmbExperience() {
  const supabase = useMemo(() => supabaseConfigured() ? createPmbClient() : null, []);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [pathways, setPathways] = useState<Pathway[]>([]);
  const [waves, setWaves] = useState<Wave[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [quotes, setQuotes] = useState<Record<string, Quote>>({});
  const [programId, setProgramId] = useState('');
  const [offerId, setOfferId] = useState('');
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState('');
  const [applications, setApplications] = useState<Application[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [authMode, setAuthMode] = useState<'signup' | 'login'>('signup');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [school, setSchool] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const activeOffers = useMemo(() => {
    const current = today();
    return offers.filter(o => {
      const wave = waves.find(w => w.id === o.wave_id);
      return o.visible && o.starts_on <= current && current <= o.ends_on &&
        (!o.wave_id || Boolean(wave?.visible && wave.starts_on <= current && current <= wave.ends_on));
    });
  }, [offers, waves]);
  const shownOffers = activeOffers.filter(o => o.program_id === programId);
  const chosen = activeOffers.find(o => o.id === offerId);
  const quote = quotes[offerId];
  const program = programs.find(p => p.id === programId);

  function selectOffer(id: string, card: HTMLButtonElement) {
    if (!document.startViewTransition || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      setOfferId(id);
      return;
    }
    if (!quote) card.style.viewTransitionName = 'pmb-offer-detail';
    document.startViewTransition(() => {
      flushSync(() => setOfferId(id));
      card.style.viewTransitionName = '';
    });
  }

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    let disposed = false;
    async function loadMine(uid: string) {
      if (!supabase) return;
      const { data: profile } = await supabase.from('profiles').select('role').eq('user_id', uid).single();
      if (!disposed) setRole(profile?.role ?? '');
      const { data } = await supabase.from('applications').select('id,application_number,status,submitted_at,offer_id').eq('applicant_id', uid).order('submitted_at', { ascending: false });
      if (disposed) return;
      const mine = (data ?? []) as Application[];
      setApplications(mine);
      if (!mine.length) { setInvoices([]); return; }
      const { data: bills } = await supabase.from('invoices').select('id,application_id,kind,amount_idr,due_at,status').in('application_id', mine.map(a => a.id));
      if (!disposed) setInvoices((bills ?? []) as Invoice[]);
    }
    void (async () => {
      if (!supabase) return;
      const [p, j, w, o, auth] = await Promise.all([
        supabase.from('programs').select('id,name,degree,description,visible').order('name'),
        supabase.from('pathways').select('id,name,kind'),
        supabase.from('waves').select('id,name,starts_on,ends_on,visible'),
        supabase.from('offers').select('id,name,program_id,pathway_id,wave_id,learning_mode,class_type,rpl_variant,funding_type,payment_mode,starts_on,ends_on,visible,terms'),
        supabase.auth.getUser(),
      ]);
      if (disposed) return;
      const failed = [p, j, w, o].find(result => result.error);
      if (failed?.error) setError(`Data PMB gagal dimuat: ${failed.error.message}`);
      setPrograms((p.data ?? []) as Program[]); setPathways((j.data ?? []) as Pathway[]);
      setWaves((w.data ?? []) as Wave[]); setOffers((o.data ?? []) as Offer[]);
      setUser(auth.data.user);
      if (auth.data.user) void loadMine(auth.data.user.id);
      setLoading(false);
    })();
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      if (session?.user) window.setTimeout(() => void loadMine(session.user.id), 0);
      else { setRole(''); setApplications([]); setInvoices([]); }
    });
    return () => { disposed = true; listener.subscription.unsubscribe(); };
  }, [supabase]);

  useEffect(() => {
    if (!supabase || !activeOffers.length) return;
    let disposed = false;
    void Promise.all(activeOffers.map(async offer => {
      const { data } = await supabase.rpc('quote_pmb_offer', { p_offer_id: offer.id });
      return { id: offer.id, quote: data as Quote | null };
    })).then(rows => {
      if (!disposed) {
        const next: Record<string, Quote> = {};
        for (const row of rows) if (row.quote) next[row.id] = row.quote;
        setQuotes(next);
      }
    });
    return () => { disposed = true; };
  }, [supabase, activeOffers]);

  async function refreshMine() {
    if (!supabase || !user) return;
    const { data } = await supabase.from('applications').select('id,application_number,status,submitted_at,offer_id').eq('applicant_id', user.id).order('submitted_at', { ascending: false });
    const mine = (data ?? []) as Application[];
    setApplications(mine);
    if (mine.length) {
      const { data: bills } = await supabase.from('invoices').select('id,application_id,kind,amount_idr,due_at,status').in('application_id', mine.map(a => a.id));
      setInvoices((bills ?? []) as Invoice[]);
    }
  }

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!supabase) return;
    setBusy(true); setError(''); setMessage('');
    const result = authMode === 'signup'
      ? await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName } } })
      : await supabase.auth.signInWithPassword({ email, password });
    setBusy(false);
    if (result.error) setError(result.error.message);
    else if (authMode === 'signup' && !result.data.session) setMessage('Akun dibuat. Periksa email untuk konfirmasi, lalu masuk.');
    else setMessage('Berhasil masuk. Lengkapi biodata untuk mengirim pendaftaran.');
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!supabase || !user || !chosen || !quote) return;
    setBusy(true); setError(''); setMessage('');
    const requestKey = `pmb:submit:${user.id}:${chosen.id}`;
    let requestId = sessionStorage.getItem(requestKey);
    if (!requestId) { requestId = crypto.randomUUID(); sessionStorage.setItem(requestKey, requestId); }
    const { error: failure } = await supabase.rpc('submit_pmb_application', {
      p_offer_id: chosen.id, p_full_name: fullName, p_phone: phone,
      p_school_name: school, p_request_id: requestId,
      p_expected_config_version_id: quote.config_version_id,
      p_expected_registration_fee_idr: quote.registration_fee_idr,
      p_expected_first_installment_idr: quote.first_installment_idr,
      p_expected_first_semester_idr: quote.first_semester_idr,
    });
    setBusy(false);
    if (failure) { setError(failure.message); return; }
    setMessage('Pendaftaran berhasil dikirim. Tagihan biaya daftar sudah terbit dan jatuh tempo 7 hari sejak pengiriman.');
    await refreshMine();
    document.getElementById('status')?.scrollIntoView({ behavior: 'smooth' });
  }

  return <main className="pmb-new">
    <header className="pmb-header"><a className="pmb-brand" href="#awal"><span>U</span><strong>PMB UTDI<small>Universitas Teknologi Digital Indonesia</small></strong></a><nav aria-label="Navigasi utama"><a href="#informasi">Info PMB</a><a href="#simulasi">Simulasi</a><a href="#biaya">Biaya</a><a href="#status">Status</a>{['admin','admission'].includes(role) && <a href="/admisi">Ruang admisi</a>}</nav><a className="pmb-nav-cta" href={user ? '#status' : '/masuk'}>{user ? 'Akun saya ↗' : 'Masuk ↗'}</a></header>
    <section className="pmb-hero" id="awal"><div><span className="pmb-kicker">✦ PENERIMAAN MAHASISWA BARU</span><h1>Pahami pilihanmu.<br /><em>Simulasikan dulu.</em></h1><p>Lihat jalur, syarat, dan cara bayar yang sesuai dengan rencanamu. Coba kombinasinya sebelum membuat akun.</p><div className="pmb-hero-actions"><a className="pmb-primary" href="#simulasi">Mulai simulasi <b>→</b></a><a href="#informasi">Informasi PMB ↗</a></div><small>{loading ? 'Memuat jadwal dan tarif PMB…' : activeOffers.length ? `${activeOffers.length} pilihan pendaftaran aktif. Lihat periode dan biaya tiap jalur.` : 'Belum ada pilihan pendaftaran yang aktif.'}</small></div><div className="pmb-hero-art" aria-hidden="true"><div className="pmb-disc"><span>UTDI</span><strong>Pilih jalanmu.</strong></div><span className="pmb-art-label one">✳ Kenali jalurnya</span><span className="pmb-art-label two">↗ Coba kombinasinya</span></div></section>
    <PmbGuide programs={programs.filter(p => p.visible)} pathways={pathways} programId={programId} onProgramChange={id => { setProgramId(id); setOfferId(''); }} offers={activeOffers} quotes={quotes} />
    <section className="pmb-steps" id="langkah">{[['01','Jelajahi pilihan','Pilih prodi, jalur, dan cara bayar.'],['02','Lihat biaya','Bandingkan biaya daftar dan semester pertama.'],['03','Daftar online','Buat akun dan kirim biodata.'],['04','Pantau status','Ikuti tagihan dan peninjauan.']].map(s => <div key={s[0]}><span>{s[0]}</span><strong>{s[1]}</strong><p>{s[2]}</p></div>)}</section>
    <section className="pmb-section" id="pilihan"><div className="pmb-heading"><span>01 / TEMUKAN JALURMU</span><h2>Pilih yang cocok untukmu.</h2><p>Mulai dari program studi. Skema yang sedang dibuka akan muncul bersama cara pembayarannya.</p></div>
      {!supabase && <div className="pmb-empty">Koneksi Supabase belum dikonfigurasi. Lihat <code>.env.example</code>.</div>}
      {loading && <div className="pmb-empty">Memuat pilihan PMB…</div>}
      {!loading && supabase && <><label className="pmb-select-label">Program studi<select value={programId} onChange={event => { setProgramId(event.target.value); setOfferId(''); }}><option value="">Pilih program studi</option>{programs.filter(p => p.visible).map(p => <option key={p.id} value={p.id}>{p.degree} {p.name}</option>)}</select></label>
        {!programs.length && <div className="pmb-empty">Katalog prodi belum diimpor ke Supabase.</div>}
        {program && <div className="pmb-program"><span>{program.degree}</span><div><h3>{program.name}</h3><p>{program.description}</p></div></div>}
        {programId && !shownOffers.length && <div className="pmb-empty">Belum ada skema aktif untuk prodi ini. Periode atau tarifnya belum diterbitkan.</div>}
        <div className="pmb-offers">{shownOffers.map((o, index) => <button type="button" key={o.id} className={o.id === offerId ? 'selected' : ''} style={{ animationDelay: `${Math.min(index, 8) * 55}ms` }} onClick={event => selectOffer(o.id, event.currentTarget)} disabled={!quotes[o.id]}><span className="offer-caption"><em>{caraBayar[o.payment_mode] ?? o.payment_mode}</em>↗</span><strong>{o.name}</strong><small>{o.pathway_id === 'kemitraan' ? 'Kanal Kemitraan' : `Seleksi: ${pathways.find(j => j.id === o.pathway_id)?.name ?? o.pathway_id}`} · {caraKuliah[o.learning_mode] ?? o.learning_mode}</small><small>{o.class_type === 'employee' ? 'Kelas Karyawan' : 'Kelas Reguler'} · {o.rpl_variant === 'none' ? 'Non-RPL' : `RPL ${o.rpl_variant}`} · {o.funding_type === 'self' ? 'Biaya sendiri' : o.funding_type === 'kipk' ? 'KIP Kuliah' : o.funding_type === 'subsidy' ? 'Subsidi' : 'Dibiayai mitra'}</small><small>Pendaftaran: {tanggal(o.starts_on)}–{tanggal(o.ends_on)}</small><span className="offer-fee">Biaya pendaftaran<b>{quotes[o.id] ? rupiah(quotes[o.id].registration_fee_idr) : 'Tarif belum lengkap'}</b></span></button>)}</div>
      </>}
    </section>
    <section className="pmb-section pmb-cost" id="biaya"><div className="pmb-heading"><span>02 / TRANSPARANSI BIAYA</span><h2>Tahu biayanya dari awal.</h2><p>Biaya daftar, tagihan kuliah pertama, dan total semester 1 ditampilkan terpisah beserta perhitungannya.</p></div>
      {chosen && quote ? <div className="pmb-cost-layout"><div><div className="pmb-number-pair"><article><small>01 / SAAT DAFTAR</small><h3>Biaya pendaftaran</h3><strong>{rupiah(quote.registration_fee_idr)}</strong><p>Tagihan terbit saat formulir dikirim. Jatuh tempo 7 hari kemudian.</p></article><article><small>02 / SETELAH DITERIMA</small><h3>Tagihan kuliah pertama</h3><strong>{rupiah(quote.first_installment_idr)}</strong><p>Jatuh tempo 30 hari setelah dinyatakan diterima. Komponennya tercantum di bawah.</p></article><article><small>03 / PROYEKSI</small><h3>Total semester 1</h3><strong>{rupiah(quote.first_semester_idr)}</strong><p>Sudah termasuk tagihan kuliah pertama dan biaya semester 1 lainnya.</p></article></div><div className="pmb-fee-list"><h3>Perhitungan semester 1</h3>{quote.breakdown?.length ? quote.breakdown.map(item => <div key={item.code}><span>{item.label}{item.percent != null ? ` (${item.percent}%)` : ''}<small>{item.charge_at === 'first_installment' ? 'Masuk tagihan kuliah pertama' : 'Dibayar berikutnya'}</small></span><strong>{rupiah(item.amount_idr)}</strong></div>) : quote.components.filter(c=>c.charge_at!=='registration').map(c => <div key={c.code}><span>{c.label}<small>{c.charge_at === 'first_installment' ? 'Tagihan pertama' : 'Berikutnya'} · {c.semester_multiplier}× dalam estimasi</small></span><strong>{rupiah(c.amount_idr)}</strong></div>)}<div className="pmb-breakdown-total"><span>Total semester 1</span><strong>{rupiah(quote.first_semester_idr)}</strong></div></div></div><aside><span>✦</span><h3>Pilihanmu sudah lebih jelas.</h3><p>{chosen.name} · {caraBayar[chosen.payment_mode]}</p><p>{chosen.terms}</p><a className="pmb-primary" href="#daftar">Lanjut mendaftar →</a></aside></div> : <div className="pmb-empty"><strong>Pilih skema masuk dulu, ya.</strong><p>Rincian biaya akan muncul di sini tanpa perlu membuat akun.</p></div>}
    </section>
    <section className="pmb-section" id="daftar"><div className="pmb-heading"><span>03 / PENDAFTARAN ONLINE</span><h2>Siap melangkah?</h2><p>Setelah memilih skema dan melihat biaya, buat akun untuk mengirim pendaftaran.</p></div>
      {!quote ? <div className="pmb-empty">Pilih penawaran dengan tarif lengkap untuk melanjutkan.</div> : <div className="pmb-apply"><div className="pmb-apply-info"><span>✳</span><h3>Satu akun untuk perjalanan kuliahmu.</h3><p>Simpan pilihan, kirim formulir, dan pantau status pendaftaran serta tagihan di satu tempat.</p>{user && <button type="button" onClick={() => void supabase?.auth.signOut()}>Keluar dari akun</button>}</div>
        {!user ? <form onSubmit={authenticate}><div className="pmb-tabs"><button type="button" className={authMode === 'signup' ? 'active' : ''} onClick={() => setAuthMode('signup')}>Buat akun</button><button type="button" className={authMode === 'login' ? 'active' : ''} onClick={() => setAuthMode('login')}>Masuk</button></div>{authMode === 'signup' && <label>Nama lengkap<input required minLength={3} value={fullName} onChange={e => setFullName(e.target.value)} /></label>}<label>Email<input type="email" required value={email} onChange={e => setEmail(e.target.value)} /></label><label>Kata sandi<input type="password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} /></label><button className="pmb-primary" disabled={busy}>{busy ? 'Memproses…' : authMode === 'signup' ? 'Buat akun →' : 'Masuk →'}</button></form>
          : <form onSubmit={submit}><label>Nama lengkap<input required minLength={3} value={fullName} onChange={e => setFullName(e.target.value)} /></label><label>Nomor WhatsApp<input type="tel" required minLength={8} value={phone} onChange={e => setPhone(e.target.value)} /></label><label>Asal sekolah atau perguruan tinggi<input required minLength={3} value={school} onChange={e => setSchool(e.target.value)} /></label><div className="pmb-submit-total">Biaya daftar <strong>{rupiah(quote.registration_fee_idr)}</strong></div><button className="pmb-primary" disabled={busy}>{busy ? 'Mengirim…' : 'Kirim pendaftaran →'}</button></form>}
      </div>}
      {message && <div className="pmb-alert" role="status">{message}</div>}{error && <div className="pmb-alert error" role="alert">{error}</div>}
    </section>
    <section className="pmb-section pmb-status" id="status"><div className="pmb-heading"><span>04 / PANTAU PROGRES</span><h2>Status pendaftaranmu.</h2><p>Tagihan dan tanggal jatuh tempo terlihat setelah formulir dikirim.</p></div>{!user ? <div className="pmb-empty">Masuk ke akun untuk melihat pendaftaran dan tagihanmu.</div> : !applications.length ? <div className="pmb-empty">Belum ada pendaftaran yang dikirim.</div> : applications.map(a => <article className="pmb-application" key={a.id}><div><small>{a.application_number}</small><h3>{offers.find(o => o.id === a.offer_id)?.name ?? 'Pendaftaran PMB'}</h3><p>Dikirim {tanggal(a.submitted_at)}</p></div><em>{a.status}</em><div className="pmb-bills">{invoices.filter(b => b.application_id === a.id).map(b => <div key={b.id}><span>{b.kind === 'registration' ? 'Biaya pendaftaran' : 'Angsuran pertama'}<small>Jatuh tempo {tanggal(b.due_at)}</small></span><strong>{rupiah(b.amount_idr)}</strong><em>{b.status}</em></div>)}</div></article>)}</section>
    <footer className="pmb-footer"><div><strong>UTDI<span>.</span></strong><p>Universitas Teknologi Digital Indonesia</p></div><span>PMB UTDI · Pilih, pahami, lalu mulai.</span></footer>
    <div className="pmb-sticky-bar" aria-label="Akses cepat PMB"><div><strong>PMB UTDI</strong><span>Kenali jalur dan coba kombinasi yang sesuai.</span></div><a href={quote ? '#biaya' : '#simulasi'}>{quote ? 'Lihat biaya' : 'Mulai simulasi'} <span aria-hidden="true">↗</span></a></div>
  </main>;
}
