'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { createPmbClient, supabaseConfigured } from '@/lib/supabase';
import { PmbMatrixComparison } from '@/components/PmbMatrixComparison';

type Version = { id: string; label: string; status: string; published_at: string | null; created_at: string };
type Program = { id: string; name: string; degree: string };
type Pathway = { id: string; name: string; kind: string; visible: boolean };
type Offer = { id: string; config_version_id: string; program_id: string; pathway_id: string; name: string; learning_mode: string; class_type: string; rpl_variant: string; funding_type: string; payment_mode: string; starts_on: string; ends_on: string };
type Fee = { code: string; label: string; amount_idr: string; charge_at: string; semester_multiplier: string };
const freshFees = (): Fee[] => [
  { code: 'registration', label: 'Biaya pendaftaran', amount_idr: '', charge_at: 'registration', semester_multiplier: '0' },
  { code: 'first_installment', label: 'Angsuran pertama', amount_idr: '', charge_at: 'first_installment', semester_multiplier: '1' },
];
const money = (n: number) => new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', maximumFractionDigits: 0 }).format(n);

export function PmbAdmin() {
  const db = useMemo(() => supabaseConfigured() ? createPmbClient() : null, []);
  const [role, setRole] = useState('');
  const [versions, setVersions] = useState<Version[]>([]);
  const [programs, setPrograms] = useState<Program[]>([]);
  const [pathways, setPathways] = useState<Pathway[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [versionId, setVersionId] = useState('');
  const [newVersionName, setNewVersionName] = useState('');
  const [namePrefix, setNamePrefix] = useState('');
  const [programId, setProgramId] = useState('');
  const [selectedPathwayIds, setSelectedPathwayIds] = useState<string[]>([]);
  const [learningMode, setLearningMode] = useState('offline');
  const [fundingType, setFundingType] = useState('self');
  const [paymentMode, setPaymentMode] = useState('semester');
  const [startsOn, setStartsOn] = useState('');
  const [endsOn, setEndsOn] = useState('');
  const [terms, setTerms] = useState('');
  const [fees, setFees] = useState<Fee[]>(freshFees);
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
  const selectedProgram = programs.find(p => p.id === programId);
  const regularPathways = pathways.filter(p => p.visible && ['selection', 'other', 'partnership'].includes(p.kind));
  const previewNames = regularPathways.filter(p => selectedPathwayIds.includes(p.id)).map(p => `${namePrefix.trim() || `${selectedProgram?.name ?? 'Prodi'} Reguler`} - ${p.name}`);

  function togglePathway(id: string) {
    setSelectedPathwayIds(current => current.includes(id) ? current.filter(value => value !== id) : [...current, id]);
  }

  async function createVersion(copy: boolean) {
    if (!db) return;
    setBusy(true); setError(''); setMessage('');
    const { data, error: failure } = await db.rpc(copy ? 'admin_clone_published_version' : 'admin_create_config_version', { p_label: newVersionName });
    setBusy(false);
    if (failure) { setError(failure.message); return; }
    await load(); setVersionId(data as string); setNewVersionName('');
    setMessage(copy ? 'Draft baru dibuat dari versi terbit.' : 'Draft kosong berhasil dibuat.');
  }

  function updateFee(index: number, patch: Partial<Fee>) {
    setFees(current => current.map((fee, i) => i === index ? { ...fee, ...patch } : fee));
  }

  async function saveOffer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!db || !draft) return;
    if (!selectedProgram || selectedProgram.degree !== 'S1' || selectedPathwayIds.length === 0) {
      setError('Pilih prodi S1 dan sedikitnya satu jalur masuk.'); return;
    }
    if (fees.some(f => !f.code.trim() || !f.label.trim() || f.amount_idr === '' || Number(f.amount_idr) < 0 || !Number.isInteger(Number(f.amount_idr)))) {
      setError('Setiap komponen harus memiliki kode, nama, dan nominal rupiah yang valid.'); return;
    }
    setBusy(true); setError(''); setMessage('');
    const { data: created, error: failure } = await db.rpc('admin_create_regular_offers_bulk', {
      p_version_id: versionId, p_program_id: programId, p_pathway_ids: selectedPathwayIds,
      p_name_prefix: namePrefix, p_learning_mode: learningMode,
      p_funding_type: fundingType, p_payment_mode: paymentMode,
      p_starts_on: startsOn, p_ends_on: endsOn, p_terms: terms,
      p_components: fees.map((fee, index) => ({ ...fee, amount_idr: Number(fee.amount_idr), semester_multiplier: Number(fee.semester_multiplier), sort_order: index })),
    });
    setBusy(false);
    if (failure) { setError(failure.message); return; }
    await load(); setSelectedPathwayIds([]);
    setMessage(`${created ?? selectedPathwayIds.length} jalur Reguler dan rincian biayanya tersimpan pada draft. Tarif belum tampil ke calon sebelum versi diterbitkan.`);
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
            <div className="admin-row"><select aria-label="Pilih versi" value={versionId} onChange={e => setVersionId(e.target.value)}><option value="">Pilih versi</option>{versions.map(v => <option key={v.id} value={v.id}>{v.label} · {v.status}</option>)}</select><span className={`admin-state ${selectedVersion?.status ?? ''}`}>{selectedVersion?.status ?? 'Belum ada versi'}</span></div>
            <div className="admin-row"><input aria-label="Nama versi baru" placeholder="Contoh: PMB 2027/2028 Reguler" value={newVersionName} onChange={e => setNewVersionName(e.target.value)} /><button disabled={busy || newVersionName.trim().length < 3} onClick={() => void createVersion(false)}>Buat draft kosong</button><button disabled={busy || newVersionName.trim().length < 3} onClick={() => void createVersion(true)}>Salin versi terbit</button></div>
          </section>
          {selectedVersion && <PmbMatrixComparison versionId={versionId} versionLabel={selectedVersion.label} draft={draft} programs={programs} pathways={pathways} onGenerated={load} />}
          {selectedVersion && <section className="admin-panel">
            <div className="admin-panel-title"><div><h2>Skema dalam {selectedVersion.label}</h2><p>Setiap jalur tersimpan sebagai penawaran tersendiri, dengan biaya yang dapat ditelusuri.</p></div>{draft && <button className="publish-button" disabled={busy || !versionOffers.length} onClick={() => void publish()}>Terbitkan versi ↗</button>}</div>
            <div className="admin-offers">{versionOffers.map(o => <article key={o.id}><div><strong>{o.name}</strong><small>{programs.find(p => p.id === o.program_id)?.name} · {pathways.find(j => j.id === o.pathway_id)?.name} · {o.payment_mode}</small><small>{o.class_type} · {o.rpl_variant} · {o.funding_type} · {o.starts_on} s.d. {o.ends_on}</small></div>{draft && <button disabled={busy} onClick={() => void deleteOffer(o)}>Hapus draft</button>}</article>)}{!versionOffers.length && <p>Belum ada penawaran. Centang opsi dan isi tarif pada matriks, lalu pilih “Susun penawaran ke draft”.</p>}</div>
          </section>}
          {draft && <details className="admin-advanced"><summary>Pengaturan khusus: buat penawaran per kelompok jalur</summary><section className="admin-panel admin-regular-panel">
            <div className="admin-panel-title"><div><h2>Tambah skema S1 Reguler</h2><p>Satu isian dapat membuat beberapa jalur masuk dengan tarif, cara bayar, dan tanggal yang sama.</p></div><span className="admin-state draft">Hanya draft</span></div>
            <div className="admin-stage-note">KIP Kuliah adalah jenis pembiayaan, bukan jalur seleksi. Pilih pembiayaan KIP pada kelompok tersendiri agar biayanya tidak tersalin dari kelompok Mandiri.</div>
            <form onSubmit={saveOffer}>
              <div className="admin-form-section">
                <div className="admin-step-title"><span>01</span><div><h3>Tentukan kelompok tarif</h3><p>Pilih satu prodi dan satu cara bayar. Kelas Reguler dan Non-RPL sudah ditetapkan untuk formulir ini.</p></div></div>
                <div className="admin-grid admin-regular-grid">
                  <label>Program studi<select required value={programId} onChange={e => { setProgramId(e.target.value); setSelectedPathwayIds([]); }}><option value="">Pilih prodi S1</option>{programs.filter(p => p.degree === 'S1').map(p => <option key={p.id} value={p.id}>{p.degree} {p.name}</option>)}</select></label>
                  <label>Cara kuliah<select value={learningMode} onChange={e => setLearningMode(e.target.value)}><option value="offline">Tatap muka</option><option value="smart_learning">Smart Learning</option><option value="hybrid">Hybrid</option></select></label>
                  <label>Pembiayaan<select value={fundingType} onChange={e => setFundingType(e.target.value)}><option value="self">Mandiri</option><option value="kipk">KIP Kuliah</option><option value="subsidy">Subsidi</option><option value="partnership">Kerjasama</option></select></label>
                  <label>Cara bayar<select value={paymentMode} onChange={e => setPaymentMode(e.target.value)}><option value="semester">Semesteran</option><option value="monthly">Bulanan</option><option value="full">Lunas</option></select></label>
                  <label className="wide">Nama dasar skema, opsional<input value={namePrefix} onChange={e => setNamePrefix(e.target.value)} placeholder={selectedProgram ? `${selectedProgram.name} Reguler` : 'Nama prodi Reguler'} /><small>Nama jalur ditambahkan otomatis pada setiap penawaran.</small></label>
                </div>
                <div className="admin-fixed-badges"><span>S1 Reguler</span><span>Non-RPL</span><span>{fundingType === 'kipk' ? 'Tarif KIP terpisah' : 'Satu tarif untuk jalur terpilih'}</span></div>
              </div>
              <fieldset className="admin-form-section admin-pathways">
                <legend><span>02</span><strong>Centang jalur masuk</strong></legend>
                <p>Centang hanya jalur dengan komponen dan nominal biaya yang sama. Jalur berbeda tetap tersimpan sebagai penawaran masing-masing.</p>
                <div className="admin-checkbox-grid">{regularPathways.map(pathway => <label key={pathway.id} className={selectedPathwayIds.includes(pathway.id) ? 'checked' : ''}><input type="checkbox" checked={selectedPathwayIds.includes(pathway.id)} onChange={() => togglePathway(pathway.id)} /><span><strong>{pathway.name}</strong><small>{pathway.kind === 'partnership' ? 'Kemitraan' : 'Jalur Reguler'}</small></span></label>)}</div>
                {!regularPathways.length && <p>Belum ada jalur Reguler yang tersedia pada katalog.</p>}
              </fieldset>
              <div className="admin-form-section">
                <div className="admin-step-title"><span>03</span><div><h3>Tanggal dan syarat</h3><p>Rentang tanggal ini berlaku untuk seluruh jalur yang dicentang.</p></div></div>
                <div className="admin-grid admin-regular-grid"><label>Mulai berlaku<input required type="date" value={startsOn} onChange={e => setStartsOn(e.target.value)} /></label><label>Akhir berlaku<input required type="date" value={endsOn} min={startsOn || undefined} onChange={e => setEndsOn(e.target.value)} /></label><label className="wide">Syarat / catatan<input value={terms} onChange={e => setTerms(e.target.value)} placeholder="Syarat yang sama untuk jalur terpilih" /></label></div>
              </div>
              <div className="admin-form-section">
                <div className="admin-step-title"><span>04</span><div><h3>Komponen biaya bersama</h3><p>Nominal berikut akan disalin ke setiap jalur terpilih. Kosong tidak dianggap Rp0.</p></div></div>
                <p className="admin-help">SK 358 menetapkan IPI dan SPP S1 Reguler, tetapi biaya daftar non-RPL serta jadwal angsuran pertama masih perlu keputusan operasional sebelum versi diterbitkan.</p>
                <div className="admin-fee-head"><span>Kode</span><span>Nama biaya</span><span>Nominal Rp</span><span>Waktu tagih</span><span>Pengali sem. 1</span></div>
                <div className="admin-fees">{fees.map((f, i) => <div key={i}><input aria-label={`Kode komponen ${i+1}`} placeholder="Kode" required value={f.code} onChange={e => updateFee(i, {code:e.target.value})} /><input aria-label={`Nama komponen ${i+1}`} placeholder="Nama biaya" required value={f.label} onChange={e => updateFee(i, {label:e.target.value})} /><input aria-label={`Nominal komponen ${i+1}`} type="number" min="0" step="1" placeholder="Nominal Rp" required value={f.amount_idr} onChange={e => updateFee(i, {amount_idr:e.target.value})} /><select aria-label={`Waktu tagih komponen ${i+1}`} value={f.charge_at} onChange={e => updateFee(i, {charge_at:e.target.value})}><option value="registration">Saat daftar</option><option value="first_installment">Angsuran pertama</option><option value="later">Berikutnya</option></select><input aria-label={`Pengali semester komponen ${i+1}`} type="number" min="0" step="0.01" value={f.semester_multiplier} onChange={e => updateFee(i, {semester_multiplier:e.target.value})} />{i >= 2 && <button type="button" aria-label={`Hapus komponen ${i+1}`} onClick={() => setFees(current => current.filter((_, n) => n !== i))}>×</button>}</div>)}</div>
                <button type="button" className="admin-add-fee" onClick={() => setFees(current => [...current, { code: '', label: '', amount_idr: '', charge_at: 'later', semester_multiplier: '1' }])}>+ Tambah komponen</button>
              </div>
              <div className="admin-review"><div><strong>{selectedPathwayIds.length} jalur akan dibuat</strong>{previewNames.length ? <ul>{previewNames.map(value => <li key={value}>{value}</li>)}</ul> : <p>Centang jalur untuk melihat daftar penawaran.</p>}</div><button className="publish-button" disabled={busy || !programId || !selectedPathwayIds.length} type="submit">{busy ? 'Menyimpan…' : `Simpan ${selectedPathwayIds.length || ''} jalur ke draft`}</button></div>
            </form>
          </section></details>}
        </>}
        {message && <div className="pmb-alert" role="status">{message}</div>}{error && <div className="desk-error" role="alert">{error}</div>}
      </div>
    </main>
  );
}

