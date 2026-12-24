'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPmbClient, supabaseConfigured } from '@/lib/supabase';
import { PmbMatrixComparison } from '@/components/PmbMatrixComparison';

type Version = { id: string; label: string; status: string; published_at: string | null; created_at: string };
type Program = { id: string; name: string; degree: string };
type Pathway = { id: string; name: string; kind: string; visible: boolean };
type Offer = { id: string; config_version_id: string; program_id: string; pathway_id: string; name: string; learning_mode: string; class_type: string; rpl_variant: string; funding_type: string; payment_mode: string; starts_on: string; ends_on: string };
const paymentLabels: Record<string,string> = { monthly:'Bulanan',semester:'Semesteran',full:'Lunas' };
const classLabels: Record<string,string> = { regular:'Reguler',employee:'Karyawan' };
const fundingLabels: Record<string,string> = { self:'Biaya sendiri',kipk:'KIP Kuliah',subsidy:'Subsidi',partnership:'Dibiayai mitra' };
const rplLabels: Record<string,string> = { none:'Non-RPL',internal:'RPL Internal',external:'RPL Eksternal' };

export function PmbAdmin() {
  const db = useMemo(() => supabaseConfigured() ? createPmbClient() : null, []);
  const [role, setRole] = useState('');
  const [versions, setVersions] = useState<Version[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [pathways, setPathways] = useState<Pathway[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [versionId, setVersionId] = useState('');
  const [newVersionName, setNewVersionName] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    if (!db) return;
    const [v, p, j, o] = await Promise.all([
      db.from('config_versions').select('id,label,status,published_at,created_at').order('created_at', { ascending: false }),
      db.from('programs').select('id,name,degree').order('name'),
      db.from('pathways').select('id,name,kind,visible').order('name'),
      db.from('offers').select('id,config_version_id,program_id,pathway_id,name,learning_mode,class_type,rpl_variant,funding_type,payment_mode,starts_on,ends_on').order('name'),
    ]);
    const failed = [v,p,j,o].find(result => result.error);
    if (failed?.error) setError(failed.error.message);
    const nextVersions = (v.data ?? []) as Version[];
    setVersions(nextVersions); setPrograms((p.data ?? []) as Program[]);
    setPathways((j.data ?? []) as Pathway[]); setOffers((o.data ?? []) as Offer[]);
    setVersionId(current => current || nextVersions.find(row => row.status === 'draft')?.id || nextVersions[0]?.id || '');
  }, [db]);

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
      if (profile?.role === 'admin') await load();
      if (!cancelled) setLoading(false);
    })();
    return () => { cancelled = true; };
  }, [db, load]);

  const selectedVersion = versions.find(v => v.id === versionId);
  const versionOffers = offers.filter(o => o.config_version_id === versionId);
  const draft = selectedVersion?.status === 'draft';

  async function createVersion(copy: boolean) {
    if (!db) return;
    setBusy(true); setError(''); setMessage('');
    const { data, error: failure } = await db.rpc(copy ? 'admin_clone_published_version' : 'admin_create_config_version', { p_label: newVersionName });
    setBusy(false);
    if (failure) { setError(failure.message); return; }
    await load(); setVersionId(data as string); setNewVersionName('');
    setMessage(copy ? 'Draft baru dibuat dari versi terbit.' : 'Draft kosong berhasil dibuat.');
  }

  async function deleteOffer(offer: Offer) {
    if (!db || !draft) return;
    setBusy(true); setError('');
    const { error: failure } = await db.rpc('admin_delete_draft_offer', { p_offer_id: offer.id });
    setBusy(false);
    if (failure) { setError(failure.message); return; }
    await load(); setMessage('Skema draft dihapus.');
  }

  async function publish() {
    if (!db || !draft) return;
    setBusy(true); setError(''); setMessage('');
    const { error: failure } = await db.rpc('admin_publish_config_version', { p_version_id: versionId });
    setBusy(false);
    if (failure) { setError(failure.message); return; }
    await load(); setMessage('Versi konfigurasi diterbitkan. Penawaran yang sedang berlaku kini tampil kepada calon.');
  }

  return (
    <main className="admin-config">
      <header className="desk-header"><a href="/admisi">← Ruang admisi</a><strong>Konfigurasi PMB</strong><span>Admin</span></header>
      <div className="admin-main">
        <div className="desk-title"><div><span>ATURAN DAN TARIF</span><h1>Kelola penawaran PMB</h1><p>Bandingkan ketersediaan dan tarif setiap prodi dalam satu matriks.</p></div></div>
        {loading ? <div className="desk-empty">Memuat konfigurasi…</div> : !db ? <div className="desk-empty">Konfigurasi Supabase belum tersedia.</div> : role !== 'admin' ? <div className="desk-empty">Hanya admin PMB yang dapat membuka halaman ini. Masuk lewat <a href="/masuk">halaman akun</a>.</div> : <>
          <section className="admin-panel">
            <h2>Versi konfigurasi</h2>
            <div className="admin-row"><select aria-label="Pilih versi" value={versionId} onChange={e => setVersionId(e.target.value)}><option value="">Pilih versi</option>{versions.map(v => <option key={v.id} value={v.id}>{v.label} · {v.status==='published'?'Terbit':'Draft'}</option>)}</select><span className={`admin-state ${selectedVersion?.status ?? ''}`}>{selectedVersion ? selectedVersion.status==='published'?'Terbit':'Draft' : 'Belum ada versi'}</span></div>
            <div className="admin-row"><input aria-label="Nama versi baru" placeholder="Contoh: PMB 2027/2028 Reguler" value={newVersionName} onChange={e => setNewVersionName(e.target.value)} /><button disabled={busy || newVersionName.trim().length < 3} onClick={() => void createVersion(false)}>Buat draft kosong</button><button disabled={busy || newVersionName.trim().length < 3} onClick={() => void createVersion(true)}>Salin versi terbit</button></div>
          </section>
          {selectedVersion && <PmbMatrixComparison versionId={versionId} versionLabel={selectedVersion.label} draft={draft} programs={programs} pathways={pathways} onGenerated={load} />}
          {selectedVersion && <section className="admin-panel">
            <div className="admin-panel-title"><div><h2>Skema dalam {selectedVersion.label}</h2><p>Setiap dasar seleksi tersimpan sebagai penawaran tersendiri, dengan biaya yang dapat ditelusuri.</p></div>{draft && <button className="publish-button" disabled={busy || !versionOffers.length} onClick={() => void publish()}>Terbitkan versi ↗</button>}</div>
            <div className="admin-offers">{versionOffers.map(o => <article key={o.id}><div><strong>{o.name}</strong><small>{programs.find(p => p.id === o.program_id)?.name} · {pathways.find(j => j.id === o.pathway_id)?.name} · {paymentLabels[o.payment_mode]??o.payment_mode}</small><small>{classLabels[o.class_type]??o.class_type} · {rplLabels[o.rpl_variant]??o.rpl_variant} · {fundingLabels[o.funding_type]??o.funding_type} · {o.starts_on} s.d. {o.ends_on}</small></div>{draft && <button disabled={busy} onClick={() => void deleteOffer(o)}>Hapus draft</button>}</article>)}{!versionOffers.length && <p>Belum ada penawaran. Centang opsi dan isi tarif pada matriks, lalu pilih “Susun penawaran ke draft”.</p>}</div>
          </section>}

        </>}
        {message && <div className="pmb-alert" role="status">{message}</div>}{error && <div className="desk-error" role="alert">{error}</div>}
      </div>
    </main>
  );
}
