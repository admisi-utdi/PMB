const configured = process.env.SITE_URL || 'https://pmb-xi.vercel.app';
export const SITE_URL = new URL(configured).origin;
export const INDEXING_ENABLED = process.env.PMB_ALLOW_INDEXING === 'true' && process.env.VERCEL_ENV !== 'preview';
export const SITE_TITLE = 'PMB UTDI — Pendaftaran Mahasiswa Baru';
export const SITE_DESCRIPTION = 'Kenali prodi, jalur masuk, beasiswa, dan simulasi biaya kuliah UTDI Yogyakarta. Pelajari syarat serta alur pendaftaran mahasiswa baru.';
export const PRIVATE_PATHS = ['/admin','/operator','/calon','/admisi','/masuk','/auth','/pendaftaran','/dashboard','/dev'];
