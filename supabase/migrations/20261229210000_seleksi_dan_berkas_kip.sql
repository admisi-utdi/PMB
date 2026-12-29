-- Tahap pemberkasan KIP memakai versi konfigurasi PMB yang dipilih saat pencalonan.
alter table public.persyaratan_pmb drop constraint persyaratan_pmb_tahap_check;
alter table public.persyaratan_pmb
 add column kategori_kip text,
 add column prioritas_kip integer,
 add constraint persyaratan_pmb_tahap_check check (tahap in (2,3,4)),
 add constraint persyaratan_kip_khusus check (
  case when tahap=4 then coalesce(kelompok='kip' and jenis like 'kip\_pasca\_%' escape '\' and
    length(trim(kategori_kip)) between 1 and 60 and
    (prioritas_kip is null or prioritas_kip between 1 and 99),false)
  else kategori_kip is null and prioritas_kip is null end);
create unique index persyaratan_kip_satu_jenis on public.persyaratan_pmb(konfigurasi_id,jenis) where tahap=4;

create function pmb_private.isi_persyaratan_kip(p_konfigurasi uuid) returns void
language sql set search_path='' as $$
 insert into public.persyaratan_pmb(konfigurasi_id,tahap,jenis,nama,kelompok,kategori_kip,prioritas_kip,wajib,urutan)
 select p_konfigurasi,4,'kip_pasca_'||d.jenis,d.nama,'kip',d.kategori,d.prioritas,d.wajib,d.urutan
 from (values
  ('desil','Terdaftar DTKS Desil 1–4','Bukti sosial',1,false,10),
  ('penghasilan_sktm','Surat Keterangan Penghasilan ≤ UMP + SKTM','Bukti sosial',2,false,20),
  ('kartu_peserta','Kartu Peserta KIP Kuliah','Dokumen KIP',null,true,30),
  ('formulir_peserta','Formulir Peserta KIP Kuliah','Dokumen KIP',null,true,40),
  ('ktp','Kartu Tanda Penduduk (KTP)','Identitas',null,true,50),
  ('kk','Kartu Keluarga','Identitas',null,true,60),
  ('rapor','Rapor Sekolah','Akademik',null,true,70),
  ('ijazah_skl','Ijazah atau Surat Keterangan Lulus','Akademik',null,true,80),
  ('prestasi','Sertifikat Prestasi','Akademik',null,false,90),
  ('rekening_listrik','Bukti Kepemilikan Rekening Listrik','Aset/Utilitas',null,true,100),
  ('pbb','Tagihan PBB Terbaru','Aset/Utilitas',null,true,110)
 ) d(jenis,nama,kategori,prioritas,wajib,urutan)
 on conflict(konfigurasi_id,jenis) where tahap=4 do nothing
$$;
revoke all on function pmb_private.isi_persyaratan_kip(uuid) from public,anon,authenticated;
select pmb_private.isi_persyaratan_kip(id) from public.konfigurasi_pmb where status in ('terbit','rancangan');

create or replace function public.salin_persyaratan_pmb() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_sumber uuid;
begin
 if new.status<>'rancangan' then return new; end if;
 select id into v_sumber from public.konfigurasi_pmb
 where id<>new.id and status='terbit' order by terbit_pada desc nulls last limit 1;
 if v_sumber is null then
  perform pmb_private.isi_persyaratan_kip(new.id);
  return new;
 end if;
 insert into public.persyaratan_pmb
  (konfigurasi_id,jenis,nama,keterangan,jenjang,jalur,kelompok,dasar_seleksi,
   kode_prodi,paket_id,klaim_s2,format_berkas,wajib,aktif,urutan,kelas,tahap,kategori_kip,prioritas_kip)
 select new.id,r.jenis,r.nama,r.keterangan,r.jenjang,r.jalur,r.kelompok,r.dasar_seleksi,
   r.kode_prodi,pbaru.id,r.klaim_s2,r.format_berkas,r.wajib,r.aktif,r.urutan,r.kelas,r.tahap,r.kategori_kip,r.prioritas_kip
 from public.persyaratan_pmb r
 left join public.paket_biaya_pmb plama on plama.id=r.paket_id
 left join lateral (
   select p.id from public.paket_biaya_pmb p
   left join public.gelombang_pmb gl on gl.id=plama.gelombang_id
   left join public.gelombang_pmb gb on gb.id=p.gelombang_id
   where p.konfigurasi_id=new.id and p.kode_prodi=plama.kode_prodi
     and p.nama=plama.nama and p.kelompok=plama.kelompok
     and p.program is not distinct from plama.program and p.hasil=plama.hasil
     and gb.nama is not distinct from gl.nama
   order by p.id limit 1
 ) pbaru on true
 where r.konfigurasi_id=v_sumber and (r.paket_id is null or pbaru.id is not null);
 return new;
end $$;

create table pmb_private.kip_portal_pmb(
 tahun integer not null check(tahun between 2000 and 2099),
 nik text not null check(nik ~ '^[0-9]{16}$'),
 nomor_kip text not null check(nomor_kip ~ '^[0-9]{19,20}$'),
 nama text check(length(nama)<=150),
 nisn text check(nisn ~ '^[0-9]{10}$'),
 desil text check(length(desil)<=80),
 prodi_1 text check(length(prodi_1)<=150),
 prodi_2 text check(length(prodi_2)<=150),
 diimpor_pada timestamptz not null default now(),
 diimpor_oleh uuid references public.pengguna(id) on delete set null,
 primary key(tahun,nik),
 unique(tahun,nomor_kip)
);
create table pmb_private.kip_seleksi_pmb(
 pendaftaran_id uuid primary key references public.pendaftaran(id) on delete cascade,
 nilai_tpa numeric(8,2) check(nilai_tpa>=0),
 jadwal_wawancara timestamptz,
 hasil_wawancara text not null default 'belum' check(hasil_wawancara in ('belum','pending','lulus','tidak_lulus')),
 catatan text not null default '' check(length(catatan)<=1000),
 prodi_dicalonkan text references public.program_studi(kode),
 dicalonkan_pada timestamptz,
 versi_berkas uuid references public.konfigurasi_pmb(id),
 mundur_pada timestamptz,
 petugas_id uuid references public.pengguna(id) on delete set null,
 revisi uuid not null default gen_random_uuid()
);
create table pmb_private.kip_periksa_berkas_pmb(
 berkas_id uuid primary key references public.berkas_pendaftaran(id) on delete cascade,
 status text not null check(status in ('menunggu','sesuai','perbaiki')),
 catatan text not null default '' check(length(catatan)<=1000),
 revisi uuid not null default gen_random_uuid()
);
alter table pmb_private.kip_portal_pmb enable row level security;
alter table pmb_private.kip_seleksi_pmb enable row level security;
alter table pmb_private.kip_periksa_berkas_pmb enable row level security;
revoke all on pmb_private.kip_portal_pmb,pmb_private.kip_seleksi_pmb,pmb_private.kip_periksa_berkas_pmb from public,anon,authenticated;

create view pmb_private.kip_calon_terdaftar as
 select p.id,p.nomor,p.nama,p.pengguna_id,p.status,p.mundur_pada,p.hasil_pembiayaan,
        p.kode_prodi,p.konfigurasi_id,k.tahun_akademik_mulai as tahun,k.kelompok_periode_id,
        a.nomor_identitas as nik,d.kode_prodi_2
 from public.pendaftaran p
 join public.konfigurasi_pmb k on k.id=p.konfigurasi_id
 join public.data_kip_pendaftaran d on d.pendaftaran_id=p.id
 left join public.data_awal_pendaftaran a on a.pendaftaran_id=p.id and a.jenis_identitas='nik';
revoke all on pmb_private.kip_calon_terdaftar from public,anon,authenticated;

create function public.impor_portal_kip_pmb(p_tahun integer,p_baris jsonb,p_simpan boolean default false)
returns jsonb language plpgsql security definer set search_path='' as $$
declare hasil jsonb;
begin
 if not public.admin_pmb() then raise exception 'Impor KIP hanya untuk Admin aktif'; end if;
 if p_tahun is null or p_tahun not between 2000 and 2099 or not exists(
    select 1 from public.konfigurasi_pmb k where k.tahun_akademik_mulai=p_tahun
 ) then raise exception 'Pilih tahun akademik yang sudah tersedia di PMB'; end if;
 if jsonb_typeof(p_baris) is distinct from 'array' or jsonb_array_length(p_baris) not between 1 and 5000 then
  raise exception 'Jumlah baris impor harus antara 1 dan 5.000';
 end if;
 perform pg_advisory_xact_lock(183405,p_tahun);
 with baca as (
  select * from jsonb_to_recordset(p_baris) as b(baris integer,nik text,nomor_kip text,nama text,nisn text,desil text,prodi_1 text,prodi_2 text)
 ), hitung as (
  select b.*,count(*) over(partition by b.nik) as nik_ganda,
   count(*) over(partition by b.nomor_kip) as nomor_ganda,
   (select count(*) from pmb_private.kip_calon_terdaftar c
     where c.tahun=p_tahun and c.nik=b.nik and c.mundur_pada is null) as cocok
  from baca b
 ), klasifikasi as (
  select h.*,
   case when h.nik is null or h.nik !~ '^[0-9]{16}$' then 'NIK harus 16 digit'
    when h.nomor_kip is null or h.nomor_kip !~ '^[0-9]{19,20}$' then 'Nomor pendaftaran KIP tidak utuh'
    when h.nik_ganda>1 then 'NIK ganda di berkas'
    when h.nomor_ganda>1 or exists(select 1 from pmb_private.kip_portal_pmb k
      where k.tahun=p_tahun and k.nomor_kip=h.nomor_kip and k.nik<>h.nik) then 'Nomor pendaftaran KIP ganda'
    when h.cocok>1 then 'Ada beberapa pendaftaran PMB dengan NIK yang sama'
    else null end as masalah
  from hitung h
 ), simpan as (
  insert into pmb_private.kip_portal_pmb as lama(tahun,nik,nomor_kip,nama,nisn,desil,prodi_1,prodi_2,diimpor_oleh)
  select p_tahun,b.nik,b.nomor_kip,nullif(left(btrim(b.nama),150),''),
   case when b.nisn ~ '^[0-9]{8,10}$' then lpad(b.nisn,10,'0') end,
   nullif(left(btrim(b.desil),80),''),nullif(left(btrim(b.prodi_1),150),''),
   nullif(left(btrim(b.prodi_2),150),''),auth.uid()
  from klasifikasi b where p_simpan and b.masalah is null
  on conflict(tahun,nik) do update set nomor_kip=excluded.nomor_kip,
   nama=coalesce(excluded.nama,lama.nama),nisn=coalesce(excluded.nisn,lama.nisn),
   desil=coalesce(excluded.desil,lama.desil),prodi_1=coalesce(excluded.prodi_1,lama.prodi_1),
   prodi_2=coalesce(excluded.prodi_2,lama.prodi_2),diimpor_pada=now(),diimpor_oleh=auth.uid()
  where (lama.nomor_kip,lama.nama,lama.nisn,lama.desil,lama.prodi_1,lama.prodi_2)
   is distinct from (excluded.nomor_kip,coalesce(excluded.nama,lama.nama),coalesce(excluded.nisn,lama.nisn),
    coalesce(excluded.desil,lama.desil),coalesce(excluded.prodi_1,lama.prodi_1),coalesce(excluded.prodi_2,lama.prodi_2))
  returning nik
 )
 select jsonb_build_object(
  'cocok',count(*) filter(where b.masalah is null and b.cocok=1),
  'belum_pmb',count(*) filter(where b.masalah is null and b.cocok=0),
  'perlu_periksa',count(*) filter(where b.masalah is not null),
  'tersimpan',(select count(*) from simpan),
  'masalah',coalesce((select jsonb_agg(i order by i.baris) from
   (select baris,masalah from klasifikasi where masalah is not null order by baris limit 50) i),'[]'::jsonb))
 into hasil from klasifikasi b;
 return hasil;
end $$;

create function public.antrean_kip_pmb(p_tahun integer,p_cari text default '',p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.admin_pmb() then raise exception 'Antrean KIP hanya untuk Admin aktif'; end if;
 return coalesce((
  select jsonb_agg(to_jsonb(q) order by q.nomor desc,q.id) from (
   select c.id,c.nomor,c.nama,c.kode_prodi,c.kode_prodi_2,k.nomor_kip,k.desil,k.prodi_1,k.prodi_2,
    c.mundur_pada is not null as pmb_mundur,c.hasil_pembiayaan='menunggu' and c.status in ('dikirim','diperiksa') as bisa_dicalonkan,
    s.nilai_tpa,s.jadwal_wawancara,coalesce(s.hasil_wawancara,'belum') as hasil_wawancara,s.catatan,
    s.prodi_dicalonkan,s.dicalonkan_pada,s.mundur_pada,s.revisi,
    case when k.nik is null then 'belum' when
      (select count(*) from pmb_private.kip_calon_terdaftar d where d.tahun=c.tahun and d.nik=c.nik and d.mundur_pada is null)>1
     then 'periksa' else 'cocok' end as status_portal
   from pmb_private.kip_calon_terdaftar c
   left join pmb_private.kip_portal_pmb k on (k.tahun,k.nik)=(c.tahun,c.nik)
   left join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=c.id
   where c.tahun=p_tahun and strpos(lower(c.nomor||' '||c.nama||' '||coalesce(k.nomor_kip,'')),lower(left(btrim(coalesce(p_cari,'')),100)))>0
   order by c.nomor desc,c.id limit 21 offset greatest(0,coalesce(p_offset,0))
  ) q
 ),'[]'::jsonb);
end $$;

create function public.simpan_seleksi_kip_pmb(p_id uuid,p_revisi uuid,p_nilai numeric,p_jadwal timestamptz,p_hasil text,p_catatan text,p_prodi text default null,p_mundur boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare c record; s pmb_private.kip_seleksi_pmb%rowtype; versi uuid; revisi_baru uuid;
begin
 if not public.admin_pmb() then raise exception 'Pemeriksaan KIP hanya untuk Admin aktif'; end if;
 perform 1 from public.pendaftaran where id=p_id for update;
 select * into c from pmb_private.kip_calon_terdaftar where id=p_id;
 if not found or c.mundur_pada is not null or c.status not in ('dikirim','diperiksa') or c.hasil_pembiayaan<>'menunggu' then
  raise exception 'Pendaftaran ini sudah keluar dari seleksi KIP';
 end if;
 select * into s from pmb_private.kip_seleksi_pmb where pendaftaran_id=p_id;
 if s.revisi is distinct from p_revisi then raise exception 'Data seleksi berubah. Muat ulang sebelum menyimpan'; end if;
 if s.mundur_pada is not null then raise exception 'Pencalonan telah ditutup'; end if;
 if p_hasil not in ('belum','pending','lulus','tidak_lulus') or p_hasil is null or
  (p_nilai is not null and (p_nilai<0 or p_nilai>999999.99)) or length(coalesce(p_catatan,''))>1000 then
  raise exception 'Periksa nilai TPA, hasil wawancara, dan catatan';
 end if;
 if p_mundur then
  if s.dicalonkan_pada is null or length(trim(coalesce(p_catatan,'')))<3 then
   raise exception 'Pengunduran diri memerlukan pencalonan dan catatan';
  end if;
  update pmb_private.kip_seleksi_pmb set mundur_pada=now(),catatan=trim(p_catatan),
   petugas_id=auth.uid(),revisi=gen_random_uuid() where pendaftaran_id=p_id returning revisi into revisi_baru;
  return revisi_baru;
 end if;
 if s.dicalonkan_pada is not null and (p_prodi is not null or p_hasil<>'lulus' or p_nilai is null) then
  raise exception 'Calon sudah dicalonkan. Hasil lulus dan prodi pencalonan dikunci';
 end if;
 if p_prodi is not null then
  if p_nilai is null or p_hasil<>'lulus' or (c.kode_prodi is distinct from p_prodi and c.kode_prodi_2 is distinct from p_prodi) then
   raise exception 'Pencalonan memerlukan nilai TPA, wawancara lulus, dan prodi pilihan calon';
  end if;
  if not exists(select 1 from pmb_private.kip_portal_pmb k where k.tahun=c.tahun and k.nik=c.nik)
   or (select count(*) from pmb_private.kip_calon_terdaftar d where d.tahun=c.tahun and d.nik=c.nik and d.mundur_pada is null)<>1 then
   raise exception 'Cocokkan nomor pendaftaran calon dengan data KIP Kementerian terlebih dahulu';
  end if;
  select k.id into versi from public.konfigurasi_pmb k where k.kelompok_periode_id=c.kelompok_periode_id and k.status='terbit'
   order by k.terbit_pada desc nulls last limit 1;
  versi:=coalesce(versi,c.konfigurasi_id);
  if not exists(select 1 from public.persyaratan_pmb where konfigurasi_id=versi and tahap=4 and aktif) then
   raise exception 'Persyaratan Khusus KIP belum diterbitkan';
  end if;
 end if;
 insert into pmb_private.kip_seleksi_pmb as lama(pendaftaran_id,nilai_tpa,jadwal_wawancara,hasil_wawancara,
  catatan,prodi_dicalonkan,dicalonkan_pada,versi_berkas,petugas_id)
 values(p_id,p_nilai,p_jadwal,p_hasil,trim(coalesce(p_catatan,'')),p_prodi,case when p_prodi is not null then now() end,versi,auth.uid())
 on conflict(pendaftaran_id) do update set nilai_tpa=excluded.nilai_tpa,jadwal_wawancara=excluded.jadwal_wawancara,
  hasil_wawancara=excluded.hasil_wawancara,catatan=excluded.catatan,
  prodi_dicalonkan=coalesce(excluded.prodi_dicalonkan,lama.prodi_dicalonkan),
  dicalonkan_pada=coalesce(excluded.dicalonkan_pada,lama.dicalonkan_pada),
  versi_berkas=coalesce(excluded.versi_berkas,lama.versi_berkas),petugas_id=auth.uid(),revisi=gen_random_uuid()
 returning revisi into revisi_baru;
 return revisi_baru;
end $$;

create function public.status_seleksi_kip_calon_pmb()
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',c.id,'portal_cocok',k.nik is not null and
  (select count(*) from pmb_private.kip_calon_terdaftar d where d.tahun=c.tahun and d.nik=c.nik and d.mundur_pada is null)=1,
  'nilai_tpa',s.nilai_tpa,
  'jadwal_wawancara',s.jadwal_wawancara,'hasil_wawancara',s.hasil_wawancara,
  'prodi_dicalonkan',coalesce(ps.nama,s.prodi_dicalonkan),
  'dicalonkan',s.dicalonkan_pada is not null,
  'mundur',s.mundur_pada is not null,
  'bisa_unggah',s.dicalonkan_pada is not null and s.mundur_pada is null and c.hasil_pembiayaan='menunggu' and c.status in ('dikirim','diperiksa'))
 from pmb_private.kip_calon_terdaftar c
 left join pmb_private.kip_portal_pmb k on (k.nik,k.tahun)=(c.nik,c.tahun)
 left join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=c.id
 left join public.program_studi ps on ps.kode=s.prodi_dicalonkan
 where public.calon_pmb_aktif() and c.pengguna_id=auth.uid() and c.mundur_pada is null
  and ((c.hasil_pembiayaan='menunggu' and c.status<>'ditolak') or s.dicalonkan_pada is not null)
 order by c.nomor desc,c.id limit 1
$$;

create function pmb_private.aturan_berkas_kip(p_id uuid)
returns setof public.persyaratan_pmb language sql stable set search_path='' as $$
 select a.* from pmb_private.kip_seleksi_pmb s
 join public.persyaratan_pmb a on a.konfigurasi_id=s.versi_berkas and a.tahap=4 and a.aktif
 where s.pendaftaran_id=p_id and s.dicalonkan_pada is not null
$$;
revoke all on function pmb_private.aturan_berkas_kip(uuid) from public,anon,authenticated;

create function public.aturan_unggah_kip_pmb(p_id uuid,p_pemilik uuid,p_jenis text)
returns table(nama text,format_berkas text[]) language sql stable security definer set search_path='' as $$
 select a.nama,a.format_berkas from public.pendaftaran p
 join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=p.id
 cross join lateral pmb_private.aturan_berkas_kip(p.id) a
 where p.id=p_id and p.pengguna_id=p_pemilik and a.jenis=p_jenis
   and p.status in ('dikirim','diperiksa') and p.hasil_pembiayaan='menunggu'
   and p.mundur_pada is null and s.mundur_pada is null
$$;
revoke all on function public.aturan_unggah_kip_pmb(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.aturan_unggah_kip_pmb(uuid,uuid,text) to service_role;

create function public.berkas_pencalonan_kip_pmb(p_id uuid)
returns table(jenis text,nama text,keterangan text,format_berkas text[],wajib boolean,berkas_id uuid,
 nama_asli text,lokasi_berkas text,status text,catatan text,revisi uuid,kategori_kip text,prioritas_kip integer)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.admin_pmb() and not (public.calon_pmb_aktif() and exists(
  select 1 from public.pendaftaran p where p.id=p_id and p.pengguna_id=auth.uid()
 )) then raise exception 'Pendaftaran tidak tersedia'; end if;
 return query select a.jenis,a.nama,a.keterangan,a.format_berkas,a.wajib,b.id,b.nama_asli,b.lokasi_berkas,
  case when b.id is null then 'belum_unggah' else coalesce(v.status,'menunggu') end,coalesce(v.catatan,''),coalesce(v.revisi,b.id),
  a.kategori_kip,a.prioritas_kip
 from pmb_private.aturan_berkas_kip(p_id) a
 left join public.berkas_pendaftaran b on b.pendaftaran_id=p_id and b.jenis=a.jenis
 left join pmb_private.kip_periksa_berkas_pmb v on v.berkas_id=b.id
 order by a.urutan,a.nama;
end $$;

create function public.kirim_berkas_pencalonan_kip_pmb(p_id uuid,p_dokumen jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare pemilik uuid:=auth.uid(); a record; b public.berkas_pendaftaran%rowtype;
 jenis_unggahan text; lokasi text; nama_asli text;
begin
 if not public.calon_pmb_aktif() or jsonb_typeof(p_dokumen) is distinct from 'array' or jsonb_array_length(p_dokumen)<>1 then
  raise exception 'Unggahan KIP tidak valid';
 end if;
 perform 1 from public.pendaftaran p where p.id=p_id and p.pengguna_id=pemilik for update;
 if not found then raise exception 'Pendaftaran tidak tersedia'; end if;
 jenis_unggahan:=p_dokumen->0->>'jenis';
 lokasi:=p_dokumen->0->>'lokasi';
 nama_asli:=left(trim(coalesce(p_dokumen->0->>'nama','')),180);
 select * into a from public.aturan_unggah_kip_pmb(p_id,pemilik,jenis_unggahan);
 if not found or lokasi is null or nama_asli='' then raise exception 'Berkas KIP belum dapat diunggah'; end if;
 select * into b from public.berkas_pendaftaran where pendaftaran_id=p_id and jenis=jenis_unggahan;
 if b.lokasi_berkas=lokasi then return; end if;
 if b.id is not null and not exists(select 1 from pmb_private.kip_periksa_berkas_pmb v where v.berkas_id=b.id and v.status='perbaiki') then
  raise exception 'Admin harus meminta perbaikan sebelum berkas dapat diganti';
 end if;
 if starts_with(lokasi,pemilik::text||'/drive/') then
  update public.unggahan_drive_pmb u set pendaftaran_id=p_id where u.lokasi_berkas=lokasi and u.pengguna_id=pemilik
   and u.jenis=jenis_unggahan and u.mime=any(a.format_berkas) and u.pendaftaran_id is null and u.pengunggah_admin_id is null
  returning u.nama_asli into nama_asli;
  if not found then raise exception 'Berkas belum terunggah atau formatnya tidak sesuai'; end if;
 elsif not starts_with(lokasi,pemilik::text||'/'||jenis_unggahan||'/') or not exists (
  select 1 from storage.objects o where o.bucket_id='berkas-pmb' and o.name=lokasi
   and o.metadata->>'mimetype'=any(a.format_berkas) and (o.metadata->>'size')::numeric between 1 and 6291456
 ) then raise exception 'Berkas belum terunggah atau formatnya tidak sesuai';
 end if;
 insert into public.berkas_pendaftaran(pendaftaran_id,jenis,lokasi_berkas,nama_asli)
 values(p_id,jenis_unggahan,lokasi,nama_asli)
 on conflict(pendaftaran_id,jenis) do update set lokasi_berkas=excluded.lokasi_berkas,nama_asli=excluded.nama_asli;
 update pmb_private.kip_periksa_berkas_pmb set status='menunggu',revisi=gen_random_uuid() where berkas_id=b.id;
end $$;

create function public.periksa_berkas_pencalonan_kip_pmb(p_id uuid,p_berkas uuid,p_revisi uuid,p_status text,p_catatan text)
returns void language plpgsql security definer set search_path='' as $$
declare catatan_baru text:=trim(coalesce(p_catatan,''));
begin
 if not public.admin_pmb() then raise exception 'Pemeriksaan hanya untuk Admin aktif'; end if;
 if p_status is null or p_status not in ('sesuai','perbaiki') or length(catatan_baru)>1000
    or (p_status='perbaiki' and length(catatan_baru)<3) then raise exception 'Isi catatan perbaikan antara 3 dan 1.000 karakter'; end if;
 perform 1 from public.pendaftaran p join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=p.id
 where p.id=p_id and p.status in ('dikirim','diperiksa') and p.hasil_pembiayaan='menunggu'
  and p.mundur_pada is null and s.dicalonkan_pada is not null and s.mundur_pada is null for update of p;
 if not found then raise exception 'Pemeriksaan berkas KIP telah ditutup'; end if;
 if not exists(select 1 from public.berkas_pendaftaran b join pmb_private.aturan_berkas_kip(p_id) a on a.jenis=b.jenis
   left join pmb_private.kip_periksa_berkas_pmb v on v.berkas_id=b.id
   where b.id=p_berkas and b.pendaftaran_id=p_id and coalesce(v.revisi,b.id)=p_revisi
 ) then raise exception 'Berkas sudah berubah. Muat ulang sebelum memeriksa'; end if;
 insert into pmb_private.kip_periksa_berkas_pmb(berkas_id,status,catatan) values(p_berkas,p_status,catatan_baru)
 on conflict(berkas_id) do update set status=excluded.status,catatan=excluded.catatan,revisi=gen_random_uuid();
end $$;

revoke all on function public.impor_portal_kip_pmb(integer,jsonb,boolean),
 public.antrean_kip_pmb(integer,text,integer),
 public.simpan_seleksi_kip_pmb(uuid,uuid,numeric,timestamptz,text,text,text,boolean),
 public.status_seleksi_kip_calon_pmb(),public.berkas_pencalonan_kip_pmb(uuid),
 public.kirim_berkas_pencalonan_kip_pmb(uuid,jsonb),
 public.periksa_berkas_pencalonan_kip_pmb(uuid,uuid,uuid,text,text) from public,anon;
grant execute on function public.impor_portal_kip_pmb(integer,jsonb,boolean),
 public.antrean_kip_pmb(integer,text,integer),
 public.simpan_seleksi_kip_pmb(uuid,uuid,numeric,timestamptz,text,text,text,boolean),
 public.status_seleksi_kip_calon_pmb(),public.berkas_pencalonan_kip_pmb(uuid),
 public.kirim_berkas_pencalonan_kip_pmb(uuid,jsonb),
 public.periksa_berkas_pencalonan_kip_pmb(uuid,uuid,uuid,text,text) to authenticated;
