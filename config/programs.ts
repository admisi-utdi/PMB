export type Program = {
  id: string;
  name: string;
  degree: 'S1' | 'S2';
  accreditation: string;
  summary: string;
  careers: string[];
  subjects: string[];
  href: string;
};

// Ringkasan editorial dari laman resmi UTDI. Bidang belajar bukan nama mata kuliah resmi.
// Sumber akreditasi: https://akademik.utdi.ac.id/fakultas?slug=fakultas-ti
// dan https://akademik.utdi.ac.id/fakultas?slug=fakultas-mb
export const PROGRAMS: Program[] = [
  {
    id: 'informatika', name: 'Informatika', degree: 'S1', accreditation: 'Baik Sekali',
    summary: 'Bangun aplikasi dan solusi cerdas untuk kebutuhan dunia digital.',
    careers: ['Pengembang perangkat lunak', 'Perekayasa AI', 'Spesialis keamanan siber'],
    subjects: ['Rekayasa perangkat lunak', 'Kecerdasan buatan', 'Pembelajaran mesin', 'Komputasi awan'],
    href: 'https://www.utdi.ac.id/site/study/8/informatika-s1',
  },
  {
    id: 'sistem-informasi', name: 'Sistem Informasi', degree: 'S1', accreditation: 'Baik Sekali',
    summary: 'Hubungkan kebutuhan organisasi dengan teknologi dan data.',
    careers: ['Analis bisnis TI', 'Konsultan ERP', 'Analis data'],
    subjects: ['Sistem perusahaan (ERP)', 'Intelijen bisnis', 'Analitik data', 'Tata kelola TI'],
    href: 'https://akademik.utdi.ac.id/fakultas?slug=fakultas-ti',
  },
  {
    id: 'teknik-komputer', name: 'Teknik Komputer', degree: 'S1', accreditation: 'Baik Sekali',
    summary: 'Padukan perangkat, jaringan, dan sistem cerdas yang saling terhubung.',
    careers: ['Administrator jaringan', 'Perekayasa perangkat IoT', 'Administrator sistem'],
    subjects: ['Jaringan komputer', 'Keamanan sistem', 'Internet of Things', 'Mikrokontroler'],
    href: 'https://tks.utdi.ac.id/',
  },
  {
    id: 'bisnis-digital', name: 'Bisnis Digital', degree: 'S1', accreditation: 'Baik Sekali',
    summary: 'Kembangkan usaha dengan strategi bisnis dan teknologi digital.',
    careers: ['Perancang strategi bisnis digital', 'Spesialis pemasaran digital', 'Pendiri usaha rintisan'],
    subjects: ['Perdagangan elektronik', 'Pemasaran digital', 'Teknologi finansial', 'Pengembangan usaha rintisan'],
    href: 'https://www.utdi.ac.id/site/study/548/bisnis-digital-s1',
  },
  {
    id: 'manajemen-ritel', name: 'Manajemen Ritel', degree: 'S1', accreditation: 'Baik',
    summary: 'Kelola pengalaman belanja dan operasional bisnis ritel modern.',
    careers: ['Manajer operasional ritel', 'Analis rantai pasok', 'Manajer kategori produk'],
    subjects: ['Pengelolaan ritel', 'Perdagangan lintas kanal', 'Rantai pasok digital', 'Penataan produk'],
    href: 'https://akademik.utdi.ac.id/fakultas?slug=fakultas-mb',
  },
  {
    id: 'teknologi-informasi', name: 'Teknologi Informasi', degree: 'S2', accreditation: 'Unggul',
    summary: 'Perdalam teknologi dan analisis data untuk mendukung keputusan organisasi.',
    // Contoh peran terkait bidang keahlian, bukan jaminan pekerjaan atau profil lulusan resmi.
    careers: ['Perekayasa data', 'Ilmuwan data', 'Konsultan teknologi informasi'],
    subjects: ['Teknologi perangkat lunak', 'Rekayasa data', 'Sains data', 'Sistem pendukung keputusan'],
    href: 'https://www.utdi.ac.id/site/study/550/magister-teknologi-informasi-s2',
  },
];
