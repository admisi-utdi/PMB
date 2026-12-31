-- Periode terbit dipisah menurut tahun akademik dan semester masuk.
drop index if exists public.satu_periode_terbit;
create unique index satu_periode_terbit
 on public.konfigurasi_pmb(tahun_akademik_mulai,semester_masuk)
 where status='terbit';

create or replace function pmb_private.pisah_kelompok_periode_baru() returns trigger
language plpgsql set search_path='' as $$
begin
 if new.status='rancangan' and exists (
  select 1 from public.konfigurasi_pmb k
  where k.id<>new.id and k.kelompok_periode_id=new.kelompok_periode_id
   and k.status='terbit' and (k.tahun_akademik_mulai,k.semester_masuk)
    is distinct from (new.tahun_akademik_mulai,new.semester_masuk)
 ) then new.kelompok_periode_id:=gen_random_uuid(); end if;
 return new;
end $$;
create trigger pisah_kelompok_periode_baru before update of tahun_akademik_mulai,semester_masuk
 on public.konfigurasi_pmb for each row execute function pmb_private.pisah_kelompok_periode_baru();

create or replace function public.terbitkan_pmb(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare v_tahun integer; v_semester text;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin'; end if;
 perform pg_advisory_xact_lock(2027001);
 select tahun_akademik_mulai,semester_masuk into v_tahun,v_semester
 from public.konfigurasi_pmb
 where id=p_id and status='rancangan' and mulai is not null and selesai is not null for update;
 if not found then raise exception 'Lengkapi periode rancangan'; end if;
 if not exists(select 1 from public.pengaturan_prodi where konfigurasi_id=p_id and dibuka) then
  raise exception 'Buka sedikitnya satu prodi'; end if;
 if exists(select 1 from public.pengaturan_prodi where konfigurasi_id=p_id and dibuka
  and (biaya_daftar is null or cardinality(seleksi)=0 or cardinality(cara_kuliah)=0)) then
  raise exception 'Lengkapi biaya daftar dan pilihan prodi yang dibuka'; end if;
 update public.konfigurasi_pmb set status='arsip'
 where status='terbit' and tahun_akademik_mulai=v_tahun and semester_masuk=v_semester;
 update public.konfigurasi_pmb set status='terbit',terbit_pada=now() where id=p_id;
end $$;

create or replace function public.nomori_pendaftaran_pmb() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_tahun integer;v_semester text;v_urutan integer;v_jenjang text;v_jalur text;
begin
 select tahun_akademik_mulai,semester_masuk into v_tahun,v_semester
 from public.konfigurasi_pmb where id=new.konfigurasi_id;
 if v_tahun is null then raise exception 'Tahun akademik belum ditetapkan'; end if;
 select jenjang into v_jenjang from public.program_studi where kode=new.kode_prodi;
 select jalur into v_jalur from public.paket_biaya_pmb where id=new.paket_biaya_id;
 if v_jenjang='S1' and v_semester='genap' and coalesce(v_jalur,'non_rpl')<>'rpl' then
  raise exception 'Semester genap hanya tersedia untuk S2 dan S1 RPL';
 end if;
 insert into public.nomor_urut_pmb(tahun_akademik_mulai,nomor_terakhir)
 values(v_tahun,1)
 on conflict(tahun_akademik_mulai) do update
 set nomor_terakhir=public.nomor_urut_pmb.nomor_terakhir+1
 returning nomor_terakhir into v_urutan;
 if v_urutan>99999 then raise exception 'Kapasitas nomor pendaftaran tahun akademik % telah habis',v_tahun; end if;
 new.nomor:=right(v_tahun::text,2)||lpad(v_urutan::text,5,'0');
 return new;
end $$;

-- Koreksi pembiayaan oleh Admisi menerima angka 5–6; bukti Desil tetap wajib.
-- Bentuk fungsi yang sudah terpasang dipertahankan agar perubahan lain tidak tertimpa.
do $$
declare v_sql text; v_old text := 'if v_desil !~ ''^[1-4]$'' then raise exception ''Konfirmasikan Desil 1 sampai 4 berdasarkan berkas''; end if;';
begin
 v_sql:=pg_get_functiondef('public.koreksi_pembiayaan_kip_pmb(uuid,uuid,uuid,jsonb,text)'::regprocedure);
 if position(v_old in v_sql)=0 then
  raise exception 'Pola validasi Desil berubah; tinjau fungsi koreksi KIP sebelum migrasi';
 end if;
 v_sql:=replace(v_sql,v_old,
  'if v_desil !~ ''^[1-6]$'' then raise exception ''Konfirmasikan Desil 1 sampai 6 berdasarkan berkas''; end if;');
 v_sql:=replace(v_sql,'Unggah bukti Desil 1 sampai 4','Unggah bukti Desil');
 execute v_sql;
end $$;

-- Persyaratan wajib tidak dibatasi oleh judul yang menyebut rentang 1–4.
update public.persyaratan_pmb set nama='Bukti Desil DTSEN'
where jenis='bukti_desil' and nama ~* 'desil 1[–-]4';
