-- Sebelum cocok, riwayat wawancara memakai identitas impor. Setelah cocok
-- baris yang sama dipindahkan ke riwayat penjadwalan PMB dalam satu transaksi.
alter table pmb_private.kip_riwayat_jadwal
 alter column pendaftaran_id drop not null,
 add column tahun_portal integer,
 add column nik_portal text,
 add constraint kip_riwayat_portal_fk foreign key(tahun_portal,nik_portal)
  references pmb_private.kip_portal_pmb(tahun,nik) on delete cascade,
 add constraint kip_riwayat_satu_peserta check(
  (pendaftaran_id is not null and tahun_portal is null and nik_portal is null)
  or (pendaftaran_id is null and tahun_portal is not null and nik_portal is not null and kegiatan='wawancara')
 );
create index kip_riwayat_per_portal on pmb_private.kip_riwayat_jadwal(tahun_portal,nik_portal,id desc)
 where tahun_portal is not null;

create function pmb_private.riwayat_wawancara_portal(p_tahun integer,p_nik text)
returns jsonb language sql stable strict security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object(
   'jadwal_baru',jadwal_baru,'jadwal_lama',jadwal_lama,'hasil_lama',hasil_lama,
   'catatan_lama',catatan_lama,'dicatat_pada',dicatat_pada
 ) order by id desc),'[]'::jsonb)
 from pmb_private.kip_riwayat_jadwal where (tahun_portal,nik_portal)=(p_tahun,p_nik)
$$;
revoke all on function pmb_private.riwayat_wawancara_portal(integer,text) from public,anon,authenticated;

-- Tetap boleh mencatat hasil beserta tanggal pada wawancara pertama.
-- Saat penjadwalan ulang, abaikan hasil dan catatan yang dibawa formulir lama.
create function pmb_private.jadwal_ulang_wawancara_portal() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if new.jadwal_wawancara is null or not isfinite(new.jadwal_wawancara) then
  raise exception 'Pilih tanggal dan jam wawancara pengganti.';
 end if;
 if old.jadwal_wawancara is null and old.hasil_wawancara='belum' and btrim(old.catatan)='' then
  return new;
 end if;
 insert into pmb_private.kip_riwayat_jadwal(tahun_portal,nik_portal,kegiatan,jadwal_baru,jadwal_lama,
   hasil_lama,catatan_lama,petugas_id,revisi_baru)
  values(old.tahun,old.nik,'wawancara',new.jadwal_wawancara,old.jadwal_wawancara,
   old.hasil_wawancara,old.catatan,new.petugas_id,new.revisi);
 new.hasil_wawancara:='belum';
 new.catatan:='';
 return new;
end $$;
revoke all on function pmb_private.jadwal_ulang_wawancara_portal() from public,anon,authenticated;
create trigger jadwal_ulang_wawancara_portal before update of jadwal_wawancara
 on pmb_private.kip_penilaian_portal for each row
 when (new.jadwal_wawancara is distinct from old.jadwal_wawancara)
 execute function pmb_private.jadwal_ulang_wawancara_portal();

create or replace function pmb_private.sambung_penilaian_portal() returns trigger
language plpgsql security definer set search_path='' as $$
declare calon record; awal pmb_private.kip_penilaian_portal%rowtype;
begin
 select * into calon from pmb_private.kip_calon_terdaftar where id=new.pendaftaran_id;
 if not found or calon.nik is null or calon.mundur_pada is not null then return new; end if;
 perform pg_advisory_xact_lock(183405,calon.tahun);
 if (select count(*) from pmb_private.kip_calon_terdaftar c
     where (c.tahun,c.nik)=(calon.tahun,calon.nik) and c.mundur_pada is null)<>1 then return new; end if;
 select * into awal from pmb_private.kip_penilaian_portal where (tahun,nik)=(calon.tahun,calon.nik) for update;
 if found then
  insert into pmb_private.kip_seleksi_pmb(pendaftaran_id,jenis_kip,nilai_tpa,jadwal_wawancara,hasil_wawancara,catatan,petugas_id)
   values(calon.id,awal.jenis_kip,awal.nilai_tpa,awal.jadwal_wawancara,awal.hasil_wawancara,awal.catatan,awal.petugas_id)
  on conflict(pendaftaran_id) do nothing;
  if found then
   update pmb_private.kip_riwayat_jadwal set pendaftaran_id=calon.id,tahun_portal=null,nik_portal=null
    where (tahun_portal,nik_portal)=(awal.tahun,awal.nik);
   delete from pmb_private.kip_penilaian_portal where (tahun,nik)=(awal.tahun,awal.nik);
  end if;
 end if;
 return new;
end $$;

alter table pmb_private.kip_seleksi_pmb add column alasan_mundur text
 check (length(btrim(alasan_mundur)) between 3 and 1000);
-- Pada pengunduran lama, hanya alasan yang tersisa dalam kolom catatan.
update pmb_private.kip_seleksi_pmb set alasan_mundur=btrim(catatan),catatan=''
 where mundur_pada is not null and length(btrim(catatan)) between 3 and 1000;
-- Biarkan Admin melengkapi pencalonan lama yang belum memiliki jenis, tanpa menebak nilainya.
alter table pmb_private.kip_seleksi_pmb add constraint kip_jenis_saat_pencalonan
 check (dicalonkan_pada is null or mundur_pada is not null or jenis_kip is not null) not valid;

-- Simpan jenis dan penilaian atomik, termasuk bila Admin melakukan pencalonan pada penyimpanan pertama.
create or replace function public.simpan_penilaian_kip_pmb(p_id uuid,p_revisi uuid,p_nilai numeric,p_jadwal timestamptz,
 p_hasil text,p_catatan text,p_jenis text,p_prodi text default null,p_mundur boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare c record; s pmb_private.kip_seleksi_pmb%rowtype; versi uuid; revisi_baru uuid;
begin
 if auth.uid() is null or public.admin_pmb() is not true then raise exception 'Pemeriksaan KIP hanya untuk Admin aktif'; end if;
 if p_jenis is not null and p_jenis not in ('reguler','aspirasi') then raise exception 'Jenis KIP tidak valid'; end if;
 perform 1 from public.pendaftaran where id=p_id and not (rincian_biaya ? 'verifikasi_tarif_kip') for update;
 if not found then raise exception 'Pendaftaran ini sudah keluar dari seleksi KIP'; end if;
 select * into c from pmb_private.kip_calon_terdaftar where id=p_id;
 if not found or c.mundur_pada is not null or c.status not in ('dikirim','diperiksa') or c.hasil_pembiayaan<>'menunggu' then
  raise exception 'Pendaftaran ini sudah keluar dari seleksi KIP';
 end if;
 select * into s from pmb_private.kip_seleksi_pmb where pendaftaran_id=p_id;
 if s.revisi is distinct from p_revisi then raise exception 'Data seleksi berubah. Muat ulang sebelum menyimpan'; end if;
 if s.mundur_pada is not null or s.ditetapkan_pada is not null then raise exception 'Pencalonan telah ditutup'; end if;
 if p_hasil not in ('belum','pending','lulus','tidak_lulus') or p_hasil is null or
  (p_nilai is not null and (p_nilai<0 or p_nilai>999999.99)) or length(coalesce(p_catatan,''))>1000 then
  raise exception 'Periksa nilai TPA, hasil wawancara, dan catatan';
 end if;
 if p_mundur then
  if s.dicalonkan_pada is null or length(trim(coalesce(p_catatan,'')))<3 then
   raise exception 'Pengunduran diri memerlukan pencalonan dan alasan';
  end if;
  update pmb_private.kip_seleksi_pmb set mundur_pada=now(),alasan_mundur=trim(p_catatan),
   petugas_id=auth.uid(),revisi=gen_random_uuid() where pendaftaran_id=p_id returning revisi into revisi_baru;
  return revisi_baru;
 end if;
 if s.dicalonkan_pada is not null and (p_prodi is not null or p_hasil<>'lulus' or p_nilai is null) then
  raise exception 'Calon sudah dicalonkan. Hasil lulus dan prodi pencalonan dikunci';
 end if;
 if (p_prodi is not null or s.dicalonkan_pada is not null) and p_jenis is null then
  raise exception 'Pilih jenis KIP Reguler atau Aspirasi sebelum pencalonan.';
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
 insert into pmb_private.kip_seleksi_pmb as lama(pendaftaran_id,jenis_kip,nilai_tpa,jadwal_wawancara,hasil_wawancara,
  catatan,prodi_dicalonkan,dicalonkan_pada,versi_berkas,petugas_id)
 values(p_id,p_jenis,p_nilai,p_jadwal,p_hasil,trim(coalesce(p_catatan,'')),p_prodi,case when p_prodi is not null then now() end,versi,auth.uid())
 on conflict(pendaftaran_id) do update set jenis_kip=excluded.jenis_kip,
  nilai_tpa=excluded.nilai_tpa,jadwal_wawancara=excluded.jadwal_wawancara,
  hasil_wawancara=excluded.hasil_wawancara,catatan=excluded.catatan,
  prodi_dicalonkan=coalesce(excluded.prodi_dicalonkan,lama.prodi_dicalonkan),
  dicalonkan_pada=coalesce(excluded.dicalonkan_pada,lama.dicalonkan_pada),
  versi_berkas=coalesce(excluded.versi_berkas,lama.versi_berkas),petugas_id=auth.uid(),revisi=gen_random_uuid()
 returning revisi into revisi_baru;
 return revisi_baru;
end $$;

-- Pertahankan RPC lama. Ambil jenis yang sudah tersimpan agar jalur lama
-- tidak dapat mengosongkan jenis atau mencalonkan tanpa jenis.
create or replace function public.simpan_seleksi_kip_pmb(p_id uuid,p_revisi uuid,p_nilai numeric,p_jadwal timestamptz,
 p_hasil text,p_catatan text,p_prodi text default null,p_mundur boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare jenis text;
begin
 if auth.uid() is null or public.admin_pmb() is not true then raise exception 'Pemeriksaan KIP hanya untuk Admin aktif'; end if;
 select jenis_kip into jenis from pmb_private.kip_seleksi_pmb where pendaftaran_id=p_id;
 return public.simpan_penilaian_kip_pmb(p_id,p_revisi,p_nilai,p_jadwal,p_hasil,p_catatan,jenis,p_prodi,p_mundur);
end $$;

notify pgrst,'reload schema';
