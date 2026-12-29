alter table public.persyaratan_pmb add column tahap integer not null default 2 check(tahap in (2,3));

insert into public.persyaratan_pmb
 (konfigurasi_id,tahap,jenis,nama,keterangan,jenjang,jalur,format_berkas,urutan)
select k.id,3,r.jenis,r.nama,r.keterangan,'S1','non_rpl',r.format,r.urutan
from public.konfigurasi_pmb k
cross join (values
 ('pas_foto','Pas foto','Foto wajah terbaru dengan latar polos.',array['image/jpeg','image/png'],10),
 ('kartu_keluarga','Kartu Keluarga','Pastikan seluruh data terbaca.',array['application/pdf','image/jpeg','image/png'],20),
 ('surat_bebas_narkoba','Surat Keterangan Bebas Narkoba','Pastikan surat terbaca dengan jelas.',array['application/pdf','image/jpeg','image/png'],30)
) r(jenis,nama,keterangan,format,urutan);

create or replace function public.persyaratan_untuk_pilihan(p_konfigurasi uuid,p_prodi text,p_paket uuid,p_seleksi text)
returns setof public.persyaratan_pmb language sql stable set search_path='' as $$
select r.* from public.persyaratan_pmb r
join public.program_studi ps on ps.kode=p_prodi
left join public.paket_biaya_pmb p on p.id=p_paket and p.konfigurasi_id=p_konfigurasi and p.kode_prodi=p_prodi and p.aktif
where r.konfigurasi_id=p_konfigurasi and r.aktif and r.tahap=2
 and (r.jenjang is null or r.jenjang=ps.jenjang)
 and (r.jalur is null or r.jalur=coalesce(p.jalur,'non_rpl'))
 and (r.kelompok is null or r.kelompok=coalesce(p.kelompok,'reguler'))
 and (r.kelas is null or (ps.jenjang='S1' and r.kelas=coalesce(p.kelas,'reguler')))
 and (r.dasar_seleksi is null or r.dasar_seleksi=p_seleksi)
 and (r.kode_prodi is null or r.kode_prodi=p_prodi)
 and (r.paket_id is null or r.paket_id=p_paket)
order by r.urutan,r.nama;
$$;

create or replace function public.persyaratan_untuk_pilihan_klaim(p_konfigurasi uuid,p_prodi text,p_paket uuid,p_seleksi text,p_klaim_s2 text)
returns setof public.persyaratan_pmb language sql stable set search_path='' as $$
select r.* from public.persyaratan_pmb r
join public.program_studi ps on ps.kode=p_prodi
left join public.paket_biaya_pmb p on p.id=p_paket and p.konfigurasi_id=p_konfigurasi and p.kode_prodi=p_prodi and p.aktif
where r.konfigurasi_id=p_konfigurasi and r.aktif and r.tahap=2
 and (r.jenjang is null or r.jenjang=ps.jenjang)
 and (r.jalur is null or r.jalur=coalesce(p.jalur,'non_rpl'))
 and (r.kelompok is null or r.kelompok=coalesce(p.kelompok,'reguler'))
 and (r.kelas is null or (ps.jenjang='S1' and r.kelas=coalesce(p.kelas,'reguler')))
 and (r.dasar_seleksi is null or r.dasar_seleksi=p_seleksi)
 and (r.kode_prodi is null or r.kode_prodi=p_prodi)
 and (r.paket_id is null or r.paket_id=p_paket)
 and (r.klaim_s2 is null or (ps.jenjang='S2' and r.klaim_s2=p_klaim_s2))
order by r.urutan,r.nama;
$$;

create or replace function public.salin_persyaratan_pmb() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_sumber uuid;
begin
 if new.status<>'rancangan' then return new; end if;
 select id into v_sumber from public.konfigurasi_pmb
 where id<>new.id and status='terbit' order by terbit_pada desc nulls last limit 1;
 if v_sumber is null then return new; end if;
 insert into public.persyaratan_pmb
  (konfigurasi_id,jenis,nama,keterangan,jenjang,jalur,kelompok,dasar_seleksi,
   kode_prodi,paket_id,klaim_s2,format_berkas,wajib,aktif,urutan,kelas,tahap)
 select new.id,r.jenis,r.nama,r.keterangan,r.jenjang,r.jalur,r.kelompok,r.dasar_seleksi,
   r.kode_prodi,pbaru.id,r.klaim_s2,r.format_berkas,r.wajib,r.aktif,r.urutan,r.kelas,r.tahap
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

create table pmb_private.pemeriksaan_tahap3 (
 berkas_id uuid primary key references public.berkas_pendaftaran(id) on delete cascade,
 revisi uuid not null default gen_random_uuid(),
 status text not null check(status in ('menunggu','sesuai','perbaiki')),
 catatan text not null default '',
 diperiksa_pada timestamptz,
 pemeriksa_id uuid references public.pengguna(id) on delete set null
);
alter table pmb_private.pemeriksaan_tahap3 enable row level security;
revoke all on pmb_private.pemeriksaan_tahap3 from public,anon,authenticated;

-- Aturan mengikuti versi pendaftaran, termasuk jika versi itu sudah menjadi arsip.
create function pmb_private.aturan_berkas_tahap3(p_id uuid)
returns setof public.persyaratan_pmb language sql stable set search_path='' as $$
 select distinct on(r.jenis) r.*
 from public.pendaftaran p
 join public.program_studi ps on ps.kode=p.kode_prodi
 join public.persyaratan_pmb r on r.konfigurasi_id=p.konfigurasi_id and r.tahap=3 and r.aktif
 left join public.data_awal_pendaftaran a on a.pendaftaran_id=p.id
 left join public.paket_biaya_pmb paket on paket.id=p.paket_biaya_id
 where p.id=p_id
  and (r.jenjang is null or r.jenjang=ps.jenjang)
  and (r.jalur is null or r.jalur=coalesce(a.jalur_masuk,paket.jalur,'non_rpl'))
  and (r.kelompok is null or r.kelompok=coalesce(paket.kelompok,'reguler'))
  and (r.kelas is null or r.kelas=coalesce(paket.kelas,'reguler'))
  and (r.dasar_seleksi is null or r.dasar_seleksi=p.dasar_seleksi)
  and (r.kode_prodi is null or r.kode_prodi=p.kode_prodi)
  and (r.paket_id is null or r.paket_id=p.paket_biaya_id)
  and (r.klaim_s2 is null or r.klaim_s2=p.klaim_biaya_s2)
 order by r.jenis,
  num_nonnulls(r.paket_id,r.kode_prodi,r.jenjang,r.jalur,r.kelompok,r.kelas,r.dasar_seleksi,r.klaim_s2) desc,
  r.urutan,r.id
$$;
revoke all on function pmb_private.aturan_berkas_tahap3(uuid) from public,anon,authenticated;

create function public.aturan_unggah_tahap3_pmb(p_id uuid,p_pemilik uuid,p_jenis text)
returns table(nama text,format_berkas text[]) language sql stable security definer set search_path='' as $$
 select a.nama,a.format_berkas
 from public.pendaftaran p cross join lateral pmb_private.aturan_berkas_tahap3(p.id) a
 where p.id=p_id and p.pengguna_id=p_pemilik and p.status='diterima'
  and p.mundur_pada is null and a.jenis=p_jenis
  and exists(select 1 from public.penerbitan_nim_pmb n where n.pendaftaran_id=p.id and n.status_nim='berlaku')
$$;
revoke all on function public.aturan_unggah_tahap3_pmb(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.aturan_unggah_tahap3_pmb(uuid,uuid,text) to service_role;

create function public.berkas_tahap3_pmb(p_id uuid)
returns table(jenis text,nama text,keterangan text,format_berkas text[],wajib boolean,
 berkas_id uuid,nama_asli text,lokasi_berkas text,status text,catatan text,revisi uuid)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.admin_pmb() and not (
  public.calon_pmb_aktif() and exists(select 1 from public.pendaftaran p where p.id=p_id and p.pengguna_id=auth.uid())
 ) then raise exception 'Pendaftaran tidak tersedia'; end if;

 return query select a.jenis,a.nama,a.keterangan,a.format_berkas,a.wajib,
  b.id,b.nama_asli,b.lokasi_berkas,
  case when b.id is null then 'belum_unggah' else coalesce(v.status,'menunggu') end,
  coalesce(v.catatan,''),coalesce(v.revisi,b.id)
 from pmb_private.aturan_berkas_tahap3(p_id) a
 left join public.berkas_pendaftaran b on b.pendaftaran_id=p_id and b.jenis=a.jenis
 left join pmb_private.pemeriksaan_tahap3 v on v.berkas_id=b.id
 order by a.urutan,a.nama;
end $$;
revoke all on function public.berkas_tahap3_pmb(uuid) from public,anon;
grant execute on function public.berkas_tahap3_pmb(uuid) to authenticated;

create function public.periksa_berkas_tahap3_pmb(p_id uuid,p_berkas uuid,p_revisi uuid,p_status text,p_catatan text)
returns void language plpgsql security definer set search_path='' as $$
declare catatan_baru text:=trim(coalesce(p_catatan,''));
begin
 if not public.admin_pmb() then raise exception 'Pemeriksaan hanya untuk Admin aktif'; end if;
 if p_status is null or p_status not in ('sesuai','perbaiki') or length(catatan_baru)>1000
    or (p_status='perbaiki' and length(catatan_baru)<3) then
  raise exception 'Isi catatan perbaikan antara 3 dan 1.000 karakter';
 end if;
 perform 1 from public.pendaftaran p where p.id=p_id and p.status='diterima' and p.mundur_pada is null for update;
 if not found or not exists(select 1 from public.registrasi_lanjutan r where r.pendaftaran_id=p_id) then
  raise exception 'Data Tahap 3 belum dikirim atau pendaftaran telah ditutup';
 end if;
 if not exists(
  select 1 from public.berkas_pendaftaran b
  join pmb_private.aturan_berkas_tahap3(p_id) a on a.jenis=b.jenis
  left join pmb_private.pemeriksaan_tahap3 v on v.berkas_id=b.id
  where b.id=p_berkas and b.pendaftaran_id=p_id and coalesce(v.revisi,b.id)=p_revisi
 ) then raise exception 'Berkas sudah berubah. Muat ulang sebelum memeriksa'; end if;
 insert into pmb_private.pemeriksaan_tahap3(berkas_id,status,catatan,diperiksa_pada,pemeriksa_id)
 values(p_berkas,p_status,catatan_baru,now(),auth.uid())
 on conflict(berkas_id) do update set status=excluded.status,catatan=excluded.catatan,
  revisi=gen_random_uuid(),diperiksa_pada=excluded.diperiksa_pada,pemeriksa_id=excluded.pemeriksa_id;
end $$;
revoke all on function public.periksa_berkas_tahap3_pmb(uuid,uuid,uuid,text,text) from public,anon;
grant execute on function public.periksa_berkas_tahap3_pmb(uuid,uuid,uuid,text,text) to authenticated;

create function public.antrean_berkas_tahap3_pmb(p_cari text default '',p_offset integer default 0,p_semua boolean default false)
returns table(id uuid,nomor text,nama text,prodi text,menunggu bigint,perbaiki bigint,sesuai bigint)
language plpgsql stable security definer set search_path='' as $$
begin
 if not public.admin_pmb() then raise exception 'Antrean hanya untuk Admin aktif'; end if;
 return query
 with calon as (
  select p.id,p.nomor,p.nama,p.kode_prodi,r.diperbarui_pada
  from public.pendaftaran p join public.registrasi_lanjutan r on r.pendaftaran_id=p.id
  where p.status='diterima' and p.mundur_pada is null
   and strpos(lower(p.nomor||' '||p.nama||' '||p.kode_prodi),lower(left(trim(coalesce(p_cari,'')),100)))>0
 ), ringkas as (
  select c.id,c.nomor,c.nama,c.kode_prodi,c.diperbarui_pada,
   count(*) filter(where coalesce(v.status,'menunggu')='menunggu') as menunggu,
   count(*) filter(where v.status='perbaiki') as perbaiki,
   count(*) filter(where v.status='sesuai') as sesuai
  from calon c
  join lateral pmb_private.aturan_berkas_tahap3(c.id) a on true
  join public.berkas_pendaftaran b on b.pendaftaran_id=c.id and b.jenis=a.jenis
  left join pmb_private.pemeriksaan_tahap3 v on v.berkas_id=b.id
  group by c.id,c.nomor,c.nama,c.kode_prodi,c.diperbarui_pada
 )
 select r.id,r.nomor,r.nama,coalesce(ps.nama,r.kode_prodi),r.menunggu,r.perbaiki,r.sesuai
 from ringkas r left join public.program_studi ps on ps.kode=r.kode_prodi
 where p_semua or r.menunggu>0
 order by r.diperbarui_pada desc,r.id
 limit 21 offset greatest(coalesce(p_offset,0),0);
end $$;
revoke all on function public.antrean_berkas_tahap3_pmb(text,integer,boolean) from public,anon;
grant execute on function public.antrean_berkas_tahap3_pmb(text,integer,boolean) to authenticated;

create function pmb_private.simpan_berkas_tahap3(p_id uuid,p_dokumen jsonb)
returns void language plpgsql set search_path='' as $$
declare
 pemilik uuid:=auth.uid();
 dok jsonb;
 aturan public.persyaratan_pmb%rowtype;
 berkas public.berkas_pendaftaran%rowtype;
 lokasi text;
 nama_unggahan text;
begin
 perform 1 from public.pendaftaran p where p.id=p_id and p.pengguna_id=pemilik
  and p.status='diterima' and p.mundur_pada is null for update;
 if not found or not public.calon_pmb_aktif() then raise exception 'Pendaftaran tidak tersedia'; end if;
 if not exists(select 1 from public.penerbitan_nim_pmb n where n.pendaftaran_id=p_id and n.status_nim='berlaku') then
  raise exception 'NIM belum diterbitkan';
 end if;
 if jsonb_typeof(p_dokumen) is distinct from 'array' or jsonb_array_length(p_dokumen)>50 then
  raise exception 'Daftar berkas registrasi tidak valid';
 end if;
 for dok in select value from jsonb_array_elements(p_dokumen) loop
  select * into aturan from pmb_private.aturan_berkas_tahap3(p_id) a where a.jenis=dok->>'jenis';
  lokasi:=dok->>'lokasi';
  nama_unggahan:=left(trim(coalesce(dok->>'nama','')),180);
  if aturan.id is null or lokasi is null or nama_unggahan='' then raise exception 'Berkas registrasi tidak valid'; end if;
  select * into berkas from public.berkas_pendaftaran b where b.pendaftaran_id=p_id and b.jenis=aturan.jenis for update;
  if berkas.lokasi_berkas=lokasi then continue; end if;
  if berkas.id is not null and not exists(
   select 1 from pmb_private.pemeriksaan_tahap3 v where v.berkas_id=berkas.id and v.status='perbaiki'
  ) then raise exception 'Muat ulang. Penggantian tersedia saat Admin meminta perbaikan'; end if;

  if starts_with(lokasi,pemilik::text||'/drive/') then
   update public.unggahan_drive_pmb u set pendaftaran_id=p_id
   where u.lokasi_berkas=lokasi and u.pengguna_id=pemilik and u.jenis=aturan.jenis
    and u.mime=any(aturan.format_berkas) and u.pendaftaran_id is null and u.pengunggah_admin_id is null
   returning u.nama_asli into nama_unggahan;
   if not found then raise exception 'Berkas belum terunggah atau formatnya tidak sesuai'; end if;
  elsif not starts_with(lokasi,pemilik::text||'/'||aturan.jenis||'/') or not exists (
   select 1 from storage.objects o where o.bucket_id='berkas-pmb' and o.name=lokasi
    and o.metadata->>'mimetype'=any(aturan.format_berkas) and (o.metadata->>'size')::numeric between 1 and 6291456
  ) then raise exception 'Berkas belum terunggah atau formatnya tidak sesuai'; end if;

  if berkas.id is null then
   insert into public.berkas_pendaftaran(pendaftaran_id,jenis,lokasi_berkas,nama_asli)
   values(p_id,aturan.jenis,lokasi,nama_unggahan);
  else
   update public.berkas_pendaftaran b set lokasi_berkas=lokasi,nama_asli=nama_unggahan where b.id=berkas.id;
   update pmb_private.pemeriksaan_tahap3 set status='menunggu',revisi=gen_random_uuid(),
    diperiksa_pada=null,pemeriksa_id=null where berkas_id=berkas.id;
  end if;
 end loop;
end $$;
revoke all on function pmb_private.simpan_berkas_tahap3(uuid,jsonb) from public,anon,authenticated;

create function public.kirim_perbaikan_tahap3_pmb(p_id uuid,p_dokumen jsonb)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.registrasi_lanjutan r where r.pendaftaran_id=p_id) then
  raise exception 'Simpan data Tahap 3 terlebih dahulu';
 end if;
 perform pmb_private.simpan_berkas_tahap3(p_id,p_dokumen);
end $$;
revoke all on function public.kirim_perbaikan_tahap3_pmb(uuid,jsonb) from public,anon;
grant execute on function public.kirim_perbaikan_tahap3_pmb(uuid,jsonb) to authenticated;


create or replace function public.simpan_registrasi_sebelum_nisn_wajib(p_pendaftaran uuid,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
 pemilik uuid:=auth.uid();
 s1_non_rpl boolean;
 ayah_meninggal boolean;
 ibu_meninggal boolean;
 kontak_ayah text;
 kontak_ibu text;
 nama_wali_baru text;
 telepon_wali_baru text;
 sekolah record;

begin
 select coalesce(pr.jenjang='S1' and aw.jalur_masuk='non_rpl',false) as s1_non_rpl,p.asal_sekolah,
  aw.jenis_sekolah,aw.jurusan_sekolah,aw.tahun_lulus,p.mundur_pada
 into sekolah
 from public.pendaftaran p join public.program_studi pr on pr.kode=p.kode_prodi
 left join public.data_awal_pendaftaran aw on aw.pendaftaran_id=p.id
 where p.id=p_pendaftaran and p.pengguna_id=pemilik for update of p;
 if not found or not public.calon_pmb_aktif() then raise exception 'Pendaftaran tidak tersedia untuk akun ini'; end if;
 s1_non_rpl:=sekolah.s1_non_rpl;
 if not s1_non_rpl then
  perform public.simpan_registrasi_sebelum_berkas_s1(p_pendaftaran,p_data);
  return;
 end if;
 if sekolah.mundur_pada is not null or jsonb_typeof(p_data) is distinct from 'object' then
  raise exception 'Data registrasi tidak dapat disimpan';
 end if;

 ayah_meninggal:=coalesce(p_data->>'ayah_meninggal','')='true';
 ibu_meninggal:=coalesce(p_data->>'ibu_meninggal','')='true';
 kontak_ayah:=case when not ayah_meninggal then nullif(trim(p_data->>'telepon_ayah'),'') end;
 kontak_ibu:=case when not ibu_meninggal then nullif(trim(p_data->>'telepon_ibu'),'') end;
 if least(length(trim(coalesce(p_data->>'nama_ayah',''))),length(trim(coalesce(p_data->>'nama_ibu',''))))<2 then
  raise exception 'Isi nama ayah dan ibu';
 end if;
 if coalesce(p_data->>'jumlah_saudara_kandung','') !~ '^([0-9]|[12][0-9]|30)$' then
  raise exception 'Isi jumlah saudara kandung dari 0 sampai 30';
 end if;
 if ayah_meninggal and ibu_meninggal then
  nama_wali_baru:=trim(coalesce(p_data->>'nama_wali',''));
  telepon_wali_baru:=trim(coalesce(p_data->>'telepon_wali',''));
  if length(nama_wali_baru)<2 or telepon_wali_baru !~ '^[+][1-9][0-9]{7,14}$' then
   raise exception 'Isi nama dan nomor telepon/WhatsApp wali dengan format internasional';
  end if;
 elsif kontak_ayah is null and kontak_ibu is null then
  raise exception 'Isi minimal satu nomor telepon/WhatsApp orang tua yang masih hidup';
 end if;

 perform public.simpan_registrasi_sebelum_berkas_s1(p_pendaftaran,(p_data-'berkas_registrasi')||jsonb_build_object(
  'jenis_pendidikan',coalesce(nullif(sekolah.jenis_sekolah,''), (select nullif(r.jenis_pendidikan,'') from public.registrasi_lanjutan r where r.pendaftaran_id=p_pendaftaran), 'Belum tercatat'),
  'nama_institusi',sekolah.asal_sekolah,
  'jurusan_atau_prodi',coalesce(nullif(sekolah.jurusan_sekolah,''), (select nullif(r.jurusan_atau_prodi,'') from public.registrasi_lanjutan r where r.pendaftaran_id=p_pendaftaran), 'Belum tercatat'),
  'nomor_ijazah',(select r.nomor_ijazah from public.registrasi_lanjutan r where r.pendaftaran_id=p_pendaftaran),
  'tahun_lulus',coalesce(sekolah.tahun_lulus,(select r.tahun_lulus from public.registrasi_lanjutan r where r.pendaftaran_id=p_pendaftaran))
 ));
 update public.registrasi_lanjutan set nama_wali=nama_wali_baru,telepon_wali=telepon_wali_baru,
  kelengkapan_s1_pada=now() where pendaftaran_id=p_pendaftaran;
end $$;

create or replace function public.simpan_registrasi_lanjutan(p_pendaftaran uuid,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
 jenjang_calon text;
 nomor text:=trim(coalesce(p_data->>'nisn',''));
 pengganti boolean:=coalesce(p_data->>'nisn_pengganti','false')='true';
 kurang text;
begin
 select s.jenjang into jenjang_calon from public.pendaftaran p
 join public.program_studi s on s.kode=p.kode_prodi
 where p.id=p_pendaftaran and p.pengguna_id=auth.uid() and p.status='diterima' and p.mundur_pada is null for update of p;
 if not found or not public.calon_pmb_aktif() then raise exception 'Pendaftaran tidak tersedia'; end if;
 if jsonb_typeof(p_data) is distinct from 'object' then raise exception 'Data registrasi tidak valid'; end if;
 if jenjang_calon='S1' then
  if nomor !~ '^[0-9]{10}$' then raise exception 'Isi NISN 10 angka atau centang Tidak punya NISN'; end if;
  if pengganti and nomor is distinct from public.alokasikan_nisn_pengganti_pmb(p_pendaftaran) then
   raise exception 'Kode pengganti NISN tidak sesuai. Muat ulang formulir';
  end if;
 end if;

 perform pmb_private.simpan_berkas_tahap3(p_pendaftaran,coalesce(p_data->'berkas_registrasi','[]'::jsonb));
 select a.nama into kurang from pmb_private.aturan_berkas_tahap3(p_pendaftaran) a
 where a.wajib and not exists(
  select 1 from public.berkas_pendaftaran b where b.pendaftaran_id=p_pendaftaran and b.jenis=a.jenis
 )
 order by a.urutan,a.nama limit 1;
 if kurang is not null then raise exception 'Unggah % sebelum menyimpan',kurang; end if;

 perform public.simpan_registrasi_sebelum_nisn_wajib(p_pendaftaran,p_data-array['nisn','nisn_pengganti','berkas_registrasi']);
 if jenjang_calon='S1' then
  update public.data_awal_pendaftaran set nisn=nomor,nisn_pengganti=pengganti where pendaftaran_id=p_pendaftaran;
  if not found then raise exception 'Data Tahap 2 belum tersedia'; end if;
  update public.data_kip_pendaftaran set nisn=nomor where pendaftaran_id=p_pendaftaran;
 end if;
end $$;

create or replace function public.aktivasi_nim_pmb(p_pendaftaran uuid)
returns void language plpgsql security definer set search_path='' as $$
declare jenjang_calon text;
begin
 select s.jenjang into jenjang_calon from public.pendaftaran p
 join public.program_studi s on s.kode=p.kode_prodi
 where p.id=p_pendaftaran and p.pengguna_id=auth.uid() and p.status='diterima' and p.mundur_pada is null for update of p;
 if not found or not public.calon_pmb_aktif() then raise exception 'Pendaftaran tidak tersedia'; end if;
 if not exists(select 1 from public.penerbitan_nim_pmb n where n.pendaftaran_id=p_pendaftaran and n.status_nim='berlaku' and n.diaktivasi_pada is not null) then
  if jenjang_calon='S1' and not exists(select 1 from public.data_awal_pendaftaran a where a.pendaftaran_id=p_pendaftaran and a.nisn ~ '^[0-9]{10}$') then
   raise exception 'Lengkapi NISN dan simpan data Tahap 3 sebelum aktivasi NIM';
  end if;
  if exists(select 1 from pmb_private.aturan_berkas_tahap3(p_pendaftaran) a where a.wajib and not exists(
   select 1 from public.berkas_pendaftaran b where b.pendaftaran_id=p_pendaftaran and b.jenis=a.jenis
  )) then raise exception 'Lengkapi berkas wajib Tahap 3 sebelum aktivasi NIM'; end if;
 end if;
 -- Pemeriksaan Admin dapat berjalan sesudah aktivasi.
 perform public.aktivasi_nim_sebelum_berkas_s1(p_pendaftaran);
end $$;

-- Tagihan rutin setelah registrasi dikelola sistem Keuangan. Riwayat tagihan tetap bisa dibaca.
revoke execute on function public.tagih_periode_individual(uuid,integer),
 public.terbitkan_tagihan_berkala_paket(uuid) from public,anon,authenticated;

