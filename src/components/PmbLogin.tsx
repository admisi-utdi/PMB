'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { createPmbClient, supabaseConfigured } from '@/lib/supabase';

export function PmbLogin() {
  const db = useMemo(() => supabaseConfigured() ? createPmbClient() : null, []);
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!db) return;
    setBusy(true); setError(''); setMessage('');
    const result = mode === 'signup'
      ? await db.auth.signUp({ email, password, options: { data: { full_name: name } } })
      : await db.auth.signInWithPassword({ email, password });
    if (result.error) { setBusy(false); setError(result.error.message); return; }
    if (!result.data.session) {
      setBusy(false); setMessage('Akun dibuat. Periksa email untuk konfirmasi, lalu masuk.'); return;
    }
    const { data: profile, error: roleError } = await db.from('pengguna').select('peran,aktif').eq('id', result.data.user?.id).single();
    setBusy(false);
    if (roleError) { setError(roleError.message); return; }
    if (!profile?.aktif) { await db.auth.signOut(); setError('Akses akun dinonaktifkan. Hubungi admin PMB.'); return; }
    window.location.assign(profile?.peran === 'admin' ? '/admin' : profile?.peran === 'operator' ? '/operator' : '/calon');
  }

  return <main className="login-page"><a href="/" className="login-back">← Kembali ke PMB UTDI</a><div className="login-layout"><div className="login-story"><span>UTDI.</span><h1>Ruang untuk<br />langkah berikutnya.</h1><p>Masuk untuk melanjutkan pendaftaran, memantau status, atau mengelola PMB sesuai peran akunmu.</p></div><form onSubmit={submit}><span className="login-kicker">AKUN PMB UTDI</span><h2>{mode === 'login' ? 'Selamat datang kembali.' : 'Buat akun PMB.'}</h2><p>{mode === 'login' ? 'Masuk dengan email dan kata sandimu.' : 'Satu akun untuk pendaftaran dan pemantauan status.'}</p><div className="pmb-tabs"><button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => setMode('login')}>Masuk</button><button type="button" className={mode === 'signup' ? 'active' : ''} onClick={() => setMode('signup')}>Buat akun</button></div>{mode === 'signup' && <label>Nama lengkap<input required minLength={3} value={name} onChange={e => setName(e.target.value)} /></label>}<label>Email<input type="email" required value={email} onChange={e => setEmail(e.target.value)} /></label><label>Kata sandi<input type="password" required minLength={8} value={password} onChange={e => setPassword(e.target.value)} /></label><button className="pmb-primary" disabled={busy || !db}>{busy ? 'Memproses…' : mode === 'login' ? 'Masuk →' : 'Buat akun →'}</button>{!db && <div className="desk-error">Koneksi Supabase belum dikonfigurasi.</div>}{error && <div className="desk-error" role="alert">{error}</div>}{message && <div className="pmb-alert" role="status">{message}</div>}</form></div></main>;
}
