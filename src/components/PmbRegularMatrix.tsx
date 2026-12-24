'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPmbClient } from '@/lib/supabase';

type Program = { id: string; name: string; degree: string };
type Pathway = { id: string; name: string; kind: string; visible: boolean };
type Option = { program_id: string; dimension: string; option_key: string; enabled: boolean };
type Reference = { program_id: string; source_label: string; ipi_total_idr: number; spp_fixed_idr: number; spp_variable_per_sks_idr: number; assumed_sks: number };
type Tariff = {
  program_id: string; learning_mode: string; payment_mode: string;
  ipi_total_idr: string; spp_fixed_idr: string; spp_variable_per_sks_idr: string; assumed_sks: string;
  registration_fee_idr: string; first_installment_idr: string; first_semester_total_idr: string;
  starts_on: string; ends_on: string; terms: string;
};
const learning = [{ key: 'offline', label: 'Tatap muka' }, { key: 'smart_learning', label: 'Smart Learning' }, { key: 'hybrid', label: 'Hybrid' }];
const payment = [{ key: 'semester', label: 'Semesteran' }, { key: 'monthly', label: 'Bulanan' }, { key: 'full', label: 'Lunas' }];
const amount = (n: number | null | undefined) => n == null ? '—' : `Rp${new Intl.NumberFormat('id-ID').format(n)}`;
const keyOf = (program: string, mode: string, pay: string) => `${program}|${mode}|${pay}`;
const blank = (program_id: string, learning_mode: string, payment_mode: string): Tariff => ({
  program_id, learning_mode, payment_mode, ipi_total_idr: '', spp_fixed_idr: '', spp_variable_per_sks_idr: '', assumed_sks: '',
  registration_fee_idr: '', first_installment_idr: '', first_semester_total_idr: '', starts_on: '', ends_on: '', terms: '',
});
const numeric = ['ipi_total_idr', 'spp_fixed_idr', 'spp_variable_per_sks_idr', 'assumed_sks', 'registration_fee_idr', 'first_installment_idr', 'first_semester_total_idr'] as const;

export function PmbRegularMatrix({ versionId, versionLabel, draft, programs, pathways, onGenerated }: {
  versionId: string; versionLabel: string; draft: boolean; programs: Program[]; pathways: Pathway[]; onGenerated: () => Promise<void>;
}) {
  const db = useMemo(() => createPmbClient(), []);
  const [options, setOptions] = useState<Option[]>([]);
  const [tariffs, setTariffs] = useState<Record<string, Tariff>>({});
  const [references, setReferences] = useState<Reference[]>([]);
  const [revision, setRevision] = useState(0);
  const [generatedRevision, setGeneratedRevision] = useState(-1);
  const [tab, setTab] = useState<'availability' | 'tariffs'>('availability');
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const s1 = programs.filter(program => program.degree === 'S1');
  const routes = pathways.filter(path => path.visible && ['selection', 'other', 'partnership'].includes(path.kind));
  const academicYear = versionLabel.match(/\b\d{4}\/\d{4}\b/)?.[0] ?? '';

  const load = useCallback(async () => {
    const [a, t, r, v] = await Promise.all([
      db.from('regular_matrix_options').select('program_id,dimension,option_key,enabled').eq('config_version_id', versionId),
      db.from('regular_matrix_tariffs').select('*').eq('config_version_id', versionId),
      db.from('regular_tariff_references').select('program_id,source_label,ipi_total_idr,spp_fixed_idr,spp_variable_per_sks_idr,assumed_sks').eq('academic_year', academicYear),
      db.from('config_versions').select('regular_matrix_revision,regular_generated_revision').eq('id', versionId).single(),
    ]);
    const failure = [a,t,r,v].find(result => result.error);
    if (failure?.error) { setError(failure.error.message); return; }
    setOptions((a.data ?? []) as Option[]);
    setReferences((r.data ?? []) as Reference[]);
    const next: Record<string, Tariff> = {};
    for (const item of t.data ?? []) {
      const row = blank(item.program_id, item.learning_mode, item.payment_mode);
      for (const field of numeric) row[field] = item[field] == null ? '' : String(item[field]);
      row.starts_on = item.starts_on ?? ''; row.ends_on = item.ends_on ?? ''; row.terms = item.terms ?? '';
      next[keyOf(row.program_id, row.learning_mode, row.payment_mode)] = row;
    }
    setTariffs(next); setDirty(false);
    setRevision(v.data?.regular_matrix_revision ?? 0);
    setGeneratedRevision(v.data?.regular_generated_revision ?? -1);
  }, [db, versionId, academicYear]);

  useEffect(() => { if (versionId) void load(); }, [load, versionId]);

  const enabled = (programId: string, dimension: string, optionKey: string) =>
    options.some(option => option.program_id === programId && option.dimension === dimension && option.option_key === optionKey && option.enabled);

  async function toggle(programId: string, dimension: string, optionKey: string, value: boolean) {
    if (!draft) return;
    setBusy(true); setError(''); setMessage('');
    const { error: failure } = await db.rpc('admin_set_regular_matrix_option', {
      p_version_id: versionId, p_program_id: programId, p_dimension: dimension, p_option_key: optionKey, p_enabled: value,
    });
    setBusy(false);
    if (failure) { setError(failure.message); return; }
    setOptions(current => [...current.filter(o => !(o.program_id === programId && o.dimension === dimension && o.option_key === optionKey)),
      { program_id: programId, dimension, option_key: optionKey, enabled: value }]);
    setRevision(current => current + 1);
  }

  const active = s1.flatMap(program => {
    if (!routes.some(path => enabled(program.id, 'pathway', path.id))) return [];
    return learning.filter(mode => enabled(program.id, 'learning_mode', mode.key)).flatMap(mode =>
      payment.filter(pay => enabled(program.id, 'payment_mode', pay.key)).map(pay => ({ program, mode, pay })));
  });
  const routeCount = s1.reduce((sum, program) => sum + routes.filter(route => enabled(program.id, 'pathway', route.id)).length, 0);

  function updateTariff(id: string, initial: Tariff, field: keyof Tariff, value: string) {
    setTariffs(current => ({ ...current, [id]: { ...(current[id] ?? initial), [field]: value } }));
    setDirty(true); setMessage('');
  }

  function useReference(id: string, initial: Tariff, reference: Reference) {
    setTariffs(current => ({ ...current, [id]: { ...(current[id] ?? initial),
      ipi_total_idr: String(reference.ipi_total_idr), spp_fixed_idr: String(reference.spp_fixed_idr),
      spp_variable_per_sks_idr: String(reference.spp_variable_per_sks_idr), assumed_sks: String(reference.assumed_sks),
    } }));
    setDirty(true);
  }

  async function saveTariffs() {
    if (!draft) return;
    const rows = active.map(({ program, mode, pay }) => tariffs[keyOf(program.id, mode.key, pay.key)] ?? blank(program.id, mode.key, pay.key));
    for (const row of rows) {
      for (const field of numeric) if (row[field] && (!Number.isInteger(Number(row[field])) || Number(row[field]) < 0)) {
        setError(`Nominal/SKS tidak valid pada ${programs.find(p => p.id === row.program_id)?.name}.`); return;
      }
      if (row.starts_on && row.ends_on && row.starts_on > row.ends_on) { setError('Tanggal akhir harus sesudah tanggal mulai.'); return; }
      if (row.first_installment_idr && row.first_semester_total_idr && Number(row.first_installment_idr) > Number(row.first_semester_total_idr)) {
        setError('Angsuran pertama tidak boleh melebihi total semester pertama.'); return;
      }
    }
    setBusy(true); setError(''); setMessage('');
    const { data, error: failure } = await db.rpc('admin_save_regular_matrix_tariffs', {
      p_version_id: versionId,
      p_rows: rows.map(row => ({ ...row, ...Object.fromEntries(numeric.map(field => [field, row[field] === '' ? null : Number(row[field])])),
        starts_on: row.starts_on || null, ends_on: row.ends_on || null })),
    });
    setBusy(false);
    if (failure) { setError(failure.message); return; }
    setDirty(false); setRevision(current => current + 1);
    setMessage(`${data ?? rows.length} baris tarif tersimpan di draft.`);
  }

  async function generate() {
    if (!draft || dirty) return;
    setBusy(true); setError(''); setMessage('');
    const { data, error: failure } = await db.rpc('admin_generate_regular_matrix_offers', { p_version_id: versionId });
    setBusy(false);
    if (failure) { setError(failure.message); return; }
    setGeneratedRevision(revision);
    await onGenerated();
    setMessage(`${data ?? 0} penawaran disusun dari matriks ke draft. Periksa sebelum menerbitkan versi.`);
  }

  return <section className="admin-panel regular-matrix-panel">
    <div className="admin-panel-title"><div><h2>Matriks S1 Reguler</h2><p>Atur opsi per prodi sekali, lalu isi tarif per cara kuliah dan cara bayar. Semua perubahan tersimpan pada versi terpilih.</p></div><span className={`admin-state ${draft ? 'draft' : 'published'}`}>{draft ? 'Draft' : 'Baca saja'}</span></div>
    <div className="matrix-tabs"><button type="button" className={tab === 'availability' ? 'active' : ''} onClick={() => setTab('availability')}>1 · Ketersediaan</button><button type="button" className={tab === 'tariffs' ? 'active' : ''} onClick={() => setTab('tariffs')}>2 · Tarif Reguler</button></div>
    {tab === 'availability' ? <>
      <p className="matrix-note">Centang jalur, cara kuliah, dan cara bayar yang dibuka untuk tiap prodi. KIP dan RPL akan diatur pada matriks tersendiri. Centang ini tidak langsung menerbitkan penawaran.</p>
      <div className="matrix-scroll"><table className="regular-matrix"><thead><tr><th rowSpan={2} className="matrix-program">Program studi</th><th colSpan={routes.length}>Jalur masuk</th><th colSpan={learning.length}>Cara kuliah</th><th colSpan={payment.length}>Cara bayar</th></tr><tr>{[...routes.map(p => p.name), ...learning.map(m => m.label), ...payment.map(p => p.label)].map((label, index) => <th key={`${label}-${index}`}>{label}</th>)}</tr></thead><tbody>{s1.map(program => <tr key={program.id}><th className="matrix-program" scope="row">{program.name}<small>S1 Reguler · Non-RPL</small></th>{[...routes.map(route => ({ dimension: 'pathway', key: route.id, label: route.name })), ...learning.map(mode => ({ dimension: 'learning_mode', key: mode.key, label: mode.label })), ...payment.map(pay => ({ dimension: 'payment_mode', key: pay.key, label: pay.label }))].map(option => <td key={`${program.id}-${option.dimension}-${option.key}`}><label className="matrix-check"><input aria-label={`${program.name} · ${option.label}`} type="checkbox" disabled={!draft || busy} checked={enabled(program.id, option.dimension, option.key)} onChange={e => void toggle(program.id, option.dimension, option.key, e.target.checked)} /></label></td>)}</tr>)}</tbody></table></div>
      <p className="matrix-hint">{routeCount} pilihan jalur aktif di {s1.filter(program => routes.some(route => enabled(program.id, 'pathway', route.id))).length} prodi. Setiap perubahan centang langsung tersimpan ke draft.</p>
    </> : <>
      <p className="matrix-note">Baris tarif muncul untuk prodi yang memiliki jalur, cara kuliah, dan cara bayar aktif. Tarif berlaku sama pada seluruh jalur yang dicentang untuk kombinasi tersebut.</p>
      <p className="matrix-hint">Acuan SK 358/2026: IPI dicicil 4 kali dalam 2 semester; SPP tetap dan variabel dibayar per semester. Biaya daftar non-RPL, besar angsuran pertama, dan total semester pertama menunggu keputusan operasional. Angka acuan dapat disalin ke draft, lalu diperiksa kembali.</p>
      <div className="matrix-tariff-list">{active.map(({ program, mode, pay }) => {
        const id = keyOf(program.id, mode.key, pay.key);
        const row = tariffs[id] ?? blank(program.id, mode.key, pay.key);
        const ref = references.find(item => item.program_id === program.id);
        return <article key={id} className="matrix-tariff-card"><div className="matrix-tariff-head"><div><h3>{program.name}</h3><span>{mode.label} · {pay.label}</span></div>{ref && <button type="button" disabled={!draft || busy} onClick={() => useReference(id, row, ref)}>Isi angka SK</button>}</div>
          {ref && <p className="matrix-reference">Acuan {ref.source_label}: IPI {amount(ref.ipi_total_idr)}, SPP tetap {amount(ref.spp_fixed_idr)}/semester, SPP variabel {amount(ref.spp_variable_per_sks_idr)}/SKS × {ref.assumed_sks} SKS.</p>}
          <div className="matrix-tariff-grid">{([
            ['ipi_total_idr','IPI total'], ['spp_fixed_idr','SPP tetap / semester'], ['spp_variable_per_sks_idr','SPP variabel / SKS'], ['assumed_sks','Asumsi SKS'],
            ['registration_fee_idr','Biaya daftar'], ['first_installment_idr','Angsuran 1'], ['first_semester_total_idr','Total semester 1'],
          ] as const).map(([field,label]) => <label key={field}>{label}<input type="number" inputMode="numeric" min="0" step="1" disabled={!draft || busy} value={row[field]} onChange={e => updateTariff(id,row,field,e.target.value)} placeholder="Belum ditetapkan" /></label>)}
            <label>Mulai berlaku<input type="date" disabled={!draft || busy} value={row.starts_on} onChange={e => updateTariff(id,row,'starts_on',e.target.value)} /></label>
            <label>Akhir berlaku<input type="date" disabled={!draft || busy} value={row.ends_on} min={row.starts_on || undefined} onChange={e => updateTariff(id,row,'ends_on',e.target.value)} /></label>
            <label className="matrix-wide">Syarat / deskripsi<input disabled={!draft || busy} value={row.terms} onChange={e => updateTariff(id,row,'terms',e.target.value)} placeholder="Ketentuan untuk kombinasi ini" /></label>
          </div>
        </article>;
      })}{!active.length && <div className="desk-empty">Centang jalur, cara kuliah, dan cara bayar di tab Ketersediaan untuk menampilkan baris tarif.</div>}</div>
      {draft && active.length > 0 && <div className="matrix-actions"><button type="button" disabled={busy} onClick={() => void saveTariffs()}>{busy ? 'Menyimpan…' : `Simpan ${active.length} baris tarif`}</button><button type="button" className="publish-button" disabled={busy || dirty} onClick={() => void generate()}>Susun penawaran ke draft ↗</button></div>}
    </>}
    {draft && <div className="matrix-status"><strong>{revision === 0 ? 'Belum ada pilihan dalam matriks' : generatedRevision === revision ? 'Penawaran selaras dengan matriks' : 'Penawaran perlu disusun ulang'}</strong><span>Perubahan matriks tidak tampil ke calon sampai penawaran disusun dan versi diterbitkan.</span></div>}
    {message && <div className="pmb-alert" role="status">{message}</div>}{error && <div className="desk-error" role="alert">{error}</div>}
  </section>;
}

