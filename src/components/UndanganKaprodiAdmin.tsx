'use client';

import Link from 'next/link';

export function UndanganKaprodiAdmin(){
 return <section className="v2-panel"><h2>Tambah akun Kaprodi RPL</h2>
  <p>Kaprodi membuat akun melalui formulir PMB dan mengonfirmasi email. Setelah akun muncul dalam daftar pengguna, Admin menetapkan akses prodi pada menu Admin RPL.</p>
  <Link className="v2-primary" href="/buat-akun" target="_blank" rel="noopener noreferrer">Buka formulir buat akun</Link>
 </section>;
}

