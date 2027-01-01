'use client';

import {PemilihWaktu} from '@/components/PemilihWaktu';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPmbClient } from '@/lib/supabase';

type Program = { id: string; name: string; degree: string };
type Pathway = { id: string; name: string; kind: string; visible: boolean };
type MatrixOption = { program_id: string; dimension: string; option_key: string; enabled: boolean };
type RegularReference = { program_id: string; source_label: string; ipi_total_idr: number; spp_fixed_idr: number; spp_variable_per_sks_idr: number; assumed_sks: number };
type RplReference = { program_id: string; source_label: string; registration_fee_idr: number; student_fee_idr: number; spp_monthly_idr: number; anvulen_internal_per_sks_idr: number; anvulen_external_per_sks_idr: number };
type FlatReference = { program_id: string; category: string; source_label: string; monthly_idr: number; assumed_months: number; estimated_total_idr: number };
type RegularTariff = { program_id: string; learning_mode: string; payment_mode: string; ipi_total_idr: string; spp_fixed_idr: string; spp_variable_per_sks_idr: string; assumed_sks: string; registration_fee_idr: string; first_bill_components: string[]; starts_on: string; ends_on: string; terms: string };
type RplTariff = { program_id: string; registration_fee_idr: string; student_fee_idr: string; spp_monthly_idr: string; anvulen_internal_per_sks_idr: string; anvulen_external_per_sks_idr: string; starts_on: string; ends_on: string; requirements: string };
type FlatTariff = { program_id: string; category: string; monthly_idr: string; assumed_months: string; estimated_total_idr: string; starts_on: string; ends_on: string; terms: string };
type Field = keyof RegularTariff & keyof RplTariff & keyof FlatTariff;
type IpiInstallment = { percent: string; semester: string };
const defaultIpiSchedule: IpiInstallment[] = [{percent:'25',semester:'1'},{percent:'25',semester:'1'},{percent:'25',semester:'2'},{percent:'25',semester:'2'}];
const modes = [{ key:'offline', label:'Tatap muka' }, { key:'smart_learning', label:'Smart Learning' }, { key:'hybrid', label:'Hybrid' }];
const payments = [{ key:'monthly', label:'Bulanan' }, { key:'semester', label:'Semesteran' }, { key:'full', label:'Lunas' }];
const digits = (value: string) => value.replace(/\D/g, '');
const displayNumber = (value: string) => value ? new Intl.NumberFormat('id-ID').format(Number(value)) : '';
const regularKey = (p: string,m: string,b: string) => `${p}|${m}|${b}`;
const flatKey = (p: string,c: string) => `${p}|${c}`;
const regularBlank = (program_id: string, learning_mode: string, payment_mode: string): RegularTariff => ({ program_id,learning_mode,payment_mode,ipi_total_idr:'',spp_fixed_idr:'',spp_variable_per_sks_idr:'',assumed_sks:'',registration_fee_idr:'',first_bill_components:['ipi_first','spp_fixed'],starts_on:'',ends_on:'',terms:'' });
const rplBlank = (program_id: string): RplTariff => ({ program_id,registration_fee_idr:'',student_fee_idr:'',spp_monthly_idr:'',anvulen_internal_per_sks_idr:'',anvulen_external_per_sks_idr:'',starts_on:'',ends_on:'',requirements:'' });
const flatBlank = (program_id: string, category: string): FlatTariff => ({ program_id,category,monthly_idr:'',assumed_months:'',estimated_total_idr:'',starts_on:'',ends_on:'',terms:'' });
const regularNumeric = ['ipi_total_idr','spp_fixed_idr','spp_variable_per_sks_idr','assumed_sks','registration_fee_idr'] as const;
const rplNumeric = ['registration_fee_idr','student_fee_idr','spp_monthly_idr','anvulen_internal_per_sks_idr','anvulen_external_per_sks_idr'] as const;
const flatNumeric = ['monthly_idr','assumed_months','estimated_total_idr'] as const;
const asNumber = (value: string) => value === '' ? null : Number(value);
const regularAmounts = (row: RegularTariff, schedule: IpiInstallment[]) => {
  if (!row.ipi_total_idr || !row.spp_fixed_idr || !schedule.length || schedule.some(item => !item.percent || !Number.isFinite(Number(item.percent)))) return null;
  const ipiAmounts = schedule.map(item => Math.round(Number(row.ipi_total_idr) * Number(item.percent) / 100));
  const variable = row.spp_variable_per_sks_idr && row.assumed_sks ? Number(row.spp_variable_per_sks_idr) * Number(row.assumed_sks) : null;
  return {
    first: variable != null && row.first_bill_components.length
      ? (row.first_bill_components.includes('ipi_first') ? ipiAmounts[0] : 0)
        + (row.first_bill_components.includes('spp_fixed') ? Number(row.spp_fixed_idr) : 0)
        + (row.first_bill_components.includes('spp_variable') ? variable : 0) : null,
    semester: variable != null
      ? ipiAmounts.reduce((total,amount,index) => total + (schedule[index].semester==='1' ? amount : 0),0) + Number(row.spp_fixed_idr)
        + variable
      : null,
  };
};

function MoneyCell({ label, value, disabled, onChange, integer = false }: { label: string; value: string; disabled: boolean; onChange: (value: string) => void; integer?: boolean }) {
  return <input aria-label={label} className="matrix-money-input" type="text" inputMode="numeric" placeholder="—" disabled={disabled} value={integer ? value : displayNumber(value)} onChange={event => onChange(digits(event.target.value))} />;
}

export function PmbMatrixComparison({ versionId, versionLabel, draft, programs, pathways, onGenerated }: {
  versionId: string; versionLabel: string; draft: boolean; programs: Program[]; pathways: Pathway[]; onGenerated: () => Promise<void>;
}) {
  const db = useMemo(() => createPmbClient(), []);
  const year = versionLabel.match(/\b\d{4}\/\d{4}\b/)?.[0] ?? '';
  const [regularOptions, setRegularOptions] = useState<MatrixOption[]>([]);
  const [extraOptions, setExtraOptions] = useState<MatrixOption[]>([]);
  const [regularRows, setRegularRows] = useState<Record<string,RegularTariff>>({});
  const [rplRows, setRplRows] = useState<Record<string,RplTariff>>({});
  const [flatRows, setFlatRows] = useState<Record<string,FlatTariff>>({});
  const [regularRefs, setRegularRefs] = useState<RegularReference[]>([]);
  const [rplRefs, setRplRefs] = useState<RplReference[]>([]);
  const [flatRefs, setFlatRefs] = useState<FlatReference[]>([]);
  const [revision, setRevision] = useState(0);
  const [generatedRevision, setGeneratedRevision] = useState(-1);
  const [ipiSchedule, setIpiSchedule] = useState<IpiInstallment[]>(defaultIpiSchedule);
  const [savedIpiSchedule, setSavedIpiSchedule] = useState<IpiInstallment[]>(defaultIpiSchedule);
  const [tab, setTab] = useState<'availability'|'tariffs'>('availability');
  const [busy, setBusy] = useState(false);
  const [regularDirty, setRegularDirty] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const s1 = programs.filter(program => program.degree === 'S1');
  const s2 = programs.filter(program => program.degree === 'S2');
  const selection = pathways.filter(path => path.visible && path.kind === 'selection');

  const load = useCallback(async () => {
    const q = await Promise.all([
      db.from('regular_matrix_options').select('program_id,dimension,option_key,enabled').eq('config_version_id',versionId),
      db.from('pmb_matrix_extra_options').select('program_id,dimension,option_key,enabled').eq('config_version_id',versionId),
      db.from('regular_matrix_tariffs').select('*').eq('config_version_id',versionId),
      db.from('pmb_rpl_tariffs').select('*').eq('config_version_id',versionId),
      db.from('pmb_flat_tariffs').select('*').eq('config_version_id',versionId),
      db.from('regular_tariff_references').select('*').eq('academic_year',year),
      db.from('pmb_rpl_tariff_references').select('*').eq('academic_year',year),
      db.from('pmb_flat_tariff_references').select('*').eq('academic_year',year),
      db.from('config_versions').select('regular_matrix_revision,regular_generated_revision,ipi_installments').eq('id',versionId).single(),
    ]);
    const failure = q.find(result => result.error);
    if (failure?.error) { setError(failure.error.message); return; }
    setRegularOptions((q[0].data ?? []) as MatrixOption[]);
    setExtraOptions((q[1].data ?? []) as MatrixOption[]);
    const nextRegular: Record<string,RegularTariff> = {};
    for (const item of q[2].data ?? []) {
      const row = regularBlank(item.program_id,item.learning_mode,item.payment_mode);
      for (const field of regularNumeric) row[field] = item[field] == null ? '' : String(item[field]);
      row.first_bill_components = item.first_bill_components ?? ['ipi_first','spp_fixed'];
      row.starts_on=item.starts_on ?? ''; row.ends_on=item.ends_on ?? ''; row.terms=item.terms ?? '';
      nextRegular[regularKey(row.program_id,row.learning_mode,row.payment_mode)] = row;
    }
    setRegularRows(nextRegular);
    const nextRpl: Record<string,RplTariff> = {};
    for (const item of q[3].data ?? []) {
      const row = rplBlank(item.program_id);
      for (const field of rplNumeric) row[field] = item[field] == null ? '' : String(item[field]);
      row.starts_on=item.starts_on ?? ''; row.ends_on=item.ends_on ?? ''; row.requirements=item.requirements ?? '';
      nextRpl[row.program_id] = row;
    }
    setRplRows(nextRpl);
    const nextFlat: Record<string,FlatTariff> = {};
    for (const item of q[4].data ?? []) {
      const row = flatBlank(item.program_id,item.category);
      for (const field of flatNumeric) row[field] = item[field] == null ? '' : String(item[field]);
      row.starts_on=item.starts_on ?? ''; row.ends_on=item.ends_on ?? ''; row.terms=item.terms ?? '';
      nextFlat[flatKey(row.program_id,row.category)] = row;
    }
    setFlatRows(nextFlat);
    setRegularRefs((q[5].data ?? []) as RegularReference[]);
    setRplRefs((q[6].data ?? []) as RplReference[]);
    setFlatRefs((q[7].data ?? []) as FlatReference[]);
    setRevision(q[8].data?.regular_matrix_revision ?? 0);
    setGeneratedRevision(q[8].data?.regular_generated_revision ?? -1);
    const nextSchedule = (q[8].data?.ipi_installments ?? defaultIpiSchedule).map((item: {percent:number|string;semester:number|string}) => ({percent:String(item.percent),semester:String(item.semester)}));
    setIpiSchedule(nextSchedule); setSavedIpiSchedule(nextSchedule);
    setRegularDirty(false); setError('');
  },[db,versionId,year]);
  useEffect(() => { if (versionId) void load(); },[load,versionId]);

  const usesRegular = (program: Program, dimension: string) => program.degree === 'S1' && ['pathway','learning_mode','payment_mode'].includes(dimension);
  const enabled = (program: Program, dimension: string, key: string) =>
    (usesRegular(program,dimension) ? regularOptions : extraOptions)
      .some(row => row.program_id===program.id && row.dimension===dimension && row.option_key===key && row.enabled);

  async function toggle(program: Program, dimension: string, key: string, checked: boolean) {
    if (!draft) return;
    const regular = usesRegular(program,dimension);
    setBusy(true); setError(''); setMessage('');
    const { error: failure } = await db.rpc(regular ? 'admin_set_regular_matrix_option' : 'admin_set_pmb_matrix_extra_option', {
      p_version_id:versionId,p_program_id:program.id,p_dimension:dimension,p_option_key:key,p_enabled:checked,
    });
    setBusy(false);
    if (failure) { setError(failure.message); return; }
    const update = (current: MatrixOption[]) => [...current.filter(row => !(row.program_id===program.id && row.dimension===dimension && row.option_key===key)),
      { program_id:program.id, dimension, option_key:key, enabled:checked }];
    if (regular) setRegularOptions(update); else setExtraOptions(update);
    if (regular || program.degree==='S1' && (dimension==='class_type' && key==='regular' || dimension==='admission_scheme')) setRevision(current => current+1);
  }

  const columns = [
    { group:'Skema masuk',dimension:'admission_scheme',key:'non_rpl',label:'Non-RPL' },
    { group:'Skema masuk',dimension:'rpl_variant',key:'internal',label:'RPL Internal' },
    { group:'Skema masuk',dimension:'rpl_variant',key:'external',label:'RPL Eksternal' },
    ...selection.map(path => ({ group:'Dasar seleksi',dimension:'pathway',key:path.id,label:path.name })),
    { group:'Kanal daftar',dimension:'admission_channel',key:'partnership',label:'Kemitraan' },
    { group:'Kriteria',dimension:'applicant_criterion',key:'alumni',label:'Alumni' },
    { group:'Pembiayaan',dimension:'funding',key:'self',label:'Biaya sendiri' },
    { group:'Pembiayaan',dimension:'funding',key:'kipk',label:'KIP Kuliah' },
    { group:'Pembiayaan',dimension:'funding',key:'subsidy',label:'Subsidi' },
    { group:'Pembiayaan',dimension:'funding',key:'partnership',label:'Dibiayai mitra' },
    { group:'Kelas',dimension:'class_type',key:'regular',label:'Reguler' },
    { group:'Kelas',dimension:'class_type',key:'employee',label:'Karyawan' },
    ...modes.map(mode => ({ group:'Cara kuliah',dimension:'learning_mode',key:mode.key,label:mode.label })),
    ...payments.map(pay => ({ group:'Cara bayar',dimension:'payment_mode',key:pay.key,label:pay.label })),
  ];
  const groups = [...new Set(columns.map(column => column.group))];
  const activeRegular = s1.flatMap(program => {
    if (!enabled(program,'admission_scheme','non_rpl') || !enabled(program,'class_type','regular') || !selection.some(path => enabled(program,'pathway',path.id))) return [];
    return modes.filter(mode => enabled(program,'learning_mode',mode.key)).flatMap(mode =>
      payments.filter(pay => enabled(program,'payment_mode',pay.key)).map(pay => ({program,mode,pay})));
  });
  const regularRow = (program: Program, mode: string, pay: string) => {
    const saved = regularRows[regularKey(program.id,mode,pay)];
    if (saved) return saved;
    const ref = pay==='semester' ? regularRefs.find(item => item.program_id===program.id) : undefined;
    return { ...regularBlank(program.id,mode,pay),
      ipi_total_idr:ref ? String(ref.ipi_total_idr) : '',
      spp_fixed_idr:ref ? String(ref.spp_fixed_idr) : '',
      spp_variable_per_sks_idr:ref ? String(ref.spp_variable_per_sks_idr) : '',
      assumed_sks:ref ? String(ref.assumed_sks) : '' };
  };
  const rplRow = (program: Program) => {
    if (rplRows[program.id]) return rplRows[program.id];
    const ref = rplRefs.find(item => item.program_id===program.id);
    return ref ? { ...rplBlank(program.id), registration_fee_idr:String(ref.registration_fee_idr),
      student_fee_idr:String(ref.student_fee_idr),spp_monthly_idr:String(ref.spp_monthly_idr),
      anvulen_internal_per_sks_idr:String(ref.anvulen_internal_per_sks_idr),
      anvulen_external_per_sks_idr:String(ref.anvulen_external_per_sks_idr) } : rplBlank(program.id);
  };
  const flatConfigs = [
    ...s2.map(program => ({program,category:'s2',label:'S2'})),
    ...s1.filter(program => enabled(program,'class_type','employee') || flatRefs.some(ref => ref.program_id===program.id && ref.category==='employee'))
      .map(program => ({program,category:'employee',label:'Karyawan'})),
  ];
  const flatRow = (program: Program, category: string) => {
    const saved = flatRows[flatKey(program.id,category)];
    if (saved) return saved;
    const ref = flatRefs.find(item => item.program_id===program.id && item.category===category);
    return ref ? { ...flatBlank(program.id,category),monthly_idr:String(ref.monthly_idr),
      assumed_months:String(ref.assumed_months),estimated_total_idr:String(ref.estimated_total_idr) } : flatBlank(program.id,category);
  };

  function editRegular(id: string, row: RegularTariff, field: keyof RegularTariff, value: string) {
    setRegularRows(current => ({ ...current,[id]:{ ...(current[id] ?? row),[field]:value } }));
    setRegularDirty(true); setMessage('');
  }
  function toggleFirstBillComponent(id: string, row: RegularTariff, component: string, checked: boolean) {
    const current = regularRows[id] ?? row;
    const next = checked ? [...current.first_bill_components,component] : current.first_bill_components.filter(item=>item!==component);
    setRegularRows(rows=>({...rows,[id]:{...current,first_bill_components:next}}));
    setRegularDirty(true); setMessage('');
  }
  function editRpl(id: string, row: RplTariff, field: keyof RplTariff, value: string) {
    setRplRows(current => ({ ...current,[id]:{ ...(current[id] ?? row),[field]:value } })); setMessage('');
  }
  function editFlat(id: string, row: FlatTariff, field: keyof FlatTariff, value: string) {
    setFlatRows(current => ({ ...current,[id]:{ ...(current[id] ?? row),[field]:value } })); setMessage('');
  }
  const validDates = (rows: { starts_on:string; ends_on:string }[]) => rows.every(row => !row.starts_on || !row.ends_on || row.starts_on<=row.ends_on);
  const serialise = <T extends object>(row: T, fields: readonly (keyof T)[]) => ({ ...row,
    ...Object.fromEntries(fields.map(field => [field,asNumber(String(row[field] ?? ''))])),
    starts_on:'starts_on' in row ? row.starts_on || null : null,
    ends_on:'ends_on' in row ? row.ends_on || null : null,
  });

  async function saveInstallmentPolicy() {
    const amounts=ipiSchedule.map(item => Number(item.percent));
    const semesters=ipiSchedule.map(item => Number(item.semester));
    if (!ipiSchedule.length || ipiSchedule.length>12 || ipiSchedule.some(item => item.percent==='')
      || amounts.some(amount => !Number.isFinite(amount) || amount<=0 || amount>100 || Math.round(amount*100)!==amount*100)
      || semesters[0]!==1 || semesters.some((semester,index) => !Number.isInteger(semester) || semester<1 || semester>8 || index>0 && semester<semesters[index-1])
      || Math.round(amounts.reduce((sum,amount)=>sum+amount,0)*100)!==10000) {
      setError('Isi 1–12 angsuran dengan persentase positif (maksimal 2 desimal), total tepat 100%, dan semester berurutan mulai dari semester 1.');
      return;
    }
    setBusy(true); setError(''); setMessage('');
    const { error:failure }=await db.rpc('admin_set_ipi_installment_schedule',{
      p_version_id:versionId,p_schedule:ipiSchedule.map(item => ({percent:Number(item.percent),semester:Number(item.semester)})),
    });
    setBusy(false);
    if (failure) { setError(failure.message); return; }
    setSavedIpiSchedule(ipiSchedule.map(item=>({...item})));
    setRevision(current=>current+1);
    setMessage('Rumus angsuran tersimpan pada versi draft. Penawaran perlu disusun ulang sebelum terbit.');
  }

  async function saveRegular() {
    const rows=activeRegular.map(({program,mode,pay}) => regularRow(program,mode.key,pay.key));
    if (JSON.stringify(ipiSchedule)!==JSON.stringify(savedIpiSchedule)) {
      setError('Simpan jadwal angsuran IPI terlebih dahulu.'); return;
    }
    if (!validDates(rows)) { setError('Rentang tanggal Reguler tidak valid.'); return; }
    if (rows.some(row=>!row.first_bill_components.length)) { setError('Pilih sedikitnya satu komponen tagihan pertama pada setiap baris tarif.'); return; }
    setBusy(true); setError(''); setMessage('');
    const { error:failure }=await db.rpc('admin_save_regular_matrix_tariffs',{
      p_version_id:versionId,p_rows:rows.map(row => serialise(row,regularNumeric)),
    });
    setBusy(false);
    if (failure) { setError(failure.message); return; }
    setRegularRows(current => Object.fromEntries([...Object.entries(current),...rows.map(row => [regularKey(row.program_id,row.learning_mode,row.payment_mode),row])]));
    setRegularDirty(false); setRevision(current => current+1);
    setMessage(`${rows.length} baris tarif Reguler tersimpan di draft.`);
  }
  async function saveRpl() {
    const rows=s1.map(rplRow).filter(row => rplNumeric.some(field => row[field] !== '') || row.starts_on || row.ends_on || row.requirements);
    if (!validDates(rows)) { setError('Rentang tanggal RPL tidak valid.'); return; }
    setBusy(true); setError(''); setMessage('');
    const { error:failure }=await db.rpc('admin_save_pmb_rpl_tariffs',{
      p_version_id:versionId,p_rows:rows.map(row => serialise(row,rplNumeric)),
    });
    setBusy(false);
    if (failure) { setError(failure.message); return; }
    setRplRows(current => ({...current,...Object.fromEntries(rows.map(row => [row.program_id,row]))}));
    setMessage(`${rows.length} baris tarif RPL tersimpan di draft.`);
  }
  async function saveFlat() {
    const rows=flatConfigs.map(({program,category}) => flatRow(program,category)).filter(row => flatNumeric.some(field => row[field] !== '') || row.starts_on || row.ends_on || row.terms);
    if (!validDates(rows)) { setError('Rentang tanggal tarif flat tidak valid.'); return; }
    setBusy(true); setError(''); setMessage('');
    const { error:failure }=await db.rpc('admin_save_pmb_flat_tariffs',{
      p_version_id:versionId,p_rows:rows.map(row => serialise(row,flatNumeric)),
    });
    setBusy(false);
    if (failure) { setError(failure.message); return; }
    setFlatRows(current => ({...current,...Object.fromEntries(rows.map(row => [flatKey(row.program_id,row.category),row]))}));
    setMessage(`${rows.length} baris tarif S2/Karyawan tersimpan di draft.`);
  }
  async function generateRegular() {
    if (regularDirty) { setError('Simpan tarif Reguler yang baru diubah dahulu.'); return; }
    if (JSON.stringify(ipiSchedule)!==JSON.stringify(savedIpiSchedule)) {
      setError('Simpan kebijakan angsuran yang baru diubah dahulu.'); return;
    }
    const required: { field: keyof RegularTariff; label: string }[] = [
      {field:'ipi_total_idr',label:'IPI/SPA total'},
      {field:'spp_fixed_idr',label:'SPP tetap'},
      {field:'spp_variable_per_sks_idr',label:'SPP variabel per SKS'},
      {field:'assumed_sks',label:'asumsi SKS'},
      {field:'registration_fee_idr',label:'biaya pendaftaran'},
      {field:'starts_on',label:'tanggal mulai'},
      {field:'ends_on',label:'tanggal akhir'},
    ];
    for (const {program,mode,pay} of activeRegular) {
      const row=regularRow(program,mode.key,pay.key);
      const missing=required.filter(item => row[item.field]==='').map(item => item.label);
      if (missing.length) {
        setError(`Lengkapi ${program.name} · ${mode.label} · ${pay.label}: ${missing.join(', ')}. Draft tarif boleh disimpan meskipun belum lengkap.`);
        return;
      }
    }
    setBusy(true); setError(''); setMessage('');
    const { data,error:failure }=await db.rpc('admin_generate_regular_matrix_offers',{p_version_id:versionId});
    setBusy(false);
    if (failure) { setError(failure.message); return; }
    setGeneratedRevision(revision); await onGenerated();
    setMessage(`${data ?? 0} penawaran Reguler disusun pada draft. Tarif RPL dan S2 masih dicatat terpisah.`);
  }

  return <section className="admin-panel regular-matrix-panel matrix-comparison">
    <div className="admin-panel-title"><div><h2>Matriks pengaturan PMB</h2><p>Lihat perbedaan antarprodi, buka opsi dengan centang, lalu atur tarif dalam tabel.</p></div><span className={`admin-state ${draft?'draft':'published'}`}>{draft?'Draft':'Baca saja'}</span></div>
    <div className="matrix-tabs"><button type="button" className={tab==='availability'?'active':''} onClick={() => setTab('availability')}>1 · Ketersediaan</button><button type="button" className={tab==='tariffs'?'active':''} onClick={() => setTab('tariffs')}>2 · Biaya</button></div>
    {tab==='availability' ? <>
      <p className="matrix-note">Satu baris per prodi. Skema masuk, dasar seleksi, kanal, kriteria, pembiayaan, dan cara kuliah diatur terpisah. Centang menyimpan ketersediaan pada draft, belum membuka pendaftaran publik.</p>
      <div className="matrix-scroll"><table className="regular-matrix"><thead><tr><th className="matrix-program" rowSpan={2}>Program studi</th>{groups.map(group => <th key={group} colSpan={columns.filter(column => column.group===group).length}>{group}</th>)}</tr><tr>{columns.map(column => <th key={`${column.dimension}-${column.key}`}>{column.label}</th>)}</tr></thead><tbody>{programs.map(program => <tr key={program.id}><th className="matrix-program" scope="row">{program.name}<small>{program.degree}</small></th>{columns.map(column => {
        return <td key={`${program.id}-${column.dimension}-${column.key}`}><label className="matrix-check"><input type="checkbox" aria-label={`${program.name} · ${column.group} · ${column.label}`} disabled={!draft || busy} checked={enabled(program,column.dimension,column.key)} onChange={event => void toggle(program,column.dimension,column.key,event.target.checked)} /></label></td>;
      })}</tr>)}</tbody></table></div>
      <p className="matrix-hint">Rapor, UTBK, TKA, prestasi, dan tes adalah dasar seleksi. Kemitraan adalah kanal; Alumni adalah kriteria. Penawaran otomatis saat ini hanya untuk Non-RPL dengan biaya sendiri. Tarif KIP, subsidi, mitra, dan asesmen RPL memerlukan kebijakan biaya tersendiri sebelum diterbitkan.</p>
    </> : <>
      <div className="matrix-section-heading"><h3>S1 Reguler — IPI/SPA dan SPP</h3><p>Angka SK 358 menjadi acuan awal skema semesteran. Biaya daftar diisi sesuai keputusan PMB. Angsuran dan total semester pertama dihitung otomatis.</p></div>
      <div className="matrix-policy">
        <div className="matrix-policy-heading"><div><strong>Jadwal pembayaran IPI/SPA</strong><p>Berlaku untuk tarif S1 Reguler dalam versi {versionLabel}. Isi persentase setiap angsuran; totalnya harus 100%.</p></div><span>{ipiSchedule.length} angsuran</span></div>
        <div className="matrix-policy-body"><div className="matrix-installments">
          <div className="matrix-installment-labels"><span>Angsuran</span><span>Bagian dari IPI</span><span>Semester</span><span></span></div>
          {ipiSchedule.map((item,index) => <div className="matrix-installment-row" key={index}>
            <strong>{index+1}</strong>
            <label><span className="matrix-mobile-label">Bagian dari IPI</span><input aria-label={`Persentase angsuran ${index+1}`} type="number" min="0.01" max="100" step="0.01" disabled={!draft || busy} value={item.percent} onChange={event=>setIpiSchedule(current=>current.map((row,i)=>i===index?{...row,percent:event.target.value}:row))} /><span>%</span></label>
            <label><span className="matrix-mobile-label">Semester</span><select aria-label={`Semester angsuran ${index+1}`} disabled={!draft || busy} value={item.semester} onChange={event=>setIpiSchedule(current=>current.map((row,i)=>i===index?{...row,semester:event.target.value}:row))}>{Array.from({length:8},(_,i)=><option key={i+1} value={i+1}>{i+1}</option>)}</select></label>
            {draft && <button type="button" className="matrix-remove-installment" aria-label={`Hapus angsuran ${index+1}`} disabled={busy || ipiSchedule.length===1} onClick={()=>setIpiSchedule(current=>current.filter((_,i)=>i!==index))}>Hapus</button>}
          </div>)}
          <div className="matrix-installment-footer"><span className={Math.round(ipiSchedule.reduce((sum,item)=>sum+Number(item.percent||0),0)*100)===10000?'complete':'incomplete'}>Total IPI: {new Intl.NumberFormat('id-ID',{maximumFractionDigits:2}).format(ipiSchedule.reduce((sum,item)=>sum+Number(item.percent||0),0))}% dari 100%</span><div>{draft && <button type="button" className="matrix-add-installment" disabled={busy || ipiSchedule.length>=12} onClick={()=>setIpiSchedule(current=>[...current,{percent:'',semester:current.at(-1)?.semester??'1'}])}>+ Tambah angsuran</button>}{draft && <button type="button" disabled={busy || JSON.stringify(ipiSchedule)===JSON.stringify(savedIpiSchedule)} onClick={() => void saveInstallmentPolicy()}>Simpan jadwal</button>}</div></div>
        </div>
        <aside className="matrix-policy-note"><strong>Cara menghitung</strong><p><b>Tagihan pertama</b><br />Komponennya dipilih pada tiap baris tarif melalui tombol Atur.</p><p><b>Total semester 1</b><br />Seluruh bagian IPI semester 1 + SPP tetap + SPP variabel.</p><small>Semester pada jadwal ini dipakai untuk proyeksi. Tanggal tagihan berikutnya diatur terpisah.</small></aside></div>
      </div>
      <div className="matrix-scroll"><table className="regular-matrix matrix-price-table"><thead><tr><th className="matrix-program" rowSpan={2}>Program / skema</th><th colSpan={4}>Komponen sesuai SK</th><th colSpan={3}>Kebijakan tagihan</th><th rowSpan={2}>Periode &amp; syarat</th></tr><tr>{['IPI total','SPP tetap / sem.','SPP variabel / SKS','Asumsi SKS','Biaya daftar','Tagihan pertama','Total semester 1'].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{activeRegular.map(({program,mode,pay}) => {
        const id=regularKey(program.id,mode.key,pay.key), row=regularRow(program,mode.key,pay.key);
        const saved=Boolean(regularRows[id]);
        const amounts=regularAmounts(row,ipiSchedule);
        return <tr key={id}><th className="matrix-program" scope="row">{program.name}<small>{mode.label} · {pay.label}{!saved && pay.key==='semester' ? ' · acuan SK' : ''}</small></th>{regularNumeric.map(field => <td key={field}><MoneyCell label={`${program.name} ${mode.label} ${pay.label} ${field}`} value={row[field]} disabled={!draft || busy} integer={field==='assumed_sks'} onChange={value => editRegular(id,row,field,value)} /></td>)}<td><output className="matrix-calculated" aria-label={`${program.name} angsuran pertama`}>{amounts?.first != null ? displayNumber(String(amounts.first)) : '—'}</output></td><td><output className="matrix-calculated" aria-label={`${program.name} total semester pertama`}>{amounts?.semester != null ? displayNumber(String(amounts.semester)) : '—'}</output></td><td><details className="matrix-row-details"><summary>Atur tagihan &amp; periode</summary><fieldset className="matrix-first-bill"><legend>Komponen tagihan pertama</legend>{[['ipi_first','IPI/SPA angsuran 1'],['spp_fixed','SPP tetap'],['spp_variable','SPP variabel semester 1']].map(([key,label])=><label key={key}><input type="checkbox" disabled={!draft || busy} checked={row.first_bill_components.includes(key)} onChange={e=>toggleFirstBillComponent(id,row,key,e.target.checked)} />{label}</label>)}<small>Jatuh tempo 30 hari setelah dinyatakan diterima. Biaya daftar ditagih terpisah saat mendaftar.</small></fieldset><label>Mulai berlaku<PemilihWaktu type="date" disabled={!draft || busy} value={row.starts_on} onChange={e => editRegular(id,row,'starts_on',e.target.value)} /></label><label>Akhir berlaku<PemilihWaktu type="date" disabled={!draft || busy} min={row.starts_on || undefined} value={row.ends_on} onChange={e => editRegular(id,row,'ends_on',e.target.value)} /></label><label>Syarat / deskripsi<textarea disabled={!draft || busy} value={row.terms} onChange={e => editRegular(id,row,'terms',e.target.value)} /></label></details></td></tr>;
      })}{!activeRegular.length && <tr><td colSpan={9}>Centang Non-RPL, kelas Reguler, dasar seleksi, cara kuliah, dan cara bayar pada tab Ketersediaan.</td></tr>}</tbody></table></div>
      {draft && activeRegular.length>0 && <div className="matrix-actions"><button disabled={busy} onClick={() => void saveRegular()}>Simpan tarif Reguler</button><button className="publish-button" disabled={busy || regularDirty} onClick={() => void generateRegular()}>Susun penawaran ke draft ↗</button></div>}

      <div className="matrix-section-heading"><h3>S2 dan kelas Karyawan — tarif bulanan</h3><p>SK 358 memberi tarif flat. Masa studi 48 bulan untuk kelas Karyawan adalah asumsi pada lampiran.</p></div>
      <div className="matrix-scroll"><table className="regular-matrix matrix-price-table"><thead><tr><th className="matrix-program">Program / kelas</th><th>Per bulan</th><th>Asumsi bulan</th><th>Proyeksi sampai lulus</th><th>Periode &amp; syarat</th></tr></thead><tbody>{flatConfigs.map(({program,category,label}) => {
        const id=flatKey(program.id,category),row=flatRow(program,category),saved=Boolean(flatRows[id]);
        return <tr key={id}><th className="matrix-program" scope="row">{program.name}<small>{label}{!saved && flatRefs.some(ref => ref.program_id===program.id && ref.category===category) ? ' · acuan SK' : ''}</small></th>{flatNumeric.map(field => <td key={field}><MoneyCell label={`${program.name} ${label} ${field}`} value={row[field]} disabled={!draft || busy} integer={field==='assumed_months'} onChange={value => editFlat(id,row,field,value)} /></td>)}<td><details className="matrix-row-details"><summary>Atur</summary><label>Mulai berlaku<PemilihWaktu type="date" disabled={!draft || busy} value={row.starts_on} onChange={e => editFlat(id,row,'starts_on',e.target.value)} /></label><label>Akhir berlaku<PemilihWaktu type="date" disabled={!draft || busy} min={row.starts_on || undefined} value={row.ends_on} onChange={e => editFlat(id,row,'ends_on',e.target.value)} /></label><label>Syarat<input disabled={!draft || busy} value={row.terms} onChange={e => editFlat(id,row,'terms',e.target.value)} /></label></details></td></tr>;
      })}</tbody></table></div>
      {draft && <div className="matrix-actions"><button disabled={busy} onClick={() => void saveFlat()}>Simpan tarif S2/Karyawan</button></div>}

      <div className="matrix-section-heading"><h3>RPL — Internal dan Eksternal</h3><p>Biaya daftar, kemahasiswaan, dan SPP bulanan sama; tarif Anvulen per SKS berbeda. Total Anvulen baru pasti setelah asesmen jumlah SKS.</p></div>
      <div className="matrix-scroll"><table className="regular-matrix matrix-price-table"><thead><tr><th className="matrix-program" rowSpan={2}>Program studi</th><th colSpan={3}>Biaya bersama</th><th colSpan={2}>Anvulen per SKS</th><th rowSpan={2}>Periode &amp; syarat</th></tr><tr>{['Biaya daftar','Kemahasiswaan','SPP / bulan','Internal','Eksternal'].map(label => <th key={label}>{label}</th>)}</tr></thead><tbody>{s1.map(program => {
        const row=rplRow(program),saved=Boolean(rplRows[program.id]),hasRef=rplRefs.some(ref => ref.program_id===program.id);
        return <tr key={program.id}><th className="matrix-program" scope="row">{program.name}<small>{saved?'Tarif draft':hasRef?'Acuan SK':'Belum tercantum pada SK'}</small></th>{rplNumeric.map(field => <td key={field}><MoneyCell label={`${program.name} RPL ${field}`} value={row[field]} disabled={!draft || busy} onChange={value => editRpl(program.id,row,field,value)} /></td>)}<td><details className="matrix-row-details"><summary>Atur</summary><label>Mulai berlaku<PemilihWaktu type="date" disabled={!draft || busy} value={row.starts_on} onChange={e => editRpl(program.id,row,'starts_on',e.target.value)} /></label><label>Akhir berlaku<PemilihWaktu type="date" disabled={!draft || busy} min={row.starts_on || undefined} value={row.ends_on} onChange={e => editRpl(program.id,row,'ends_on',e.target.value)} /></label><label>Syarat dokumen<textarea disabled={!draft || busy} value={row.requirements} onChange={e => editRpl(program.id,row,'requirements',e.target.value)} /></label></details></td></tr>;
      })}</tbody></table></div>
      {draft && <div className="matrix-actions"><button disabled={busy} onClick={() => void saveRpl()}>Simpan tarif RPL</button></div>}
      <p className="matrix-hint">Tarif S2, Karyawan, dan RPL tersimpan sebagai rancangan admin. Penawaran dan simulasi publik untuk kategori tersebut menunggu alur asesmen serta penagihan yang disahkan.</p>
    </>}
    {draft && <div className="matrix-status"><strong>{revision===0?'Belum ada pilihan Reguler':generatedRevision===revision?'Penawaran Reguler selaras':'Penawaran Reguler perlu disusun ulang'}</strong><span>Centang dan tarif draft tidak langsung tampil ke calon.</span></div>}
    {message && <div className="pmb-alert" role="status">{message}</div>}{error && <div className="desk-error" role="alert">{error}</div>}
  </section>;
}

