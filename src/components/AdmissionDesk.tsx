'use client';

import {formatTanggalId} from '@/lib/format-tanggal-id';
import { useEffect, useMemo, useState } from 'react';
import { createPmbClient, supabaseConfigured } from '@/lib/supabase';

type Row = { id: string; application_number: string; full_name: string; phone: string; school_name: string; status: string; submitted_at: string; price_snapshot: { registration_fee_idr?: number; first_installment_idr?: number } | null };
const money = (n: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n);

export function AdmissionDesk() {
  const db = useMemo(() => supabaseConfigured() ? createPmbClient() : null, []);
  const [role, setRole] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  const [selected, setSelected] = useState<Row | null>(null);
  const [filter, setFilter] = useState('');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!db) { setLoading(false); return; }
    let cancelled = false;
    void (async () => {
      const { data: auth } = await db.auth.getUser();
      if (!auth.user) { if (!cancelled) setLoading(false); return; }
      const { data: profile, error: profileError } = await db.from('profiles').select('role').eq('user_id', auth.user.id).single();
      if (cancelled) return;
      if (profileError) { setError(profileError.message); setLoading(false); return; }
      setRole(profile?.role ?? '');
      if (profile?.role === 'admin' || profile?.role === 'admission') {
        const { data, error: listError } = await db.from('applications').select('id,application_number,full_name,phone,school_name,status,submitted_at,price_snapshot').neq('status', 'draft').order('submitted_at', { ascending: false });
        if (!cancelled) { setRows((data ?? []) as Row[]); if (listError) setError(listError.message); }
      }
      if (!cancelled) setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [db]);

  const shown = rows.filter(row => `${row.application_number} ${row.full_name} ${row.status}`.toLowerCase().includes(filter.toLowerCase()));
  const counts = { all: rows.length, submitted: rows.filter(r => r.status === 'submitted').length, reviewing: rows.filter(r => r.status === 'reviewing').length, accepted: rows.filter(r => r.status === 'accepted').length };

  async function changeStatus(next: 'reviewing' | 'rejected' | 'accepted') {
    if (!db || !selected) return;
    setBusy(true); setError('');
    const result = next === 'accepted'
      ? await db.rpc('accept_pmb_application', { p_application_id: selected.id, p_note: note })
      : await db.rpc('review_pmb_application', { p_application_id: selected.id, p_next_status: next, p_note: note });
    setBusy(false);
    if (result.error) { setError(result.error.message); return; }
    const { data } = await db.from('applications').select('id,application_number,full_name,phone,school_name,status,submitted_at,price_snapshot').neq('status', 'draft').order('submitted_at', { ascending: false });
    setRows((data ?? []) as Row[]); setSelected(null); setNote('');
  }

  return <main className="desk"><header className="desk-header"><a href="/">← PMB UTDI</a><strong>Ruang Admisi</strong>{role === 'admin' ? <a href="/admin">Konfigurasi PMB ↗</a> : <span>{role === 'admission' ? 'Staf admisi' : 'Akses staf'}</span>}</header>
    <div className="desk-main"><div className="desk-title"><div><span>OPERASIONAL PMB</span><h1>Antrean pendaftaran</h1><p>Tinjau biodata, status, dan biaya yang tersimpan saat pendaftaran dikirim.</p></div></div>
      {loading ? <div className="desk-empty">Memuat antrean…</div> : !db ? <div className="desk-empty">Konfigurasi Supabase belum tersedia.</div> : !role ? <div className="desk-empty">Masuk melalui <a href="/masuk">halaman akun</a> dengan akun staf admisi atau admin.</div> : role !== 'admin' && role !== 'admission' ? <div className="desk-empty">Akun ini tidak memiliki akses ke ruang admisi.</div> : <>
        <div className="desk-stats"><div><small>Total pendaftaran</small><strong>{counts.all}</strong></div><div><small>Baru dikirim</small><strong>{counts.submitted}</strong></div><div><small>Ditinjau</small><strong>{counts.reviewing}</strong></div><div><small>Diterima</small><strong>{counts.accepted}</strong></div></div>
        <section className="desk-panel"><div className="desk-panel-head"><h2>Daftar pendaftar</h2><input aria-label="Cari pendaftar" placeholder="Cari nama atau nomor…" value={filter} onChange={event => setFilter(event.target.value)} /></div><div className="desk-table-wrap"><table><thead><tr><th>Nomor</th><th>Nama</th><th>Dikirim</th><th>Status</th><th></th></tr></thead><tbody>{shown.map(row => <tr key={row.id}><td>{row.application_number}</td><td><strong>{row.full_name}</strong><small>{row.school_name}</small></td><td>{formatTanggalId(row.submitted_at)}</td><td><span className="desk-pill">{row.status}</span></td><td><button type="button" onClick={() => { setSelected(row); setNote(''); }}>Tinjau →</button></td></tr>)}</tbody></table>{!shown.length && <p className="desk-none">Belum ada pendaftaran yang cocok.</p>}</div></section>
      </>}
      {error && <div className="desk-error" role="alert">{error}</div>}
    </div>
    {selected && <div className="desk-overlay" role="presentation" onClick={() => setSelected(null)}><aside className="desk-detail" role="dialog" aria-modal="true" aria-label="Detail pendaftaran" onClick={event => event.stopPropagation()}><button className="desk-close" onClick={() => setSelected(null)} aria-label="Tutup">×</button><small>DETAIL PENDAFTARAN</small><h2>{selected.full_name}</h2><p className="desk-number">{selected.application_number}</p><dl><div><dt>Status</dt><dd>{selected.status}</dd></div><div><dt>Nomor WhatsApp</dt><dd>{selected.phone}</dd></div><div><dt>Asal sekolah</dt><dd>{selected.school_name}</dd></div><div><dt>Biaya daftar</dt><dd>{money(selected.price_snapshot?.registration_fee_idr ?? 0)}</dd></div><div><dt>Angsuran pertama</dt><dd>{money(selected.price_snapshot?.first_installment_idr ?? 0)}</dd></div></dl><label>Catatan peninjauan<textarea value={note} onChange={event => setNote(event.target.value)} placeholder="Isi alasan bila menolak pendaftaran" /></label><div className="desk-actions">{selected.status === 'submitted' && <button disabled={busy} onClick={() => void changeStatus('reviewing')}>Mulai tinjau</button>}{['submitted','reviewing'].includes(selected.status) && <><button disabled={busy} onClick={() => void changeStatus('accepted')}>Terima</button><button className="danger" disabled={busy} onClick={() => void changeStatus('rejected')}>Tolak</button></>}</div></aside></div>}
  </main>;
}
