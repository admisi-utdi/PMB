-- PAKET TINJAUAN: belum diterapkan ke produksi. Terapkan setelah rekonsiliasi migrasi PMB.
begin;
-- rpl_pmb_anvullen_400.sql
do $$
declare v_definisi text;
begin
 select pg_get_functiondef('public.hitung_paket_biaya_pmb(uuid,integer)'::regprocedure) into v_definisi;
 if v_definisi is null or position('p_sks not between 0 and 60' in v_definisi)=0 then
  raise exception 'Definisi hitung_paket_biaya_pmb berubah; tinjau ulang sebelum mengganti batas SKS.';
 end if;
 v_definisi:=replace(v_definisi,'p_sks not between 0 and 60','p_sks not between 0 and 400');
 execute v_definisi;
end $$;

-- rpl_fondasi_tertutup.sql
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

-- rpl_akses_baca.sql
alter table public.pengguna drop constraint pengguna_peran_check;
alter table public.pengguna add constraint pengguna_peran_check
  check (peran in ('admin', 'operator', 'calon', 'kaprodi'));
create index rpl_pengajuan_pemilik on pmb_private.rpl_pengajuan(pengguna_id, dibuat_pada desc);

-- Kaprodi tidak mendapat hak langsung pada tabel privat. Akun dan penugasan prodi
-- dibuat oleh alur administrasi terpisah setelah MFA terdaftar.
create function public.rpl_ringkasan_pengajuan(p_pengajuan uuid)
returns table (id uuid, pendaftaran_id uuid, kode_prodi text, status text, dibuat_pada timestamptz)
language sql stable security definer set search_path = '' as $$
  select j.id, j.pendaftaran_id, j.kode_prodi, j.status, j.dibuat_pada
  from pmb_private.rpl_pengajuan j
  join public.pengguna u on u.id = auth.uid() and u.aktif
  where j.id = p_pengajuan
    and exists (select 1 from pmb_private.rpl_pengaturan where aktif)
    and (
      (u.peran = 'calon' and j.pengguna_id = u.id)
      or (u.peran in ('admin', 'operator') and public.petugas_pmb())
      or (u.peran = 'kaprodi'
        and auth.jwt()->>'aal' = 'aal2'
        and exists (
          select 1 from pmb_private.rpl_akses_prodi a
          where a.pengguna_id = u.id and a.kode_prodi = j.kode_prodi and a.aktif
        ))
    );
$$;
revoke all on function public.rpl_ringkasan_pengajuan(uuid) from public, anon;
grant execute on function public.rpl_ringkasan_pengajuan(uuid) to authenticated;

create function public.rpl_daftar_pengajuan()
returns table (id uuid, pendaftaran_id uuid, nomor text, nama text, kode_prodi text,
  status text, versi_terakhir integer, asesmen_id_hasil uuid, dibuat_pada timestamptz)
language sql stable security definer set search_path = '' as $$
  select j.id,j.pendaftaran_id,p.nomor,p.nama,j.kode_prodi,j.status,
    (select max(a.versi) from pmb_private.rpl_asesmen a where a.pengajuan_id=j.id),
    (select a.id from pmb_private.rpl_asesmen a where a.pengajuan_id=j.id
      and a.status in ('selesai','disampaikan','disetujui','ditinjau_ulang')
      order by a.versi desc limit 1),j.dibuat_pada
  from pmb_private.rpl_pengajuan j
  left join public.pendaftaran p on p.id=j.pendaftaran_id
  join public.pengguna u on u.id=auth.uid() and u.aktif
  where exists(select 1 from pmb_private.rpl_pengaturan where aktif)
    and (
      (u.peran='calon' and j.pengguna_id=u.id)
      or (u.peran in ('admin','operator') and public.petugas_pmb())
      or (u.peran='kaprodi' and auth.jwt()->>'aal'='aal2' and exists(
        select 1 from pmb_private.rpl_akses_prodi ap
        where ap.pengguna_id=u.id and ap.kode_prodi=j.kode_prodi and ap.aktif
      ))
    );
$$;
revoke all on function public.rpl_daftar_pengajuan() from public,anon;
grant execute on function public.rpl_daftar_pengajuan() to authenticated;

create function public.rpl_draf_asesmen(p_pengajuan uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'asesmenId',a.id,'pengajuanId',j.id,'versi',a.versi,
    'kodeProdi',j.kode_prodi,'sksDasar',a.sks_dasar,
    'mataKuliah',(
      select coalesce(jsonb_agg(jsonb_build_object(
        'id',m.id,'kode',m.kode,'nama',m.nama,'sks',m.sks,
        'semester',m.semester,'jenis',am.jenis_pengakuan,
        'bukti',am.mk_asal_atau_bukti,'sksLama',am.sks_lama,
        'nilai',am.nilai_huruf,'catatan',am.catatan
      ) order by m.semester,m.kode),'[]'::jsonb)
      from pmb_private.rpl_mata_kuliah m
      left join pmb_private.rpl_asesmen_mk am on am.mata_kuliah_id=m.id and am.asesmen_id=a.id
      where m.kurikulum_id=a.kurikulum_id and m.aktif
    )
  )
  from pmb_private.rpl_pengajuan j
  join pmb_private.rpl_asesmen a on a.pengajuan_id=j.id and a.status='draf'
  join public.pengguna u on u.id=auth.uid() and u.peran='kaprodi' and u.aktif
  join pmb_private.rpl_akses_prodi ap on ap.pengguna_id=u.id
    and ap.kode_prodi=j.kode_prodi and ap.aktif
  where j.id=p_pengajuan and j.status='asesmen' and auth.jwt()->>'aal'='aal2'
    and exists(select 1 from pmb_private.rpl_pengaturan where aktif);
$$;
revoke all on function public.rpl_draf_asesmen(uuid) from public,anon;
grant execute on function public.rpl_draf_asesmen(uuid) to authenticated;

-- rpl_akun_kaprodi.sql
create function public.rpl_tetapkan_kaprodi(p_pengguna uuid,p_prodi text,p_alasan text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_lama public.pengguna%rowtype;
begin
  if not public.admin_pmb() then raise exception 'Hanya admin PMB yang dapat menetapkan Kaprodi.'; end if;
  if length(btrim(coalesce(p_alasan,''))) < 5 then raise exception 'Alasan penugasan wajib diisi.'; end if;
  if not exists(select 1 from public.program_studi where kode=p_prodi) then
    raise exception 'Program studi tidak dikenal.';
  end if;
  select * into v_lama from public.pengguna where id=p_pengguna for update;
  if not found or not v_lama.aktif or v_lama.peran='admin' or
      exists(select 1 from public.pendaftaran where pengguna_id=p_pengguna) then
    raise exception 'Akun tidak dapat ditetapkan sebagai Kaprodi.';
  end if;
  update public.pengguna set peran='kaprodi' where id=p_pengguna;
  insert into pmb_private.rpl_akses_prodi(pengguna_id,kode_prodi,aktif)
  values(p_pengguna,p_prodi,true)
  on conflict (pengguna_id,kode_prodi) do update set aktif=true;
  insert into public.riwayat_akses_pengguna
    (pengguna_id,admin_id,peran_lama,peran_baru,aktif_lama,aktif_baru,alasan)
  values(p_pengguna,auth.uid(),v_lama.peran,'kaprodi',v_lama.aktif,true,
    btrim(p_alasan)||' | Prodi: '||p_prodi);
end $$;
revoke all on function public.rpl_tetapkan_kaprodi(uuid,text,text) from public,anon;
grant execute on function public.rpl_tetapkan_kaprodi(uuid,text,text) to authenticated;

create function public.rpl_cabut_akses_kaprodi(p_pengguna uuid,p_prodi text,p_alasan text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.admin_pmb() then raise exception 'Hanya admin PMB yang dapat mencabut akses Kaprodi.'; end if;
  if length(btrim(coalesce(p_alasan,''))) < 5 then raise exception 'Alasan pencabutan wajib diisi.'; end if;
  update pmb_private.rpl_akses_prodi set aktif=false
  where pengguna_id=p_pengguna and kode_prodi=p_prodi and aktif;
  if not found then raise exception 'Penugasan aktif tidak ditemukan.'; end if;
  insert into public.riwayat_akses_pengguna
    (pengguna_id,admin_id,peran_lama,peran_baru,aktif_lama,aktif_baru,alasan)
  values(p_pengguna,auth.uid(),'kaprodi','kaprodi',true,true,
    btrim(p_alasan)||' | Cabut prodi: '||p_prodi);
end $$;
revoke all on function public.rpl_cabut_akses_kaprodi(uuid,text,text) from public,anon;
grant execute on function public.rpl_cabut_akses_kaprodi(uuid,text,text) to authenticated;

create function public.rpl_daftar_akses_kaprodi(p_pengguna uuid)
returns table(kode_prodi text,nama_prodi text,aktif boolean)
language sql stable security definer set search_path = '' as $$
  select a.kode_prodi,ps.nama,a.aktif
  from pmb_private.rpl_akses_prodi a
  join public.program_studi ps on ps.kode=a.kode_prodi
  where a.pengguna_id=p_pengguna and public.admin_pmb();
$$;
revoke all on function public.rpl_daftar_akses_kaprodi(uuid) from public,anon;
grant execute on function public.rpl_daftar_akses_kaprodi(uuid) to authenticated;

-- rpl_pengajuan_calon.sql
create function public.rpl_mulai_pengajuan(p_pendaftaran uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_aktor uuid:=auth.uid(); v_p public.pendaftaran%rowtype; v_id uuid;
begin
  if v_aktor is null or not exists(select 1 from public.pengguna where id=v_aktor and peran='calon' and aktif) then
    raise exception 'Sesi calon diperlukan.';
  end if;
  if not exists(select 1 from pmb_private.rpl_pengaturan where aktif) then raise exception 'RPL belum aktif.'; end if;
  select * into v_p from public.pendaftaran where id=p_pendaftaran and pengguna_id=v_aktor;
  if not found or v_p.paket_biaya_id is null or not exists(
    select 1 from public.paket_biaya_pmb b
    where b.id=v_p.paket_biaya_id and b.jalur='rpl' and b.kode_prodi=v_p.kode_prodi
  ) or not exists(
    select 1 from public.data_awal_pendaftaran a
    where a.pendaftaran_id=v_p.id and a.jalur_masuk='rpl'
  ) then raise exception 'Pendaftaran PMB RPL tidak tersedia untuk akun ini.'; end if;
  insert into pmb_private.rpl_pengajuan(pendaftaran_id,pengguna_id,kode_prodi)
  values(v_p.id,v_aktor,v_p.kode_prodi)
  on conflict (pendaftaran_id) do nothing returning id into v_id;
  if v_id is null then
    select id into v_id from pmb_private.rpl_pengajuan
    where pendaftaran_id=p_pendaftaran and pengguna_id=v_aktor;
  else
    insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan)
    values(v_id,v_aktor,'mulai_pengajuan');
  end if;
  if v_id is null then raise exception 'Pengajuan RPL tidak dapat dibuka.'; end if;
  return v_id;
end $$;
revoke all on function public.rpl_mulai_pengajuan(uuid) from public,anon;
grant execute on function public.rpl_mulai_pengajuan(uuid) to authenticated;

create function public.rpl_simpan_biodata(p_pengajuan uuid,p_data jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare v_aktor uuid:=auth.uid(); v_status text;
begin
  if v_aktor is null or not exists(select 1 from public.pengguna where id=v_aktor and peran='calon' and aktif) then
    raise exception 'Sesi calon diperlukan.';
  end if;
  if p_data is null or jsonb_typeof(p_data)<>'object' or length(p_data::text)>8192 then
    raise exception 'Biodata RPL tidak valid.';
  end if;
  select status into v_status from pmb_private.rpl_pengajuan
  where id=p_pengajuan and pengguna_id=v_aktor for update;
  if v_status not in ('draf','revisi_berkas') or v_status is null then
    raise exception 'Biodata tidak dapat diubah pada tahap ini.';
  end if;
  update pmb_private.rpl_pengajuan set
    kasus_a1=nullif(btrim(p_data->>'kasus_a1'),''),
    status_perkawinan=nullif(btrim(p_data->>'status_perkawinan'),''),
    kebangsaan=nullif(btrim(p_data->>'kebangsaan'),''),
    alamat_ktp=nullif(btrim(p_data->>'alamat_ktp'),''),
    kode_pos=nullif(btrim(p_data->>'kode_pos'),''),
    pendidikan_terakhir=nullif(btrim(p_data->>'pendidikan_terakhir'),''),
    institusi_asal=nullif(btrim(p_data->>'institusi_asal'),''),
    prodi_asal=nullif(btrim(p_data->>'prodi_asal'),''),
    tahun_lulus=nullif(p_data->>'tahun_lulus','')::integer,
    instansi_pekerjaan=nullif(btrim(p_data->>'instansi_pekerjaan'),''),
    telepon_rumah=nullif(btrim(p_data->>'telepon_rumah'),''),
    telepon_kantor=nullif(btrim(p_data->>'telepon_kantor'),''),
    dasar_rekognisi=nullif(btrim(p_data->>'dasar_rekognisi'),''),
    riwayat_pekerjaan=coalesce(p_data->'riwayat_pekerjaan','[]'::jsonb)
  where id=p_pengajuan;
  insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan)
  values(p_pengajuan,v_aktor,'simpan_biodata');
end $$;
revoke all on function public.rpl_simpan_biodata(uuid,jsonb) from public,anon;
grant execute on function public.rpl_simpan_biodata(uuid,jsonb) to authenticated;

create function public.rpl_kirim_pengajuan(p_pengajuan uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_aktor uuid:=auth.uid(); v_p pmb_private.rpl_pengajuan%rowtype;
begin
  if v_aktor is null or not exists(select 1 from public.pengguna where id=v_aktor and peran='calon' and aktif) then
    raise exception 'Sesi calon diperlukan.';
  end if;
  select * into v_p from pmb_private.rpl_pengajuan
  where id=p_pengajuan and pengguna_id=v_aktor for update;
  if not found or v_p.status<>'draf' or v_p.pendaftaran_id is null then
    raise exception 'Draf pengajuan RPL tidak tersedia.';
  end if;
  if v_p.kasus_a1 is null or v_p.status_perkawinan is null or
     nullif(btrim(coalesce(v_p.kebangsaan,'')),'') is null or
     nullif(btrim(coalesce(v_p.pendidikan_terakhir,'')),'') is null or
     nullif(btrim(coalesce(v_p.institusi_asal,'')),'') is null or
     v_p.dasar_rekognisi is null then
    raise exception 'Biodata wajib RPL belum lengkap.';
  end if;
  update pmb_private.rpl_pengajuan set status='validasi_biaya_pendaftaran' where id=p_pengajuan;
  insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan)
  values(p_pengajuan,v_aktor,'kirim_pengajuan');
end $$;
revoke all on function public.rpl_kirim_pengajuan(uuid) from public,anon;
grant execute on function public.rpl_kirim_pengajuan(uuid) to authenticated;

-- rpl_aturan_dokumen.sql
insert into pmb_private.rpl_jenis_dokumen_asesmen(kode,nama,wajib,aktif) values
 ('a1_ijazah','A1 Ijazah',false,true),
 ('a1_pindah','A1 Surat pindah',false,true),
 ('a1_pengunduran_diri','A1 Surat pengunduran diri',false,true),
 ('a2','A2 Transkrip mata kuliah asal',false,true),
 ('a3','A3 Riwayat pekerjaan dan rincian tugas',false,true),
 ('a4','A4 Sertifikat kompetensi',false,true),
 ('a5','A5 Lisensi atau sertifikat pengoperasian',false,true),
 ('a6','A6 Foto dan deskripsi pekerjaan',false,true),
 ('a7','A7 Buku harian',false,true),
 ('a8','A8 Lembar tugas perusahaan',false,true),
 ('a9','A9 Dokumen analisis atau perancangan pekerjaan',false,true),
 ('a10','A10 Logbook',false,true),
 ('a11','A11 Catatan pelatihan kerja',false,true),
 ('a12','A12 Keanggotaan asosiasi profesi',false,true),
 ('a13','A13 Referensi pemberi kerja atau supervisor',false,true),
 ('a14','A14 Penghargaan industri',false,true),
 ('a15','A15 Penilaian kinerja',false,true),
 ('a16','A16 Dokumen relevan lain',false,true),
 ('bukti_tambahan','Bukti tambahan peninjauan',false,true);
update pmb_private.rpl_jenis_dokumen_asesmen
 set format_berkas=array['application/pdf','image/jpeg','image/png']::text[]
 where kode ~ '^a([3-9]|1[0-6])$' or kode='bukti_tambahan';

create function public.rpl_daftar_syarat_berkas() returns table(kode text,nama text,wajib boolean,aktif boolean,format_berkas text[])
language sql stable security definer set search_path='' as $$
 select d.kode,d.nama,d.wajib,d.aktif,d.format_berkas from pmb_private.rpl_jenis_dokumen_asesmen d
 where d.kode ~ '^(a1_|a([2-9]|1[0-6])$|bukti_tambahan$)'
 and exists(select 1 from public.pengguna u where u.id=auth.uid() and u.aktif)
 and (exists(select 1 from pmb_private.rpl_pengaturan where aktif) or public.admin_pmb())
 order by d.kode;
$$;
revoke all on function public.rpl_daftar_syarat_berkas() from public,anon;
grant execute on function public.rpl_daftar_syarat_berkas() to authenticated;

create function public.rpl_atur_syarat_berkas(p_kode text,p_wajib boolean,p_aktif boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.admin_pmb() then raise exception 'Hanya admin PMB.'; end if;
 if p_kode !~ '^a([3-9]|1[0-6])$' or p_wajib is null or p_aktif is null or (p_wajib and not p_aktif)
  then raise exception 'Aturan dokumen tidak valid.'; end if;
 update pmb_private.rpl_jenis_dokumen_asesmen set wajib=p_wajib,aktif=p_aktif where kode=p_kode;
 if not found then raise exception 'Jenis dokumen tidak ditemukan.'; end if;
end $$;
revoke all on function public.rpl_atur_syarat_berkas(text,boolean,boolean) from public,anon;
grant execute on function public.rpl_atur_syarat_berkas(text,boolean,boolean) to authenticated;

-- rpl_berkas_dan_tahap.sql
create function public.rpl_detail_pengajuan(p_pengajuan uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',j.id,'status',j.status,'kasusA1',j.kasus_a1,
  'statusPerkawinan',j.status_perkawinan,'kebangsaan',j.kebangsaan,'alamatKtp',j.alamat_ktp,
  'kodePos',j.kode_pos,'pendidikanTerakhir',j.pendidikan_terakhir,'institusiAsal',j.institusi_asal,
  'prodiAsal',j.prodi_asal,'tahunLulus',j.tahun_lulus,'instansiPekerjaan',j.instansi_pekerjaan,
  'teleponRumah',j.telepon_rumah,'teleponKantor',j.telepon_kantor,'dasarRekognisi',j.dasar_rekognisi,
  'riwayatPekerjaan',j.riwayat_pekerjaan,'kategoriAsal',j.kategori_asal,
  'berkas', (select coalesce(jsonb_agg(jsonb_build_object('id',b.id,'jenis',b.jenis,'kategori',b.kategori,
   'versi',b.versi,'nama',b.nama_asli,'status',b.status,'catatan',b.catatan) order by b.jenis,b.versi),'[]'::jsonb)
   from pmb_private.rpl_berkas b where b.pengajuan_id=j.id))
 from pmb_private.rpl_pengajuan j join public.pengguna u on u.id=auth.uid() and u.aktif
 where j.id=p_pengajuan and exists(select 1 from pmb_private.rpl_pengaturan where aktif)
 and ((u.peran='calon' and j.pengguna_id=u.id)
  or (u.peran in ('admin','operator') and public.petugas_pmb())
  or (u.peran='kaprodi' and auth.jwt()->>'aal'='aal2' and exists(
   select 1 from pmb_private.rpl_akses_prodi a where a.pengguna_id=u.id and a.kode_prodi=j.kode_prodi and a.aktif)));
$$;
revoke all on function public.rpl_detail_pengajuan(uuid) from public,anon;
grant execute on function public.rpl_detail_pengajuan(uuid) to authenticated;

create function public.rpl_akses_berkas(p_berkas uuid) returns jsonb
language sql stable security definer set search_path='' as $$
 select jsonb_build_object('lokasi',b.lokasi,'nama',b.nama_asli)
 from pmb_private.rpl_berkas b join pmb_private.rpl_pengajuan j on j.id=b.pengajuan_id
 join public.pengguna u on u.id=auth.uid() and u.aktif
 where b.id=p_berkas and exists(select 1 from pmb_private.rpl_pengaturan where aktif)
 and ((u.peran='calon' and j.pengguna_id=u.id)
  or (u.peran in ('admin','operator') and public.petugas_pmb())
  or (u.peran='kaprodi' and auth.jwt()->>'aal'='aal2' and exists(
   select 1 from pmb_private.rpl_akses_prodi a where a.pengguna_id=u.id and a.kode_prodi=j.kode_prodi and a.aktif)));
$$;
revoke all on function public.rpl_akses_berkas(uuid) from public,anon;
grant execute on function public.rpl_akses_berkas(uuid) to authenticated;

create function public.rpl_catat_berkas(p_pengajuan uuid,p_jenis text,p_kategori text,p_lokasi text,p_nama text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_j pmb_private.rpl_pengajuan%rowtype; v_id uuid; v_versi integer; v_asesmen uuid;
begin
 if auth.uid() is null or not exists(select 1 from public.pengguna where id=auth.uid() and peran='calon' and aktif)
  then raise exception 'Sesi calon diperlukan.'; end if;
 if not exists(select 1 from pmb_private.rpl_pengaturan where aktif) then raise exception 'RPL belum aktif.'; end if;
 select * into v_j from pmb_private.rpl_pengajuan where id=p_pengajuan and pengguna_id=auth.uid() for update;
 if not found or v_j.status not in ('menunggu_berkas','revisi_berkas','peninjauan') then
  raise exception 'Berkas tidak dapat diunggah pada tahap ini.'; end if;
 if p_kategori not in ('awal','susulan') or p_kategori is null or
  (v_j.status='peninjauan') is distinct from (p_kategori='susulan') or
  p_jenis !~ '^(a1_(ijazah|pindah|pengunduran_diri)|a([2-9]|1[0-6])|bukti_tambahan)$' or
  p_lokasi !~ ('^'||auth.uid()::text||'/rpl/'||p_pengajuan::text||'/[a-f0-9-]+[.](pdf|jpg|png)$') or
  length(coalesce(p_nama,'')) not between 1 and 180 then raise exception 'Identitas berkas tidak valid.'; end if;
 if not exists(select 1 from pmb_private.rpl_jenis_dokumen_asesmen
  where kode=p_jenis and aktif) then raise exception 'Jenis berkas tidak aktif.'; end if;
 if not exists(select 1 from storage.objects o join pmb_private.rpl_jenis_dokumen_asesmen d on d.kode=p_jenis
  where o.bucket_id='berkas-pmb' and o.name=p_lokasi and o.metadata->>'mimetype'=any(d.format_berkas)) then
  raise exception 'Berkas belum ada atau format tidak sesuai.'; end if;
 select coalesce(max(versi),0)+1 into v_versi from pmb_private.rpl_berkas
  where pengajuan_id=p_pengajuan and kategori=p_kategori and jenis=p_jenis;
 if p_kategori='susulan' then
  select id into v_asesmen from pmb_private.rpl_asesmen where pengajuan_id=p_pengajuan
   and status='ditinjau_ulang' order by versi desc limit 1;
  if v_asesmen is null then raise exception 'Versi hasil peninjauan tidak tersedia.'; end if;
 end if;
 insert into pmb_private.rpl_berkas(pengajuan_id,asesmen_id,kategori,jenis,versi,nama_asli,lokasi,pengunggah_id)
 values(p_pengajuan,v_asesmen,p_kategori,p_jenis,v_versi,p_nama,p_lokasi,auth.uid()) returning id into v_id;
 insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan,detail)
 values(p_pengajuan,auth.uid(),'unggah_berkas',jsonb_build_object('berkas_id',v_id,'jenis',p_jenis,'versi',v_versi));
 return v_id;
end $$;
revoke all on function public.rpl_catat_berkas(uuid,text,text,text,text) from public,anon;
grant execute on function public.rpl_catat_berkas(uuid,text,text,text,text) to authenticated;

create function public.rpl_lanjut_tahap(p_pengajuan uuid,p_tindakan text,p_catatan text default null)
returns text language plpgsql security definer set search_path='' as $$
declare v_j pmb_private.rpl_pengajuan%rowtype; v_p public.pendaftaran%rowtype; v_status text; v_a1 text;
begin
 select * into v_j from pmb_private.rpl_pengajuan where id=p_pengajuan for update;
 if not found or not exists(select 1 from pmb_private.rpl_pengaturan where aktif) then raise exception 'Pengajuan tidak tersedia.'; end if;
 select * into v_p from public.pendaftaran where id=v_j.pendaftaran_id;
 if p_tindakan='validasi_biaya' and v_j.status='validasi_biaya_pendaftaran' and public.petugas_pmb() then
  if not exists(select 1 from public.tagihan where pendaftaran_id=v_p.id and jenis='pendaftaran' and aktif and status='lunas')
   then raise exception 'Biaya pendaftaran belum lunas.'; end if;
  v_status:='menunggu_berkas';
 elsif p_tindakan='kirim_berkas' and v_j.status in ('menunggu_berkas','revisi_berkas') and
  auth.uid()=v_j.pengguna_id and exists(select 1 from public.pengguna where id=auth.uid() and peran='calon' and aktif) then
  v_a1:=case v_j.kasus_a1 when 'lulusan' then 'a1_ijazah' when 'pindahan' then 'a1_pindah'
   when 'mengundurkan_diri' then 'a1_pengunduran_diri' end;
  if v_a1 is null or not exists(select 1 from pmb_private.rpl_berkas b where b.pengajuan_id=v_j.id and b.kategori='awal'
   and b.jenis=v_a1 and b.versi=(select max(x.versi) from pmb_private.rpl_berkas x where x.pengajuan_id=b.pengajuan_id and x.kategori=b.kategori and x.jenis=b.jenis))
   then raise exception 'Berkas A1 sesuai kasus calon wajib diunggah.'; end if;
  if v_j.dasar_rekognisi in ('transfer','keduanya') and not exists(select 1 from pmb_private.rpl_berkas b
   where b.pengajuan_id=v_j.id and b.kategori='awal' and b.jenis='a2'
   and b.versi=(select max(x.versi) from pmb_private.rpl_berkas x where x.pengajuan_id=b.pengajuan_id and x.kategori=b.kategori and x.jenis=b.jenis))
   then raise exception 'Berkas A2 transkrip asal wajib untuk transfer SKS.'; end if;
  if exists(select 1 from pmb_private.rpl_jenis_dokumen_asesmen d where d.wajib and d.aktif
   and d.kode ~ '^a([3-9]|1[0-6])$' and not exists(select 1 from pmb_private.rpl_berkas b
    where b.pengajuan_id=v_j.id and b.kategori='awal' and b.jenis=d.kode))
   then raise exception 'Dokumen wajib tambahan belum diunggah.'; end if;
  if exists(select 1 from pmb_private.rpl_berkas b where b.pengajuan_id=v_j.id and b.status='perbaiki' and
   b.versi=(select max(x.versi) from pmb_private.rpl_berkas x where x.pengajuan_id=b.pengajuan_id and x.kategori=b.kategori and x.jenis=b.jenis))
   then raise exception 'Berkas yang diminta perbaikan belum diganti.'; end if;
  v_status:='verifikasi_berkas';
 elsif p_tindakan='minta_perbaikan' and v_j.status='verifikasi_berkas' and public.petugas_pmb() then
  if nullif(btrim(coalesce(p_catatan,'')),'') is null then raise exception 'Catatan perbaikan wajib diisi.'; end if;
  if not exists(select 1 from pmb_private.rpl_berkas b where b.pengajuan_id=v_j.id and b.status='perbaiki'
   and b.versi=(select max(x.versi) from pmb_private.rpl_berkas x where x.pengajuan_id=b.pengajuan_id
    and x.kategori=b.kategori and x.jenis=b.jenis)) then raise exception 'Tandai berkas yang perlu diperbaiki.'; end if;
  v_status:='revisi_berkas';
 elsif p_tindakan='teruskan_asesmen' and v_j.status='verifikasi_berkas' and public.petugas_pmb() then
  if v_j.kurikulum_id is null or exists(select 1 from pmb_private.rpl_berkas where pengajuan_id=v_j.id and status<>'sesuai'
   and (pengajuan_id,kategori,jenis,versi) in (select pengajuan_id,kategori,jenis,max(versi) from pmb_private.rpl_berkas where pengajuan_id=v_j.id group by 1,2,3))
   then raise exception 'Kurikulum atau pemeriksaan berkas belum lengkap.'; end if;
  v_status:='asesmen';
 elsif p_tindakan='teruskan_peninjauan' and v_j.status='peninjauan' and public.petugas_pmb() then
  if not exists(select 1 from pmb_private.rpl_berkas b join pmb_private.rpl_asesmen a on a.id=b.asesmen_id
   where b.pengajuan_id=v_j.id and b.kategori='susulan' and a.versi=(select max(versi) from pmb_private.rpl_asesmen
    where pengajuan_id=v_j.id)) then raise exception 'Bukti susulan peninjauan belum diunggah.'; end if;
  if exists(select 1 from pmb_private.rpl_berkas b where b.pengajuan_id=v_j.id and b.kategori='susulan'
   and b.status<>'sesuai' and b.versi=(select max(x.versi) from pmb_private.rpl_berkas x
    where x.pengajuan_id=b.pengajuan_id and x.kategori=b.kategori and x.jenis=b.jenis))
   then raise exception 'Bukti susulan belum dinyatakan sesuai.'; end if;
  v_status:='asesmen';
 else raise exception 'Tindakan tidak sah untuk tahap atau peran ini.'; end if;
 update pmb_private.rpl_pengajuan set status=v_status where id=p_pengajuan;
 insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan,detail)
 values(p_pengajuan,auth.uid(),p_tindakan,jsonb_build_object('dari',v_j.status,'ke',v_status,'catatan',p_catatan));
 return v_status;
end $$;
revoke all on function public.rpl_lanjut_tahap(uuid,text,text) from public,anon;
grant execute on function public.rpl_lanjut_tahap(uuid,text,text) to authenticated;

create function public.rpl_periksa_berkas(p_berkas uuid,p_status text,p_catatan text default null)
returns void language plpgsql security definer set search_path='' as $$
declare v_b pmb_private.rpl_berkas%rowtype; v_j pmb_private.rpl_pengajuan%rowtype;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas PMB.'; end if;
 select * into v_b from pmb_private.rpl_berkas where id=p_berkas for update;
 if not found then raise exception 'Berkas tidak tersedia.'; end if;
 select * into v_j from pmb_private.rpl_pengajuan where id=v_b.pengajuan_id for update;
 if v_j.status not in ('verifikasi_berkas','peninjauan') or
  (v_j.status='peninjauan' and v_b.kategori<>'susulan') or
  p_status not in ('sesuai','perbaiki') or p_status is null or
  (p_status='perbaiki' and nullif(btrim(coalesce(p_catatan,'')),'') is null) then
  raise exception 'Pemeriksaan berkas tidak valid.'; end if;
 if exists(select 1 from pmb_private.rpl_berkas where pengajuan_id=v_b.pengajuan_id and kategori=v_b.kategori
  and jenis=v_b.jenis and versi>v_b.versi) then raise exception 'Periksa versi berkas terbaru.'; end if;
 update pmb_private.rpl_berkas set status=p_status,catatan=nullif(btrim(p_catatan),''),
  pemeriksa_id=auth.uid(),diperiksa_pada=now() where id=p_berkas;
 insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan,detail)
 values(v_j.id,auth.uid(),'periksa_berkas',jsonb_build_object('berkas_id',p_berkas,'status',p_status,'catatan',p_catatan));
end $$;
revoke all on function public.rpl_periksa_berkas(uuid,text,text) from public,anon;
grant execute on function public.rpl_periksa_berkas(uuid,text,text) to authenticated;

-- rpl_draf_asesmen.sql
create unique index rpl_satu_draf_asesmen_per_pengajuan
  on pmb_private.rpl_asesmen(pengajuan_id) where status = 'draf';

create function public.rpl_buat_draf_asesmen(p_pengajuan uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_aktor uuid := auth.uid();
  v_pengajuan pmb_private.rpl_pengajuan%rowtype;
  v_sebelumnya pmb_private.rpl_asesmen%rowtype;
  v_sks integer;
  v_versi integer;
  v_id uuid;
begin
  if v_aktor is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not exists (
    select 1 from public.pengguna
    where id = v_aktor and peran = 'kaprodi' and aktif
  ) then
    raise exception 'Sesi Kaprodi dengan MFA diperlukan.';
  end if;
  if not exists (select 1 from pmb_private.rpl_pengaturan where aktif) then
    raise exception 'RPL belum aktif.';
  end if;

  select * into v_pengajuan from pmb_private.rpl_pengajuan
  where id = p_pengajuan for update;
  if not found or v_pengajuan.status <> 'asesmen' or v_pengajuan.kurikulum_id is null then
    raise exception 'Pengajuan belum siap untuk asesmen.';
  end if;
  if not exists (
    select 1 from pmb_private.rpl_akses_prodi
    where pengguna_id = v_aktor and kode_prodi = v_pengajuan.kode_prodi and aktif
  ) then
    raise exception 'Kaprodi tidak ditugaskan pada prodi pengajuan.';
  end if;
  if exists (
    select 1 from pmb_private.rpl_asesmen
    where pengajuan_id = p_pengajuan and status = 'draf'
  ) then
    raise exception 'Draf asesmen sudah ada.';
  end if;

  select sks_dasar into v_sks from pmb_private.rpl_kurikulum
  where id = v_pengajuan.kurikulum_id and kode_prodi = v_pengajuan.kode_prodi;
  if v_sks is null then raise exception 'Kurikulum RPL belum tersedia.'; end if;
  select * into v_sebelumnya from pmb_private.rpl_asesmen
  where pengajuan_id = p_pengajuan order by versi desc limit 1;
  v_versi := coalesce(v_sebelumnya.versi, 0) + 1;

  insert into pmb_private.rpl_asesmen
    (pengajuan_id, kurikulum_id, versi, sebelumnya_id, asesor_id, sks_dasar)
  values
    (p_pengajuan, v_pengajuan.kurikulum_id, v_versi, v_sebelumnya.id, v_aktor, v_sks)
  returning id into v_id;
  insert into pmb_private.rpl_riwayat
    (pengajuan_id, asesmen_id, pengguna_id, tindakan, detail)
  values
    (p_pengajuan, v_id, v_aktor, 'buat_draf_asesmen',
     jsonb_build_object('versi', v_versi, 'sebelumnya_id', v_sebelumnya.id));
  return jsonb_build_object('id', v_id, 'versi', v_versi);
end $$;

revoke all on function public.rpl_buat_draf_asesmen(uuid) from public, anon;
grant execute on function public.rpl_buat_draf_asesmen(uuid) to authenticated;

-- rpl_penilaian_mk.sql
create function public.rpl_simpan_penilaian_mk(
  p_asesmen uuid, p_mata_kuliah uuid, p_jenis text,
  p_bukti text, p_sks_lama integer, p_nilai text, p_catatan text
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_aktor uuid := auth.uid();
  v_asesmen pmb_private.rpl_asesmen%rowtype;
  v_mk pmb_private.rpl_mata_kuliah%rowtype;
  v_bobot numeric(4,2);
  v_id uuid;
begin
  if v_aktor is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not exists (
    select 1 from public.pengguna where id=v_aktor and peran='kaprodi' and aktif
  ) then raise exception 'Sesi Kaprodi dengan MFA diperlukan.'; end if;
  if not exists(select 1 from pmb_private.rpl_pengaturan where aktif) then
    raise exception 'RPL belum aktif.';
  end if;
  select * into v_asesmen from pmb_private.rpl_asesmen
  where id=p_asesmen and status='draf' and asesor_id=v_aktor for update;
  if not found then raise exception 'Draf asesmen tidak tersedia.'; end if;
  if not exists (
    select 1 from pmb_private.rpl_pengajuan j
    join pmb_private.rpl_akses_prodi a
      on a.kode_prodi=j.kode_prodi and a.pengguna_id=v_aktor and a.aktif
    where j.id=v_asesmen.pengajuan_id and j.status='asesmen'
  ) then raise exception 'Kaprodi tidak memiliki akses ke pengajuan.'; end if;
  select * into v_mk from pmb_private.rpl_mata_kuliah
  where id=p_mata_kuliah and kurikulum_id=v_asesmen.kurikulum_id and aktif;
  if not found then raise exception 'Mata kuliah tidak ada dalam kurikulum asesmen.'; end if;
  if p_jenis is not null and p_jenis not in ('transfer','perolehan') then
    raise exception 'Dasar rekognisi tidak valid.';
  end if;
  if p_jenis is not null then
    if nullif(btrim(coalesce(p_bukti,'')),'') is null or p_nilai is null then
      raise exception 'Bukti dan nilai wajib untuk mata kuliah yang diakui.';
    end if;
    select bobot into v_bobot from pmb_private.rpl_skala_nilai
    where huruf=p_nilai and aktif;
    if not found then raise exception 'Nilai tidak tersedia pada skala aktif.'; end if;
  else
    if p_sks_lama is not null or p_nilai is not null then
      raise exception 'Mata kuliah tidak diakui tidak boleh memiliki SKS lama atau nilai.';
    end if;
  end if;
  insert into pmb_private.rpl_asesmen_mk
    (asesmen_id,pengajuan_id,kurikulum_id,mata_kuliah_id,sks_mk,diakui,
     jenis_pengakuan,mk_asal_atau_bukti,sks_lama,nilai_huruf,bobot_nilai,catatan)
  values
    (v_asesmen.id,v_asesmen.pengajuan_id,v_asesmen.kurikulum_id,v_mk.id,v_mk.sks,
     p_jenis is not null,p_jenis,nullif(btrim(coalesce(p_bukti,'')),''),
     case when p_jenis is not null then p_sks_lama else null end,
     case when p_jenis is not null then p_nilai else null end,v_bobot,
     nullif(btrim(coalesce(p_catatan,'')),''))
  on conflict (asesmen_id,mata_kuliah_id) do update set
    diakui=excluded.diakui,jenis_pengakuan=excluded.jenis_pengakuan,
    mk_asal_atau_bukti=excluded.mk_asal_atau_bukti,sks_lama=excluded.sks_lama,
    nilai_huruf=excluded.nilai_huruf,bobot_nilai=excluded.bobot_nilai,
    catatan=excluded.catatan
  returning id into v_id;
  return v_id;
end $$;
revoke all on function public.rpl_simpan_penilaian_mk(uuid,uuid,text,text,integer,text,text) from public,anon;
grant execute on function public.rpl_simpan_penilaian_mk(uuid,uuid,text,text,integer,text,text) to authenticated;

create function public.rpl_terbitkan_hasil(p_asesmen uuid,p_komentar text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_aktor uuid := auth.uid();
  v_asesmen pmb_private.rpl_asesmen%rowtype;
  v_pengajuan pmb_private.rpl_pengajuan%rowtype;
  v_total integer;
  v_dinilai integer;
  v_diakui integer;
begin
  if v_aktor is null or (auth.jwt()->>'aal') is distinct from 'aal2' or not exists (
    select 1 from public.pengguna where id=v_aktor and peran='kaprodi' and aktif
  ) then raise exception 'Sesi Kaprodi dengan MFA diperlukan.'; end if;
  if not exists(select 1 from pmb_private.rpl_pengaturan where aktif) then
    raise exception 'RPL belum aktif.';
  end if;
  if nullif(btrim(coalesce(p_komentar,'')),'') is null then
    raise exception 'Komentar hasil wajib diisi.';
  end if;
  select * into v_asesmen from pmb_private.rpl_asesmen
  where id=p_asesmen and status='draf' and asesor_id=v_aktor for update;
  if not found then raise exception 'Draf asesmen tidak tersedia.'; end if;
  select * into v_pengajuan from pmb_private.rpl_pengajuan
  where id=v_asesmen.pengajuan_id and status='asesmen' for update;
  if not found or not exists (
    select 1 from pmb_private.rpl_akses_prodi
    where pengguna_id=v_aktor and kode_prodi=v_pengajuan.kode_prodi and aktif
  ) then raise exception 'Kaprodi tidak memiliki akses ke pengajuan.'; end if;
  select count(*) into v_total from pmb_private.rpl_mata_kuliah
  where kurikulum_id=v_asesmen.kurikulum_id and aktif;
  select count(*),coalesce(sum(sks_diakui),0) into v_dinilai,v_diakui
  from pmb_private.rpl_asesmen_mk where asesmen_id=v_asesmen.id;
  if v_total=0 or v_total<>v_dinilai or v_diakui>v_asesmen.sks_dasar then
    raise exception 'Penilaian setiap mata kuliah belum lengkap atau SKS tidak valid.';
  end if;
  update pmb_private.rpl_asesmen set status='selesai',komentar=btrim(p_komentar),
    sks_diakui=v_diakui,lokasi_transkrip='rpl://asesmen/'||v_asesmen.id::text,selesai_pada=now()
  where id=v_asesmen.id;
  update pmb_private.rpl_pengajuan set status='hasil_kaprodi'
  where id=v_asesmen.pengajuan_id;
  insert into pmb_private.rpl_riwayat
    (pengajuan_id,asesmen_id,pengguna_id,tindakan,detail)
  values (v_asesmen.pengajuan_id,v_asesmen.id,v_aktor,'terbitkan_hasil',
    jsonb_build_object('versi',v_asesmen.versi,'sks_diakui',v_diakui));
  return jsonb_build_object('asesmen_id',v_asesmen.id,'versi',v_asesmen.versi,
    'sks_dasar',v_asesmen.sks_dasar,'sks_diakui',v_diakui,
    'sisa_sks',v_asesmen.sks_dasar-v_diakui);
end $$;
revoke all on function public.rpl_terbitkan_hasil(uuid,text) from public,anon;
grant execute on function public.rpl_terbitkan_hasil(uuid,text) to authenticated;

-- rpl_data_transkrip.sql
create function public.rpl_data_transkrip(p_asesmen uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'nomorPendaftaran', p.nomor,
    'namaCalon', p.nama,
    'prodi', ps.nama,
    'periode', concat(k.tahun_akademik_mulai,'/',k.tahun_akademik_mulai+1,' ',k.semester_masuk),
    'versi', a.versi,
    'sksDasar', a.sks_dasar,
    'diterbitkanPada', a.selesai_pada,
    'mataKuliah', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'kode',m.kode,'nama',m.nama,'sks',m.sks,
        'jenis',am.jenis_pengakuan,'bukti',am.mk_asal_atau_bukti,'sksLama',am.sks_lama,
        'nilai',am.nilai_huruf,'bobot',am.bobot_nilai,'catatan',am.catatan
      ) order by m.semester,m.kode),'[]'::jsonb)
      from pmb_private.rpl_asesmen_mk am
      join pmb_private.rpl_mata_kuliah m on m.id=am.mata_kuliah_id
      where am.asesmen_id=a.id
    )
  )
  from pmb_private.rpl_asesmen a
  join pmb_private.rpl_pengajuan j on j.id=a.pengajuan_id
  join public.pendaftaran p on p.id=j.pendaftaran_id
  join public.program_studi ps on ps.kode=j.kode_prodi
  join public.konfigurasi_pmb k on k.id=p.konfigurasi_id
  join public.pengguna u on u.id=auth.uid() and u.aktif
  where a.id=p_asesmen and a.status in ('selesai','disampaikan','disetujui','ditinjau_ulang')
    and exists(select 1 from pmb_private.rpl_pengaturan where aktif)
    and (
      (u.peran='calon' and j.pengguna_id=u.id and a.status in ('disampaikan','disetujui','ditinjau_ulang'))
      or (u.peran in ('admin','operator') and public.petugas_pmb())
      or (u.peran='kaprodi' and auth.jwt()->>'aal'='aal2' and exists(
        select 1 from pmb_private.rpl_akses_prodi ap
        where ap.pengguna_id=u.id and ap.kode_prodi=j.kode_prodi and ap.aktif
      ))
    );
$$;
revoke all on function public.rpl_data_transkrip(uuid) from public,anon;
grant execute on function public.rpl_data_transkrip(uuid) to authenticated;

-- rpl_penyampaian_hasil.sql
create function public.rpl_sampaikan_hasil(p_asesmen uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_aktor uuid := auth.uid();
  v_asesmen pmb_private.rpl_asesmen%rowtype;
  v_pengajuan pmb_private.rpl_pengajuan%rowtype;
  v_tarif bigint;
begin
  if v_aktor is null or not public.petugas_pmb() then
    raise exception 'Sesi petugas Admisi diperlukan.';
  end if;
  if not exists(select 1 from pmb_private.rpl_pengaturan where aktif) then
    raise exception 'RPL belum aktif.';
  end if;
  select * into v_asesmen from pmb_private.rpl_asesmen
  where id=p_asesmen and status='selesai' for update;
  if not found then raise exception 'Hasil Kaprodi belum siap disampaikan.'; end if;
  select * into v_pengajuan from pmb_private.rpl_pengajuan
  where id=v_asesmen.pengajuan_id and status='hasil_kaprodi' for update;
  if not found or v_pengajuan.pendaftaran_id is null then
    raise exception 'Pengajuan belum siap untuk penyampaian hasil.';
  end if;
  select (p.rincian_biaya->>'anvullen_per_sks')::bigint into v_tarif
  from public.pendaftaran p
  where p.id=v_pengajuan.pendaftaran_id and p.kode_prodi=v_pengajuan.kode_prodi
    and p.paket_biaya_id is not null;
  if v_tarif is null or v_tarif < 0 or v_tarif > 2147483647 then
    raise exception 'Tarif resmi RPL pada snapshot pendaftaran belum tersedia.';
  end if;
  update pmb_private.rpl_asesmen set status='disampaikan',
    tarif_per_sks=v_tarif::integer,disampaikan_pada=now() where id=p_asesmen;
  update pmb_private.rpl_pengajuan set status='menunggu_tanggapan'
  where id=v_pengajuan.id;
  insert into pmb_private.rpl_riwayat
    (pengajuan_id,asesmen_id,pengguna_id,tindakan,detail)
  values (v_pengajuan.id,p_asesmen,v_aktor,'sampaikan_hasil',
    jsonb_build_object('versi',v_asesmen.versi,'tarif_per_sks',v_tarif));
  return jsonb_build_object('asesmen_id',p_asesmen,'versi',v_asesmen.versi,
    'tarif_per_sks',v_tarif,'sks_sisa',v_asesmen.sisa_sks,
    'estimasi_anvullen',v_asesmen.sisa_sks::bigint*v_tarif);
end $$;
revoke all on function public.rpl_sampaikan_hasil(uuid) from public,anon;
grant execute on function public.rpl_sampaikan_hasil(uuid) to authenticated;

-- rpl_tanggapan_hasil.sql
create function public.rpl_tanggapi_hasil(
  p_pengajuan uuid,
  p_asesmen uuid,
  p_keputusan text,
  p_alasan text default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_pengajuan pmb_private.rpl_pengajuan%rowtype;
  v_asesmen pmb_private.rpl_asesmen%rowtype;
  v_aktor uuid := auth.uid();
  v_status text;
begin
  if v_aktor is null or not exists (
    select 1 from public.pengguna
    where id = v_aktor and peran = 'calon' and aktif
  ) then
    raise exception 'Calon tidak memiliki sesi aktif.';
  end if;
  if not exists (select 1 from pmb_private.rpl_pengaturan where aktif) then
    raise exception 'RPL belum aktif.';
  end if;
  if p_keputusan not in ('setuju', 'peninjauan') or p_keputusan is null then
    raise exception 'Keputusan hasil RPL tidak valid.';
  end if;
  if p_keputusan = 'peninjauan' and nullif(btrim(coalesce(p_alasan, '')), '') is null then
    raise exception 'Alasan peninjauan wajib diisi.';
  end if;

  select * into v_pengajuan
  from pmb_private.rpl_pengajuan
  where id = p_pengajuan and pengguna_id = v_aktor
  for update;
  if not found or v_pengajuan.status <> 'menunggu_tanggapan' then
    raise exception 'Pengajuan tidak tersedia untuk tanggapan.';
  end if;

  select * into v_asesmen
  from pmb_private.rpl_asesmen
  where id = p_asesmen and pengajuan_id = p_pengajuan and status = 'disampaikan'
  for update;
  if not found or exists (
    select 1 from pmb_private.rpl_asesmen
    where pengajuan_id = p_pengajuan and versi > v_asesmen.versi
  ) then
    raise exception 'Versi hasil yang ditanggapi bukan versi aktif.';
  end if;

  v_status := case p_keputusan when 'setuju' then 'disetujui' else 'peninjauan' end;
  insert into pmb_private.rpl_tanggapan_hasil
    (pengajuan_id, asesmen_id, pengguna_id, keputusan, alasan)
  values
    (p_pengajuan, p_asesmen, v_aktor, p_keputusan,
     case when p_keputusan = 'peninjauan' then btrim(p_alasan) else null end);
  update pmb_private.rpl_asesmen
  set status = case p_keputusan when 'setuju' then 'disetujui' else 'ditinjau_ulang' end
  where id = p_asesmen;
  update pmb_private.rpl_pengajuan set status = v_status where id = p_pengajuan;
  insert into pmb_private.rpl_riwayat
    (pengajuan_id, asesmen_id, pengguna_id, tindakan, detail)
  values
    (p_pengajuan, p_asesmen, v_aktor, 'tanggapan_hasil',
     jsonb_build_object('keputusan', p_keputusan, 'versi', v_asesmen.versi));
  return v_status;
end $$;

revoke all on function public.rpl_tanggapi_hasil(uuid,uuid,text,text) from public, anon;
grant execute on function public.rpl_tanggapi_hasil(uuid,uuid,text,text) to authenticated;

-- rpl_registrasi_dan_katalog.sql
create function public.rpl_terbitkan_tagihan(p_pengajuan uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_j pmb_private.rpl_pengajuan%rowtype; v_a pmb_private.rpl_asesmen%rowtype;
 v_p public.pendaftaran%rowtype; v_b public.paket_biaya_pmb%rowtype; v_biaya jsonb;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas PMB.'; end if;
 if not exists(select 1 from pmb_private.rpl_pengaturan where aktif) then raise exception 'RPL belum aktif.'; end if;
 select * into v_j from pmb_private.rpl_pengajuan where id=p_pengajuan for update;
 if not found or v_j.status<>'disetujui' then raise exception 'Persetujuan hasil belum tersedia.'; end if;
 select * into v_a from pmb_private.rpl_asesmen where pengajuan_id=v_j.id and status='disetujui' for update;
 if not found or not exists(select 1 from pmb_private.rpl_tanggapan_hasil
  where asesmen_id=v_a.id and keputusan='setuju' and pengguna_id=v_j.pengguna_id) then
  raise exception 'Versi hasil belum disetujui calon.'; end if;
 select * into v_p from public.pendaftaran where id=v_j.pendaftaran_id for update;
 select * into v_b from public.paket_biaya_pmb where id=v_p.paket_biaya_id;
 if not found or v_p.kode_prodi<>v_j.kode_prodi or v_b.kode_prodi<>v_j.kode_prodi or
  v_b.jalur<>'rpl' or v_b.anvullen_per_sks is distinct from v_a.tarif_per_sks or
  v_p.status not in ('dikirim','diperiksa') then
  raise exception 'Paket, tarif, prodi, atau status PMB berubah. Tinjau ulang sebelum menagih.'; end if;
 if not exists(select 1 from public.tagihan where pendaftaran_id=v_p.id and jenis='pendaftaran' and aktif and status='lunas')
  then raise exception 'Biaya pendaftaran belum lunas.'; end if;
 v_biaya:=public.hitung_paket_biaya_pmb(v_b.id,v_a.sisa_sks);
 if (v_biaya->>'anvullen_per_sks')::integer is distinct from v_a.tarif_per_sks or
  (v_biaya->>'sks_anvullen')::integer is distinct from v_a.sisa_sks or
  coalesce((v_biaya->>'menunggu_asesmen')::boolean,true) then
  raise exception 'Perhitungan biaya paket tidak cocok dengan hasil asesmen.'; end if;
 update public.pendaftaran set sks_anvullen=v_a.sisa_sks,rincian_biaya=v_biaya where id=v_p.id;
 perform public.proses_pendaftaran(v_p.id,'diterima','RPL: hasil asesmen versi '||v_a.versi||' disetujui calon.');
 if not exists(select 1 from public.tagihan where pendaftaran_id=v_p.id and jenis='kuliah_pertama' and aktif)
  and coalesce((v_biaya->>'tagihan_pertama')::bigint,-1)<>0 then
  raise exception 'Tagihan registrasi PMB tidak terbit.'; end if;
 update pmb_private.rpl_pengajuan set status='tagihan_registrasi' where id=v_j.id;
 insert into pmb_private.rpl_riwayat(pengajuan_id,asesmen_id,pengguna_id,tindakan,detail)
 values(v_j.id,v_a.id,auth.uid(),'terbitkan_tagihan',jsonb_build_object('versi',v_a.versi,
  'sks_diakui',v_a.sks_diakui,'sisa_sks',v_a.sisa_sks,'tarif_per_sks',v_a.tarif_per_sks));
 return jsonb_build_object('pendaftaranId',v_p.id,'asesmenId',v_a.id,'sisaSks',v_a.sisa_sks,
  'tarifPerSks',v_a.tarif_per_sks,'rincian',v_biaya);
end $$;
revoke all on function public.rpl_terbitkan_tagihan(uuid) from public,anon;
grant execute on function public.rpl_terbitkan_tagihan(uuid) to authenticated;

create function public.rpl_sinkron_registrasi(p_pengajuan uuid) returns text
language plpgsql security definer set search_path='' as $$
declare v_j pmb_private.rpl_pengajuan%rowtype; v_bayar boolean; v_nim boolean; v_baru text;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas PMB.'; end if;
 select * into v_j from pmb_private.rpl_pengajuan where id=p_pengajuan for update;
 if not found or v_j.status not in ('tagihan_registrasi','lunas') then raise exception 'Tahap registrasi tidak tersedia.'; end if;
 select exists(select 1 from public.tagihan where pendaftaran_id=v_j.pendaftaran_id and jenis='kuliah_pertama' and aktif and status='lunas') into v_bayar;
 if not v_bayar then
  select p.status='diterima' and (p.rincian_biaya->>'tagihan_pertama')::bigint=0 and
   not exists(select 1 from public.tagihan t where t.pendaftaran_id=p.id and t.jenis='kuliah_pertama' and t.aktif)
   into v_bayar from public.pendaftaran p where p.id=v_j.pendaftaran_id;
 end if;
 if v_bayar is distinct from true then raise exception 'Tagihan registrasi belum lunas.'; end if;
 select exists(select 1 from public.penerbitan_nim_pmb where pendaftaran_id=v_j.pendaftaran_id
  and status_nim='berlaku' and diterbitkan_pada is not null) into v_nim;
 v_baru:=case when v_nim then 'nim_terbit' else 'lunas' end;
 if v_j.status=v_baru then return v_baru; end if;
 update pmb_private.rpl_pengajuan set status=v_baru where id=v_j.id;
 insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan,detail)
 values(v_j.id,auth.uid(),'sinkron_registrasi',jsonb_build_object('dari',v_j.status,'ke',v_baru));
 return v_baru;
end $$;
revoke all on function public.rpl_sinkron_registrasi(uuid) from public,anon;
grant execute on function public.rpl_sinkron_registrasi(uuid) to authenticated;

create function public.rpl_tetapkan_kurikulum(p_pengajuan uuid,p_kurikulum uuid) returns void
language plpgsql security definer set search_path='' as $$
declare v_j pmb_private.rpl_pengajuan%rowtype;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas PMB.'; end if;
 select * into v_j from pmb_private.rpl_pengajuan where id=p_pengajuan for update;
 if not found or v_j.status not in ('menunggu_berkas','verifikasi_berkas','revisi_berkas') or
  not exists(select 1 from pmb_private.rpl_kurikulum where id=p_kurikulum and kode_prodi=v_j.kode_prodi and status='terbit')
  then raise exception 'Kurikulum terbit untuk prodi ini tidak tersedia.'; end if;
 update pmb_private.rpl_pengajuan set kurikulum_id=p_kurikulum where id=p_pengajuan;
 insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan,detail)
 values(p_pengajuan,auth.uid(),'tetapkan_kurikulum',jsonb_build_object('kurikulum_id',p_kurikulum));
end $$;
revoke all on function public.rpl_tetapkan_kurikulum(uuid,uuid) from public,anon;
grant execute on function public.rpl_tetapkan_kurikulum(uuid,uuid) to authenticated;

create function public.rpl_daftar_kurikulum(p_prodi text) returns table(id uuid,nama_versi text,sks_dasar integer)
language sql stable security definer set search_path='' as $$
 select k.id,k.nama_versi,k.sks_dasar from pmb_private.rpl_kurikulum k
 where k.kode_prodi=p_prodi and k.status='terbit' and exists(select 1 from pmb_private.rpl_pengaturan where aktif)
 and exists(select 1 from public.pengguna u where u.id=auth.uid() and u.aktif and
  (u.peran in ('admin','operator') and public.petugas_pmb() or
   u.peran='kaprodi' and auth.jwt()->>'aal'='aal2' and exists(select 1 from pmb_private.rpl_akses_prodi a
    where a.pengguna_id=u.id and a.kode_prodi=p_prodi and a.aktif)));
$$;
revoke all on function public.rpl_daftar_kurikulum(text) from public,anon;
grant execute on function public.rpl_daftar_kurikulum(text) to authenticated;

create function public.rpl_buat_kurikulum(p_prodi text,p_nama text,p_sks_dasar integer,p_sumber text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin PMB.'; end if;
 if nullif(btrim(coalesce(p_nama,'')),'') is null or nullif(btrim(coalesce(p_sumber,'')),'') is null or
  p_sks_dasar not between 1 and 400 or not exists(select 1 from public.program_studi where kode=p_prodi)
  then raise exception 'Prodi, nama, sumber, atau SKS kurikulum tidak valid.'; end if;
 insert into pmb_private.rpl_kurikulum(kode_prodi,nama_versi,sks_dasar,sumber)
 values(p_prodi,btrim(p_nama),p_sks_dasar,btrim(p_sumber)) returning id into v_id;
 return v_id;
end $$;
revoke all on function public.rpl_buat_kurikulum(text,text,integer,text) from public,anon;
grant execute on function public.rpl_buat_kurikulum(text,text,integer,text) to authenticated;

create function public.rpl_simpan_mata_kuliah(p_kurikulum uuid,p_kode text,p_nama text,p_sks integer,
 p_semester integer,p_sifat text default 'wajib') returns uuid
language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin PMB.'; end if;
 if not exists(select 1 from pmb_private.rpl_kurikulum where id=p_kurikulum and status='rancangan') or
  p_kode !~ '^[A-Z0-9_-]{2,24}$' or nullif(btrim(coalesce(p_nama,'')),'') is null or
  p_sks not between 1 and 12 or p_semester not between 1 and 16 or p_sifat not in ('wajib','pilihan')
  then raise exception 'Mata kuliah atau kurikulum rancangan tidak valid.'; end if;
 insert into pmb_private.rpl_mata_kuliah(kurikulum_id,kode,nama,sks,semester,sifat)
 values(p_kurikulum,p_kode,btrim(p_nama),p_sks,p_semester,p_sifat)
 on conflict (kurikulum_id,kode) do update set nama=excluded.nama,sks=excluded.sks,
  semester=excluded.semester,sifat=excluded.sifat,aktif=true returning id into v_id;
 return v_id;
end $$;
revoke all on function public.rpl_simpan_mata_kuliah(uuid,text,text,integer,integer,text) from public,anon;
grant execute on function public.rpl_simpan_mata_kuliah(uuid,text,text,integer,integer,text) to authenticated;

create function public.rpl_terbitkan_kurikulum(p_kurikulum uuid) returns void
language plpgsql security definer set search_path='' as $$
declare v_k pmb_private.rpl_kurikulum%rowtype; v_sks integer;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin PMB.'; end if;
 select * into v_k from pmb_private.rpl_kurikulum where id=p_kurikulum for update;
 if not found or v_k.status<>'rancangan' then raise exception 'Rancangan kurikulum tidak tersedia.'; end if;
 select coalesce(sum(sks),0) into v_sks from pmb_private.rpl_mata_kuliah where kurikulum_id=p_kurikulum and aktif;
 if v_sks<>v_k.sks_dasar then raise exception 'Jumlah SKS mata kuliah harus sama dengan SKS dasar kurikulum.'; end if;
 update pmb_private.rpl_kurikulum set status='arsip' where kode_prodi=v_k.kode_prodi and status='terbit';
 update pmb_private.rpl_kurikulum set status='terbit',terbit_pada=now() where id=p_kurikulum;
end $$;
revoke all on function public.rpl_terbitkan_kurikulum(uuid) from public,anon;
grant execute on function public.rpl_terbitkan_kurikulum(uuid) to authenticated;

create function public.rpl_katalog_kurikulum(p_prodi text) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',k.id,'nama',k.nama_versi,'sksDasar',k.sks_dasar,
  'status',k.status,'sumber',k.sumber,'mataKuliah',(select coalesce(jsonb_agg(jsonb_build_object(
   'id',m.id,'kode',m.kode,'nama',m.nama,'sks',m.sks,'semester',m.semester,'sifat',m.sifat)
   order by m.semester,m.kode),'[]'::jsonb) from pmb_private.rpl_mata_kuliah m
   where m.kurikulum_id=k.id and m.aktif)) order by k.dibuat_pada desc),'[]'::jsonb)
 from pmb_private.rpl_kurikulum k where k.kode_prodi=p_prodi and public.admin_pmb();
$$;
revoke all on function public.rpl_katalog_kurikulum(text) from public,anon;
grant execute on function public.rpl_katalog_kurikulum(text) to authenticated;

create function public.rpl_daftar_skala_nilai() returns table(huruf text,bobot numeric,aktif boolean)
language sql stable security definer set search_path='' as $$
 select s.huruf,s.bobot,s.aktif from pmb_private.rpl_skala_nilai s
 where exists(select 1 from public.pengguna u where u.id=auth.uid() and u.aktif
  and (u.peran in ('admin','operator') or u.peran='kaprodi' and auth.jwt()->>'aal'='aal2'))
 order by s.bobot desc,s.huruf;
$$;
revoke all on function public.rpl_daftar_skala_nilai() from public,anon;
grant execute on function public.rpl_daftar_skala_nilai() to authenticated;

create function public.rpl_simpan_skala_nilai(p_huruf text,p_bobot numeric,p_aktif boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.admin_pmb() then raise exception 'Hanya admin PMB.'; end if;
 if p_huruf !~ '^[A-Z][A-Z0-9+-]{0,3}$' or p_bobot not between 0 and 4 or p_aktif is null
  then raise exception 'Skala nilai tidak valid.'; end if;
 insert into pmb_private.rpl_skala_nilai(huruf,bobot,aktif) values(p_huruf,p_bobot,p_aktif)
 on conflict(huruf) do update set bobot=excluded.bobot,aktif=excluded.aktif;
end $$;
revoke all on function public.rpl_simpan_skala_nilai(text,numeric,boolean) from public,anon;
grant execute on function public.rpl_simpan_skala_nilai(text,numeric,boolean) to authenticated;

-- rpl_email.sql
create table pmb_private.rpl_email (
 id uuid primary key default gen_random_uuid(),
 riwayat_id uuid not null unique references pmb_private.rpl_riwayat(id),
 pengajuan_id uuid not null references pmb_private.rpl_pengajuan(id),
 jenis text not null check(jenis in ('perbaikan_berkas','hasil_asesmen','tagihan_registrasi')),
 kunci uuid, percobaan integer not null default 0,
 coba_pada timestamptz not null default now(), selesai_pada timestamptz,
 hasil text check(hasil in ('terkirim','lewati','cek_smtp','gagal'))
);
alter table pmb_private.rpl_email enable row level security;
revoke all on pmb_private.rpl_email from public,anon,authenticated,service_role;
create index rpl_email_menunggu on pmb_private.rpl_email(coba_pada) where selesai_pada is null;

create function pmb_private.rpl_antrikan_email() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_jenis text;
begin
 v_jenis:=case when new.tindakan='minta_perbaikan' then 'perbaikan_berkas'
  when new.tindakan='sampaikan_hasil' then 'hasil_asesmen'
  when new.tindakan='terbitkan_tagihan' then 'tagihan_registrasi' end;
 if v_jenis is not null then
  insert into pmb_private.rpl_email(riwayat_id,pengajuan_id,jenis) values(new.id,new.pengajuan_id,v_jenis);
 end if;
 return new;
end $$;
revoke all on function pmb_private.rpl_antrikan_email() from public,anon,authenticated;
create trigger rpl_email_peristiwa after insert on pmb_private.rpl_riwayat
 for each row execute function pmb_private.rpl_antrikan_email();

create function public.rpl_ambil_email(p_pengajuan uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_tugas pmb_private.rpl_email%rowtype; v_isi jsonb;
begin
 update pmb_private.rpl_email set kunci=gen_random_uuid(),coba_pada=now()+interval '8 minutes',percobaan=percobaan+1
 where id=(select e.id from pmb_private.rpl_email e where (p_pengajuan is null or e.pengajuan_id=p_pengajuan)
  and e.selesai_pada is null and e.coba_pada<=now() order by e.coba_pada,e.id for update skip locked limit 1)
 returning * into v_tugas;
 if not found then return null; end if;
 select jsonb_build_object('id',v_tugas.id,'kunci',v_tugas.kunci,'jenis',v_tugas.jenis,
  'nama',p.nama,'nomor',p.nomor,'email',a.email) into v_isi
 from pmb_private.rpl_pengajuan j
 join public.pendaftaran p on p.id=j.pendaftaran_id
 join public.data_awal_pendaftaran a on a.pendaftaran_id=p.id
 join public.pengguna u on u.id=j.pengguna_id and u.peran='calon' and u.aktif
 where j.id=v_tugas.pengajuan_id and nullif(btrim(a.email),'') is not null
  and ((v_tugas.jenis='perbaikan_berkas' and j.status='revisi_berkas')
   or (v_tugas.jenis='hasil_asesmen' and j.status='menunggu_tanggapan')
   or (v_tugas.jenis='tagihan_registrasi' and j.status in ('tagihan_registrasi','lunas','nim_terbit')));
 return coalesce(v_isi,jsonb_build_object('id',v_tugas.id,'kunci',v_tugas.kunci,'jenis','lewati'));
end $$;
create function public.rpl_selesaikan_email(p_id uuid,p_kunci uuid,p_hasil text) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 if p_hasil is null or p_hasil not in ('terkirim','lewati','cek_smtp','gagal') then
  raise exception 'Hasil tugas tidak dikenal'; end if;
 update pmb_private.rpl_email set kunci=null,hasil=p_hasil,
  selesai_pada=case when p_hasil<>'gagal' or percobaan>=10 then now() end,
  coba_pada=now()+make_interval(mins=>least(60,power(2,least(percobaan-1,6))::int))
 where id=p_id and kunci=p_kunci and selesai_pada is null;
 return found;
end $$;
revoke all on function public.rpl_ambil_email(uuid),public.rpl_selesaikan_email(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.rpl_ambil_email(uuid),public.rpl_selesaikan_email(uuid,uuid,text) to service_role;

commit;
