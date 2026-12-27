export type ThemeId = 'nordic-blue' | 'fresh-digital' | 'utdi' | 'hut-ri' | 'ramadan' | 'dies-natalis' | 'akhir-tahun' | 'festive-lilac';

export interface ThemeDefinition {
  id: ThemeId;
  label: string;
  description: string;
  /** Jadwal aktif otomatis, format MM-DD. Kosong berarti tidak aktif otomatis. */
  schedule?: { start: string; end: string };
  assets?: {
    heroOrnament?: string;
    logoVariant?: string;
    heroBadge?: string;
  };
}

export const DEFAULT_THEME: ThemeId = 'utdi';

export const THEMES: ThemeDefinition[] = [
  {id:'fresh-digital',label:'Fresh Digital',description:'Navy dan lime, segar, modern, dan mudah dibaca.'},
  {id:'nordic-blue',label:'Nordic Blue',description:'Biru fjord, biru es, dan tombol steel.'},
  {
    id: 'utdi',
    label: 'UTDI (Default)',
    description: 'Navy & oranye — identitas resmi UTDI.',
  },
  {
    id: 'hut-ri',
    label: 'HUT RI — Merah Putih',
    description: 'Dipakai sekitar 17 Agustus.',
    schedule: { start: '08-01', end: '08-31' },
    assets: {
      heroOrnament: '/themes/hut-ri/ornament.svg',
      heroBadge: 'Dirgahayu Republik Indonesia',
    },
  },
  {
    id: 'ramadan',
    label: 'Ramadan & Idulfitri',
    description: 'Hijau zamrud & emas.',
    // Jadwal Ramadan bergeser tiap tahun; diisi admin pada tahap pengaturan tema.
  },
  {
    id: 'dies-natalis',
    label: 'Dies Natalis UTDI',
    description: 'Putih dan oranye seimbang, tombol navy.',
  },
  {
    id: 'akhir-tahun',
    label: 'Akhir Tahun',
    description: 'Putih salju, hijau tua, dan merah Natal.',
    schedule: { start: '12-15', end: '01-07' },
  },
  {
    id: 'festive-lilac',
    label: 'Festive Lilac',
    description: 'Lilac, ungu tua, dan biru peacock untuk suasana akhir tahun.',
  },
];
