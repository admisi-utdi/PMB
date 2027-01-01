export type ThemeId = 'nordic-blue' | 'fresh-digital' | 'utdi' | 'hut-ri' | 'ramadan' | 'dies-natalis' | 'akhir-tahun' | 'festive-lilac' | 'heritage-clay'
  | 'crimson-candy' | 'aqua-splash-coral' | 'burgundy-lime';

interface ThemeDefinition {
  id: ThemeId;
  label: string;
  description: string;
  assets?: {
    heroOrnament?: string;
    logoVariant?: string;
    heroBadge?: string;
  };
}

export const DEFAULT_THEME: ThemeId = 'utdi';

export const THEMES: ThemeDefinition[] = [
  {id:'heritage-clay',label:'Heritage Clay',description:'Porcelain hangat, Deep Earth, dan Terracotta Clay dengan Digital Kawung pada hero.'},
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
    assets: {
      heroOrnament: '/themes/hut-ri/ornament.svg',
      heroBadge: 'Dirgahayu Republik Indonesia',
    },
  },
  {
    id: 'ramadan',
    label: 'Ramadan & Idulfitri',
    description: 'Hijau zamrud & emas.',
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
  },
  {
    id: 'festive-lilac',
    label: 'Festive Lilac',
    description: 'Lilac, ungu tua, dan biru peacock untuk suasana akhir tahun.',
  },
  {
    id: 'crimson-candy',
    label: 'Crimson Candy',
    description: 'Merah crimson dengan latar merah muda lembut dan tombol pink.',
  },
  {
    id: 'aqua-splash-coral',
    label: 'Aqua Splash Coral',
    description: 'Aqua terang dengan teks biru laut dan tombol koral.',
  },
  {
    id: 'burgundy-lime',
    label: 'Burgundy Lime',
    description: 'Burgundy dengan latar putih gading dan aksen hijau limau.',
  },
];
