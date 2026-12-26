# Indikator pemuatan PMB

| Komponen | Penggunaan |
| --- | --- |
| `SkeletonLoader` | Memuat akses dan data awal halaman portal. Menjaga bentuk halaman saat data belum siap. |
| `OrbitDotProvider` + `useOrbitBusy` | Proses simpan, kirim, atau tindakan asinkron yang sedang dipakai pada alur calon dan petugas. Warna mengikuti tema aktif. |
| `BrandedLoad` | Modal berlogo UTDI untuk proses khusus. Komponen sudah tersedia, tetapi belum dipasang pada alur mana pun. |

Contoh penggunaan nanti:

```tsx
import {BrandedLoad} from '@/components/BrandedLoad';

<BrandedLoad open={sedangMemproses} title="Menyiapkan dokumen" message="Dokumen sedang dibuat." />
```
