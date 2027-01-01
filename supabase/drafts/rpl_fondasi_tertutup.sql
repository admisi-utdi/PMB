-- DRAF: belum diterapkan. Selaraskan migrasi PMB yang tertunda sebelum dipindah ke migrations/.
begin;

create table pmb_private.rpl_pengaturan (
  kunci boolean primary key default true check (kunci),
  aktif boolean not null default false,
  template_transkrip_ref text
);
insert into pmb_private.rpl_pengaturan (aktif) values (false);

create table pmb_private.rpl_akses_prodi (
  pengguna_id uuid not null references public.pengguna(id),
  kode_prodi text not null references public.program_studi(kode),
  aktif boolean not null default true,
  primary key (pengguna_id, kode_prodi)
);

create table pmb_private.rpl_kurikulum (
  id uuid primary key default gen_random_uuid(),
  kode_prodi text not null references public.program_studi(kode),
  nama_versi text not null check (btrim(nama_versi) <> ''),
  versi_resmi text,
  sks_dasar integer not null check (sks_dasar > 0),
  status text not null default 'rancangan' check (status in ('rancangan','terbit','arsip')),
  sumber text,
  dibuat_pada timestamptz not null default now(),
  terbit_pada timestamptz,
  unique (id, kode_prodi),
  unique (kode_prodi, nama_versi),
  check (status <> 'terbit' or terbit_pada is not null)
);
create unique index rpl_satu_kurikulum_terbit_per_prodi
  on pmb_private.rpl_kurikulum (kode_prodi) where status = 'terbit';

create table pmb_private.rpl_mata_kuliah (
  id uuid primary key default gen_random_uuid(),
  kurikulum_id uuid not null references pmb_private.rpl_kurikulum(id),
  kode text not null check (kode = upper(btrim(kode)) and kode <> ''),
  nama text not null check (btrim(nama) <> ''),
  sks integer not null check (sks >= 0),
  semester integer check (semester > 0),
  sifat text check (sifat in ('wajib','pilihan')),
  aktif boolean not null default true,
  unique (kurikulum_id, kode),
  unique (id, kurikulum_id, sks)
);

create table pmb_private.rpl_sumber_mata_kuliah (
  id uuid primary key default gen_random_uuid(),
  kurikulum_id uuid not null references pmb_private.rpl_kurikulum(id),
  kode_asal text not null,
  sumber text not null,
  lokasi text not null,
  nilai_asal jsonb not null check (jsonb_typeof(nilai_asal) = 'object'),
  catatan_koreksi text,
  dikoreksi_oleh uuid references public.pengguna(id),
  dikoreksi_pada timestamptz,
  unique (kurikulum_id, sumber, lokasi)
);

create table pmb_private.rpl_pengajuan (
  id uuid primary key default gen_random_uuid(),
  pendaftaran_id uuid unique references public.pendaftaran(id),
  pengguna_id uuid not null references public.pengguna(id),
  kode_prodi text not null references public.program_studi(kode),
  kurikulum_id uuid,
  status text not null default 'draf' check (status in (
    'draf','validasi_biaya_pendaftaran','menunggu_berkas','verifikasi_berkas',
    'revisi_berkas','asesmen','hasil_kaprodi','menunggu_tanggapan',
    'peninjauan','disetujui','tagihan_registrasi','lunas','nim_terbit'
  )),
  kasus_a1 text check (kasus_a1 in ('lulusan','pindahan','mengundurkan_diri')),
  status_perkawinan text check (status_perkawinan in ('belum_kawin','kawin','cerai_hidup','cerai_mati')),
  kebangsaan text,
  alamat_ktp text,
  kode_pos text,
  pendidikan_terakhir text,
  institusi_asal text,
  prodi_asal text,
  tahun_lulus integer check (tahun_lulus >= 1900),
  instansi_pekerjaan text,
  riwayat_pekerjaan jsonb not null default '[]'::jsonb check (jsonb_typeof(riwayat_pekerjaan) = 'array'),
  telepon_rumah text,
  telepon_kantor text,
  dasar_rekognisi text check (dasar_rekognisi in ('transfer','perolehan','keduanya')),
  kategori_asal text check (kategori_asal in ('utdi','non_utdi')),
  bukti_kategori_id uuid,
  catatan_kategori text,
  ditinjau_oleh uuid references public.pengguna(id),
  ditinjau_pada timestamptz,
  dibuat_pada timestamptz not null default now(),
  unique (id, kurikulum_id),
  unique (id, pengguna_id),
  foreign key (kurikulum_id, kode_prodi) references pmb_private.rpl_kurikulum(id, kode_prodi),
  check (kategori_asal is distinct from 'utdi' or (bukti_kategori_id is not null and coalesce(btrim(catatan_kategori), '') <> ''))
);

create table pmb_private.rpl_skala_nilai (
  huruf text primary key check (huruf = upper(btrim(huruf)) and huruf <> ''),
  bobot numeric(4,2) not null check (bobot between 0 and 4),
  aktif boolean not null default true
);

create table pmb_private.rpl_jenis_dokumen_asesmen (
  kode text primary key check (btrim(kode) <> ''),
  nama text not null check (btrim(nama) <> ''),
  wajib boolean not null default false,
  aktif boolean not null default true,
  format_berkas text[] not null default array['application/pdf'] check (cardinality(format_berkas) > 0),
  batas_berkas integer not null default 1 check (batas_berkas > 0)
);

create table pmb_private.rpl_asesmen (
  id uuid primary key default gen_random_uuid(),
  pengajuan_id uuid not null,
  kurikulum_id uuid not null,
  versi integer not null check (versi > 0),
  sebelumnya_id uuid,
  asesor_id uuid not null references public.pengguna(id),
  status text not null default 'draf' check (status in ('draf','selesai','disampaikan','disetujui','ditinjau_ulang')),
  komentar text,
  sks_dasar integer not null check (sks_dasar > 0),
  sks_diakui integer not null default 0 check (sks_diakui between 0 and sks_dasar),
  sisa_sks integer generated always as (sks_dasar - sks_diakui) stored,
  tarif_per_sks integer check (tarif_per_sks >= 0),
  biaya_anvullen bigint generated always as ((sks_dasar - sks_diakui)::bigint * tarif_per_sks) stored,
  lokasi_transkrip text,
  selesai_pada timestamptz,
  disampaikan_pada timestamptz,
  dibuat_pada timestamptz not null default now(),
  unique (pengajuan_id, versi),
  unique (id, pengajuan_id),
  unique (id, pengajuan_id, kurikulum_id),
  foreign key (pengajuan_id, kurikulum_id) references pmb_private.rpl_pengajuan(id, kurikulum_id),
  foreign key (sebelumnya_id, pengajuan_id) references pmb_private.rpl_asesmen(id, pengajuan_id),
  check (sebelumnya_id is distinct from id),
  check (status = 'draf' or (selesai_pada is not null and coalesce(btrim(komentar), '') <> '' and coalesce(btrim(lokasi_transkrip), '') <> '')),
  check (status not in ('disampaikan','disetujui','ditinjau_ulang') or (disampaikan_pada is not null and tarif_per_sks is not null))
);
create unique index rpl_satu_hasil_disetujui on pmb_private.rpl_asesmen(pengajuan_id) where status = 'disetujui';

create table pmb_private.rpl_berkas (
  id uuid primary key default gen_random_uuid(),
  pengajuan_id uuid not null references pmb_private.rpl_pengajuan(id),
  asesmen_id uuid,
  berkas_pendaftaran_id uuid references public.berkas_pendaftaran(id),
  jenis_dokumen_asesmen text references pmb_private.rpl_jenis_dokumen_asesmen(kode),
  kategori text not null check (kategori in ('awal','susulan','asesmen')),
  jenis text not null check (btrim(jenis) <> ''),
  versi integer not null default 1 check (versi > 0),
  nama_asli text not null,
  lokasi text not null,
  status text not null default 'menunggu' check (status in ('menunggu','sesuai','perbaiki')),
  catatan text,
  pengunggah_id uuid not null references public.pengguna(id),
  pemeriksa_id uuid references public.pengguna(id),
  diperiksa_pada timestamptz,
  diunggah_pada timestamptz not null default now(),
  unique (id, pengajuan_id),
  unique (pengajuan_id, kategori, jenis, versi),
  foreign key (asesmen_id, pengajuan_id) references pmb_private.rpl_asesmen(id, pengajuan_id),
  check (kategori <> 'asesmen' or (asesmen_id is not null and jenis_dokumen_asesmen is not null)),
  check (status <> 'perbaiki' or coalesce(btrim(catatan), '') <> '')
);

alter table pmb_private.rpl_pengajuan add constraint rpl_bukti_kategori_pengajuan
  foreign key (bukti_kategori_id, id) references pmb_private.rpl_berkas(id, pengajuan_id);

create table pmb_private.rpl_asesmen_mk (
  id uuid primary key default gen_random_uuid(),
  asesmen_id uuid not null,
  pengajuan_id uuid not null,
  kurikulum_id uuid not null,
  mata_kuliah_id uuid not null,
  sks_mk integer not null check (sks_mk >= 0),
  diakui boolean not null default false,
  jenis_pengakuan text check (jenis_pengakuan in ('transfer','perolehan')),
  mk_asal_atau_bukti text,
  sks_lama integer check (sks_lama >= 0),
  nilai_huruf text references pmb_private.rpl_skala_nilai(huruf),
  bobot_nilai numeric(4,2) check (bobot_nilai between 0 and 4),
  catatan text,
  sks_diakui integer generated always as (case when diakui then sks_mk else 0 end) stored,
  nilai_angka numeric generated always as (case when diakui then round(sks_mk * bobot_nilai, 2) end) stored,
  unique (asesmen_id, mata_kuliah_id),
  unique (id, pengajuan_id),
  foreign key (asesmen_id, pengajuan_id, kurikulum_id) references pmb_private.rpl_asesmen(id, pengajuan_id, kurikulum_id),
  foreign key (mata_kuliah_id, kurikulum_id, sks_mk) references pmb_private.rpl_mata_kuliah(id, kurikulum_id, sks),
  check (diakui = (jenis_pengakuan is not null)),
  check (diakui or (nilai_huruf is null and bobot_nilai is null and sks_lama is null)),
  check ((nilai_huruf is null) = (bobot_nilai is null))
);

create table pmb_private.rpl_bukti_mk (
  asesmen_mk_id uuid not null,
  pengajuan_id uuid not null,
  berkas_id uuid not null,
  primary key (asesmen_mk_id, berkas_id),
  foreign key (asesmen_mk_id, pengajuan_id) references pmb_private.rpl_asesmen_mk(id, pengajuan_id),
  foreign key (berkas_id, pengajuan_id) references pmb_private.rpl_berkas(id, pengajuan_id)
);

create table pmb_private.rpl_wawancara (
  id uuid primary key default gen_random_uuid(),
  pengajuan_id uuid not null,
  asesmen_id uuid not null,
  jadwal timestamptz not null,
  tautan text,
  status text not null default 'dijadwalkan' check (status in ('dijadwalkan','selesai','batal')),
  catatan text,
  foreign key (asesmen_id, pengajuan_id) references pmb_private.rpl_asesmen(id, pengajuan_id)
);

create table pmb_private.rpl_tanggapan_hasil (
  id uuid primary key default gen_random_uuid(),
  pengajuan_id uuid not null,
  asesmen_id uuid not null unique,
  pengguna_id uuid not null references public.pengguna(id),
  keputusan text not null check (keputusan in ('setuju','peninjauan')),
  alasan text,
  -- asesmen_id menunjuk satu versi hasil; dibuat_pada adalah waktu persetujuan/peninjauan.
  dibuat_pada timestamptz not null default now(),
  unique (id, pengajuan_id),
  foreign key (asesmen_id, pengajuan_id) references pmb_private.rpl_asesmen(id, pengajuan_id),
  foreign key (pengajuan_id, pengguna_id) references pmb_private.rpl_pengajuan(id, pengguna_id),
  check (keputusan <> 'peninjauan' or coalesce(btrim(alasan), '') <> '')
);

create table pmb_private.rpl_riwayat (
  id uuid primary key default gen_random_uuid(),
  pengajuan_id uuid not null references pmb_private.rpl_pengajuan(id),
  asesmen_id uuid,
  pengguna_id uuid not null references public.pengguna(id),
  tindakan text not null check (btrim(tindakan) <> ''),
  detail jsonb not null default '{}' check (jsonb_typeof(detail) = 'object'),
  dibuat_pada timestamptz not null default now(),
  foreign key (asesmen_id, pengajuan_id) references pmb_private.rpl_asesmen(id, pengajuan_id)
);
create index rpl_antrean_prodi on pmb_private.rpl_pengajuan(kode_prodi, status, dibuat_pada);
create index rpl_riwayat_pengajuan on pmb_private.rpl_riwayat(pengajuan_id, dibuat_pada);

-- Fondasi tertutup sampai akses dan transisi produksi dirilis secara terpisah.
do $$
declare nama text;
begin
  foreach nama in array array[
    'rpl_pengaturan','rpl_akses_prodi','rpl_kurikulum','rpl_mata_kuliah','rpl_sumber_mata_kuliah',
    'rpl_pengajuan','rpl_skala_nilai','rpl_jenis_dokumen_asesmen','rpl_asesmen','rpl_berkas',
    'rpl_asesmen_mk','rpl_bukti_mk','rpl_wawancara','rpl_tanggapan_hasil','rpl_riwayat'
  ] loop
    execute format('alter table pmb_private.%I enable row level security', nama);
    execute format('revoke all on table pmb_private.%I from public, anon, authenticated, service_role', nama);
  end loop;
end $$;

commit;
