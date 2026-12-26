-- NIM aktif unik; nomor yang dilepas tetap tercatat pada pendaftar lama.
alter table public.program_studi
 add column if not exists kode_jenjang_nim text,
 add column if not exists kode_prodi_nim text,
 add column if not exists kode_fakultas_nim text,
 add column if not exists nama_fakultas text;
update public.program_studi set
 kode_jenjang_nim=case when kode='MTI' then '7' else '5' end,
 kode_prodi_nim=case kode when 'MTI' then '1' when 'IF' then '4' when 'TK' then '5' when 'SI' then '6' when 'BD' then '7' when 'MR' then '8' end,
 kode_fakultas_nim=case when kode in ('BD','MR') then '2' else '1' end,
 nama_fakultas=case when kode in ('BD','MR') then 'Fakultas Manajemen dan Bisnis' else 'Fakultas Teknologi Informasi' end
where kode in ('MTI','IF','TK','SI','BD','MR');
alter table public.program_studi add constraint program_studi_kode_nim_check check (
 kode_jenjang_nim ~ '^[0-9]$' and kode_prodi_nim ~ '^[0-9]$'
 and kode_fakultas_nim ~ '^[0-9]$' and length(trim(nama_fakultas))>0
);

alter table public.pendaftaran
 add column if not exists mundur_pada timestamptz,
 add column if not exists alasan_mundur text,
 add column if not exists mundur_oleh uuid references public.pengguna(id);
alter table public.penerbitan_nim_pmb
 add column if not exists status_nim text not null default 'berlaku' check (status_nim in ('berlaku','dilepas')),
 add column if not exists verifikasi_token uuid not null default gen_random_uuid() unique,
 add column if not exists dilepas_pada timestamptz,
 add column if not exists alasan_pelepasan text,
 add column if not exists petugas_pelepasan_id uuid references public.pengguna(id);
alter table public.penerbitan_nim_pmb drop constraint penerbitan_nim_pmb_nim_key;
create unique index penerbitan_nim_pmb_nim_berlaku_key on public.penerbitan_nim_pmb(nim)
 where status_nim='berlaku';
create index penerbitan_nim_pmb_prefix_aktif_idx on public.penerbitan_nim_pmb((left(nim,5)))
 where status_nim='berlaku';

-- Hanya service_role dapat meminta saran. Saran dapat berubah; penerbitan mengunci seri.
create function public.saran_nim_pmb(p_pendaftaran uuid)
returns text language plpgsql security invoker set search_path='' as $$
declare v_prefix text;v_kelas text;v_urut integer;
begin
 select right(k.tahun_akademik_mulai::text,2)||s.kode_jenjang_nim||s.kode_prodi_nim||s.kode_fakultas_nim,
  case when b.kelas='karyawan' then '1' else '0' end
 into v_prefix,v_kelas
 from public.pendaftaran p join public.konfigurasi_pmb k on k.id=p.konfigurasi_id
 join public.program_studi s on s.kode=p.kode_prodi
 left join public.paket_biaya_pmb b on b.id=p.paket_biaya_id
 where p.id=p_pendaftaran and p.status='diterima' and p.mundur_pada is null;
 if v_prefix is null or length(v_prefix)<>5 then raise exception 'Kode NIM program studi atau tahun akademik belum lengkap'; end if;
 if exists(select 1 from public.penerbitan_nim_pmb where pendaftaran_id=p_pendaftaran) then
  raise exception 'Pendaftaran ini sudah memiliki riwayat NIM'; end if;
 if exists(select 1 from public.tagihan where pendaftaran_id=p_pendaftaran and jenis='kuliah_pertama'
  and pembayar='calon' and nominal>0 and status<>'lunas') then
  raise exception 'Pembayaran kuliah pertama belum sah'; end if;
 select g into v_urut from generate_series(1,999) g where not exists (
  select 1 from public.penerbitan_nim_pmb n where n.status_nim='berlaku'
   and left(n.nim,5)=v_prefix and right(n.nim,3)=lpad(g::text,3,'0')
 ) order by g limit 1;
 if v_urut is null then raise exception 'Nomor urut NIM untuk prodi ini sudah penuh'; end if;
 return v_prefix||v_kelas||lpad(v_urut::text,3,'0');
end $$;
revoke all on function public.saran_nim_pmb(uuid) from public,anon,authenticated;
grant execute on function public.saran_nim_pmb(uuid) to service_role;

create function public.terbitkan_nim_otomatis_pmb(p_pendaftaran uuid,p_petugas uuid,p_catatan text)
returns table(nim text,verifikasi_token uuid,diterbitkan_pada timestamptz)
language plpgsql security invoker set search_path='' as $$
declare v_prefix text;v_nim text;
begin
 if length(trim(p_catatan))<10 then raise exception 'Catatan pemeriksaan minimal 10 karakter'; end if;
 if not exists(select 1 from public.pengguna where id=p_petugas and aktif and peran in ('admin','operator')) then
  raise exception 'Petugas tidak berwenang'; end if;
 perform 1 from public.pendaftaran where id=p_pendaftaran for update;
 select right(k.tahun_akademik_mulai::text,2)||s.kode_jenjang_nim||s.kode_prodi_nim||s.kode_fakultas_nim
 into v_prefix from public.pendaftaran p
 join public.konfigurasi_pmb k on k.id=p.konfigurasi_id
 join public.program_studi s on s.kode=p.kode_prodi where p.id=p_pendaftaran;
 if v_prefix is null then raise exception 'Pendaftaran atau kode NIM tidak ditemukan'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('pmb-nim-'||v_prefix));
 v_nim:=public.saran_nim_pmb(p_pendaftaran);
 return query insert into public.penerbitan_nim_pmb(pendaftaran_id,nim,petugas_id,catatan_pemeriksaan)
 values(p_pendaftaran,v_nim,p_petugas,trim(p_catatan))
 returning penerbitan_nim_pmb.nim,penerbitan_nim_pmb.verifikasi_token,penerbitan_nim_pmb.diterbitkan_pada;
end $$;
revoke all on function public.terbitkan_nim_otomatis_pmb(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.terbitkan_nim_otomatis_pmb(uuid,uuid,text) to service_role;

create function public.lepas_nim_pmb(p_pendaftaran uuid,p_petugas uuid,p_alasan text)
returns text language plpgsql security invoker set search_path='' as $$
declare v_nim text;
begin
 if length(trim(p_alasan))<10 then raise exception 'Alasan pelepasan minimal 10 karakter'; end if;
 if not exists(select 1 from public.pengguna where id=p_petugas and aktif and peran='admin') then
  raise exception 'Hanya admin yang dapat melepas NIM'; end if;
 perform 1 from public.pendaftaran where id=p_pendaftaran for update;
 update public.penerbitan_nim_pmb set status_nim='dilepas',dilepas_pada=now(),
  alasan_pelepasan=trim(p_alasan),petugas_pelepasan_id=p_petugas
 where pendaftaran_id=p_pendaftaran and status_nim='berlaku' returning nim into v_nim;
 if v_nim is null then raise exception 'NIM aktif tidak ditemukan'; end if;
 update public.pendaftaran set mundur_pada=now(),alasan_mundur=trim(p_alasan),mundur_oleh=p_petugas
 where id=p_pendaftaran;
 return v_nim;
end $$;
revoke all on function public.lepas_nim_pmb(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.lepas_nim_pmb(uuid,uuid,text) to service_role;

drop policy if exists baca_penerbitan_nim_pmb on public.penerbitan_nim_pmb;
create policy baca_penerbitan_nim_pmb on public.penerbitan_nim_pmb for select to authenticated using (
 public.petugas_pmb() or (status_nim='berlaku' and diaktivasi_pada is not null and exists (
  select 1 from public.pendaftaran p where p.id=pendaftaran_id and p.mundur_pada is null
  and p.pengguna_id=(select auth.uid()) and public.calon_pmb_aktif()))
);
create or replace function public.status_nim_pmb(p_pendaftaran uuid)
returns table(terbit boolean,aktif boolean,ada_pdf boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.petugas_pmb() and not exists (
  select 1 from public.pendaftaran p where p.id=p_pendaftaran
   and p.pengguna_id=auth.uid() and public.calon_pmb_aktif()
 ) then raise exception 'Pendaftaran tidak tersedia'; end if;
 return query select n.pendaftaran_id is not null,n.diaktivasi_pada is not null,n.id_drive is not null
 from (select 1) x left join public.penerbitan_nim_pmb n
 on n.pendaftaran_id=p_pendaftaran and n.status_nim='berlaku';
end $$;

create or replace function public.aktivasi_nim_pmb(p_pendaftaran uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v_nim public.penerbitan_nim_pmb%rowtype;v_data public.registrasi_lanjutan%rowtype;
begin
 if not public.calon_pmb_aktif() or not exists (
  select 1 from public.pendaftaran where id=p_pendaftaran and pengguna_id=auth.uid()
   and status='diterima' and mundur_pada is null
 ) then raise exception 'Pendaftaran belum dapat diaktivasi'; end if;
 select * into v_nim from public.penerbitan_nim_pmb
 where pendaftaran_id=p_pendaftaran and status_nim='berlaku' for update;
 if not found or v_nim.id_drive is null then raise exception 'Bukti NIM belum diterbitkan petugas'; end if;
 if exists(select 1 from public.tagihan where pendaftaran_id=p_pendaftaran and jenis='kuliah_pertama'
  and pembayar='calon' and nominal>0 and status<>'lunas') then
  raise exception 'Pembayaran awal belum dikonfirmasi Keuangan'; end if;
 select * into v_data from public.registrasi_lanjutan where pendaftaran_id=p_pendaftaran;
 if not found or length(trim(v_data.nama_ayah))<2 or length(trim(v_data.nama_ibu))<2
  or length(trim(v_data.jenis_pendidikan))<2 or length(trim(v_data.nama_institusi))<2
  or length(trim(v_data.jurusan_atau_prodi))<2 then
  raise exception 'Lengkapi data orang tua dan riwayat pendidikan dahulu'; end if;
 update public.penerbitan_nim_pmb set diaktivasi_pada=coalesce(diaktivasi_pada,now())
 where pendaftaran_id=p_pendaftaran and status_nim='berlaku';
end $$;

create or replace function public.simpan_registrasi_lanjutan(p_pendaftaran uuid,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists (select 1 from public.penerbitan_nim_pmb where pendaftaran_id=p_pendaftaran
  and status_nim='berlaku' and id_drive is not null) then
  raise exception 'Data registrasi dibuka setelah petugas menerbitkan NIM'; end if;
 perform public.simpan_registrasi_lanjutan_sebelum_penerbitan_nim(p_pendaftaran,p_data);
end $$;
