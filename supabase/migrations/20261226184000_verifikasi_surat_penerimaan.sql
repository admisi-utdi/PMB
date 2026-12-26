-- Token acak pada QR memungkinkan validasi surat tanpa membuka data sensitif calon.
alter table public.surat_penerimaan_pmb
 add column verifikasi_token uuid not null default gen_random_uuid(),
 add column versi_pdf integer not null default 1;

create unique index surat_penerimaan_verifikasi_token_idx
 on public.surat_penerimaan_pmb(verifikasi_token);
