'use client';

import {ChevronDown} from 'lucide-react';
import styles from './PemilihWaktu.module.css';

export function PemilihTahun({value, onChange, min, max, error, describedBy}: {
  value: string; onChange: (value: string) => void; min: number; max?: number;
  error?: boolean; describedBy?: string;
}) {
  const akhir = Math.max(new Date().getFullYear(), Number(value) || 0);
  const tahun = Array.from({length: (max ?? new Date().getFullYear()) - min + 1}, (_, i) => (max ?? new Date().getFullYear()) - i);
  if (!max && akhir > tahun[0]) tahun.unshift(akhir);
  return <span className={styles.field}>
    <input name="tahun_lulus" aria-label="Tahun lulus" aria-invalid={error || undefined} aria-describedby={describedBy}
      inputMode="numeric" pattern="[0-9]{4}" maxLength={4} placeholder="TTTT" value={value}
      onChange={e => {if (/^\d{0,4}$/.test(e.target.value)) onChange(e.target.value)}}/>
    <span className={styles.pilih}><ChevronDown size={16} aria-hidden="true"/>
      <select aria-label="Pilih tahun lulus dari daftar" value={tahun.includes(Number(value)) ? value : ''}
        onChange={e => onChange(e.target.value)}>
        <option value="">Pilih tahun</option>{tahun.map(t => <option key={t}>{t}</option>)}
      </select>
    </span>
  </span>;
}
