alter table pmb_private.kip_portal_pmb add column kartu_kip text check(length(kartu_kip)<=80);
alter table pmb_private.kip_seleksi_pmb add column ditetapkan_pada timestamptz,
 add column ditetapkan_oleh uuid references public.pengguna(id) on delete set null;

-- Penilaian sebelum pendaftaran PMB tetap terikat pada identitas dan tahun impor.
create table pmb_private.kip_penilaian_portal (
 tahun integer not null, nik text not null, primary key(tahun,nik),
 foreign key(tahun,nik) references pmb_private.kip_portal_pmb(tahun,nik) on delete cascade,
 jenis_kip text check(jenis_kip in ('reguler','aspirasi')),
 nilai_tpa numeric(8,2) check(nilai_tpa>=0), jadwal_wawancara timestamptz,
 hasil_wawancara text not null check(hasil_wawancara in ('belum','pending','lulus','tidak_lulus')),
 catatan text not null check(length(catatan)<=1000), revisi uuid not null default gen_random_uuid(),
 petugas_id uuid references public.pengguna(id) on delete set null
);
alter table pmb_private.kip_penilaian_portal enable row level security;
revoke all on pmb_private.kip_penilaian_portal from public,anon,authenticated;

create or replace function public.impor_portal_kip_pmb(p_tahun integer,p_baris jsonb,p_simpan boolean default false)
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
  select * from jsonb_to_recordset(p_baris) as b(baris integer,nik text,nomor_kip text,nama text,nisn text,kartu_kip text,desil text,prodi_1 text,prodi_2 text)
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
  insert into pmb_private.kip_portal_pmb as lama(tahun,nik,nomor_kip,nama,nisn,kartu_kip,desil,prodi_1,prodi_2,diimpor_oleh)
  select p_tahun,b.nik,b.nomor_kip,nullif(left(btrim(b.nama),150),''),
   case when b.nisn ~ '^[0-9]{8,10}$' then lpad(b.nisn,10,'0') end,
   nullif(left(btrim(b.kartu_kip),80),''),nullif(left(btrim(b.desil),80),''),nullif(left(btrim(b.prodi_1),150),''),
   nullif(left(btrim(b.prodi_2),150),''),auth.uid()
  from klasifikasi b where p_simpan and b.masalah is null
  on conflict(tahun,nik) do update set nomor_kip=excluded.nomor_kip,
   nama=coalesce(excluded.nama,lama.nama),nisn=coalesce(excluded.nisn,lama.nisn),
   kartu_kip=coalesce(excluded.kartu_kip,lama.kartu_kip),desil=coalesce(excluded.desil,lama.desil),prodi_1=coalesce(excluded.prodi_1,lama.prodi_1),
   prodi_2=coalesce(excluded.prodi_2,lama.prodi_2),diimpor_pada=now(),diimpor_oleh=auth.uid()
  where (lama.nomor_kip,lama.nama,lama.nisn,lama.kartu_kip,lama.desil,lama.prodi_1,lama.prodi_2)
   is distinct from (excluded.nomor_kip,coalesce(excluded.nama,lama.nama),coalesce(excluded.nisn,lama.nisn),
    coalesce(excluded.kartu_kip,lama.kartu_kip),coalesce(excluded.desil,lama.desil),coalesce(excluded.prodi_1,lama.prodi_1),coalesce(excluded.prodi_2,lama.prodi_2))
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

create or replace function public.simpan_seleksi_kip_pmb(p_id uuid,p_revisi uuid,p_nilai numeric,p_jadwal timestamptz,p_hasil text,p_catatan text,p_prodi text default null,p_mundur boolean default false)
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
 if s.mundur_pada is not null or s.ditetapkan_pada is not null then raise exception 'Pencalonan telah ditutup'; end if;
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

create or replace function public.status_seleksi_kip_calon_pmb()
returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('id',c.id,'portal_cocok',k.nik is not null and
  (select count(*) from pmb_private.kip_calon_terdaftar d where d.tahun=c.tahun and d.nik=c.nik and d.mundur_pada is null)=1,
  'nilai_tpa',s.nilai_tpa,
  'jadwal_wawancara',s.jadwal_wawancara,'hasil_wawancara',s.hasil_wawancara,
  'prodi_dicalonkan',coalesce(ps.nama,s.prodi_dicalonkan),
  'ditetapkan',s.ditetapkan_pada is not null,
  'dicalonkan',s.dicalonkan_pada is not null,
  'mundur',s.mundur_pada is not null,
  'bisa_unggah',s.ditetapkan_pada is null and s.dicalonkan_pada is not null and s.mundur_pada is null and c.hasil_pembiayaan='menunggu' and c.status in ('dikirim','diperiksa'))
 from pmb_private.kip_calon_terdaftar c
 left join pmb_private.kip_portal_pmb k on (k.nik,k.tahun)=(c.nik,c.tahun)
 left join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=c.id
 left join public.program_studi ps on ps.kode=s.prodi_dicalonkan
 where public.calon_pmb_aktif() and c.pengguna_id=auth.uid() and c.mundur_pada is null
  and ((c.hasil_pembiayaan='menunggu' and c.status<>'ditolak') or s.dicalonkan_pada is not null)
 order by c.nomor desc,c.id limit 1
$$;

create or replace function public.aturan_unggah_kip_pmb(p_id uuid,p_pemilik uuid,p_jenis text)
returns table(nama text,format_berkas text[]) language sql stable security definer set search_path='' as $$
 select a.nama,a.format_berkas from public.pendaftaran p
 join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=p.id
 cross join lateral pmb_private.aturan_berkas_kip(p.id) a
 where p.id=p_id and p.pengguna_id=p_pemilik and a.jenis=p_jenis
   and p.status in ('dikirim','diperiksa') and p.hasil_pembiayaan='menunggu'
   and p.mundur_pada is null and s.ditetapkan_pada is null and s.mundur_pada is null
$$;

create or replace function public.periksa_berkas_pencalonan_kip_pmb(p_id uuid,p_berkas uuid,p_revisi uuid,p_status text,p_catatan text)
returns void language plpgsql security definer set search_path='' as $$
declare catatan_baru text:=trim(coalesce(p_catatan,''));
begin
 if not public.admin_pmb() then raise exception 'Pemeriksaan hanya untuk Admin aktif'; end if;
 if p_status is null or p_status not in ('sesuai','perbaiki') or length(catatan_baru)>1000
    or (p_status='perbaiki' and length(catatan_baru)<3) then raise exception 'Isi catatan perbaikan antara 3 dan 1.000 karakter'; end if;
 perform 1 from public.pendaftaran p join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=p.id
 where p.id=p_id and p.status in ('dikirim','diperiksa') and p.hasil_pembiayaan='menunggu'
  and p.mundur_pada is null and s.dicalonkan_pada is not null and s.ditetapkan_pada is null and s.mundur_pada is null for update of p;
 if not found then raise exception 'Pemeriksaan berkas KIP telah ditutup'; end if;
 if not exists(select 1 from public.berkas_pendaftaran b join pmb_private.aturan_berkas_kip(p_id) a on a.jenis=b.jenis
   left join pmb_private.kip_periksa_berkas_pmb v on v.berkas_id=b.id
   where b.id=p_berkas and b.pendaftaran_id=p_id and coalesce(v.revisi,b.id)=p_revisi
 ) then raise exception 'Berkas sudah berubah. Muat ulang sebelum memeriksa'; end if;
 insert into pmb_private.kip_periksa_berkas_pmb(berkas_id,status,catatan) values(p_berkas,p_status,catatan_baru)
 on conflict(berkas_id) do update set status=excluded.status,catatan=excluded.catatan,revisi=gen_random_uuid();
end $$;


create function pmb_private.sambung_penilaian_portal() returns trigger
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
  if found then delete from pmb_private.kip_penilaian_portal where (tahun,nik)=(awal.tahun,awal.nik); end if;
 end if;
 return new;
end $$;
revoke all on function pmb_private.sambung_penilaian_portal() from public,anon,authenticated;
create trigger sambung_kip_setelah_pilihan after insert or update of pendaftaran_id on public.data_kip_pendaftaran
 for each row execute function pmb_private.sambung_penilaian_portal();
create trigger sambung_kip_setelah_identitas after insert or update of jenis_identitas,nomor_identitas on public.data_awal_pendaftaran
 for each row execute function pmb_private.sambung_penilaian_portal();

create function public.simpan_penilaian_portal_kip(p_tahun integer,p_nik text,p_revisi uuid,p_jenis text,
 p_nilai numeric,p_jadwal timestamptz,p_hasil text,p_catatan text) returns uuid
language plpgsql security definer set search_path='' as $$
declare versi uuid;
begin
 if not public.admin_pmb() then raise exception 'Hanya Admin aktif'; end if;
 perform pg_advisory_xact_lock(183405,p_tahun);
 if not exists(select 1 from pmb_private.kip_portal_pmb where (tahun,nik)=(p_tahun,p_nik))
  or exists(select 1 from pmb_private.kip_calon_terdaftar where (tahun,nik)=(p_tahun,p_nik)) then
  raise exception 'Status pencocokan berubah. Muat ulang tabel.'; end if;
 select revisi into versi from pmb_private.kip_penilaian_portal where (tahun,nik)=(p_tahun,p_nik);
 if versi is distinct from p_revisi then raise exception 'Data seleksi berubah. Muat ulang tabel.'; end if;
 insert into pmb_private.kip_penilaian_portal(tahun,nik,jenis_kip,nilai_tpa,jadwal_wawancara,hasil_wawancara,catatan,petugas_id)
 values(p_tahun,p_nik,p_jenis,p_nilai,p_jadwal,p_hasil,trim(coalesce(p_catatan,'')),auth.uid())
 on conflict(tahun,nik) do update set jenis_kip=excluded.jenis_kip,nilai_tpa=excluded.nilai_tpa,
 jadwal_wawancara=excluded.jadwal_wawancara,hasil_wawancara=excluded.hasil_wawancara,catatan=excluded.catatan,
 petugas_id=excluded.petugas_id,revisi=gen_random_uuid() returning revisi into versi;
 return versi;
end $$;

create function pmb_private.berkas_kip_siap(p_id uuid) returns boolean
language sql stable set search_path='' as $$
 select count(*)>0
  and count(*) filter(where wajib and prioritas_kip is null and status<>'sesuai')=0
  and (count(prioritas_kip)=0 or count(prioritas_kip) filter(where status='sesuai')>0)
  and count(*) filter(where berkas_id is not null and status<>'sesuai')=0
 from public.berkas_pencalonan_kip_pmb(p_id)
$$;
revoke all on function pmb_private.berkas_kip_siap(uuid) from public,anon,authenticated;

create or replace function public.antrean_kip_pmb(p_tahun integer,p_cari text default '',p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.admin_pmb() then raise exception 'Antrean KIP hanya untuk Admin aktif'; end if;
 return coalesce((select jsonb_agg(to_jsonb(q) order by q.nomor desc nulls last,q.nik,q.id) from (
  select c.id,c.nomor,coalesce(c.nama,k.nama) nama,coalesce(c.nik,k.nik) nik,c.kode_prodi,c.kode_prodi_2,
   k.nomor_kip,k.desil,k.kartu_kip,k.prodi_1,k.prodi_2,n.nim,
   coalesce(s.jenis_kip,a.jenis_kip) jenis_kip,coalesce(s.nilai_tpa,a.nilai_tpa) nilai_tpa,
   coalesce(s.jadwal_wawancara,a.jadwal_wawancara) jadwal_wawancara,
   coalesce(s.hasil_wawancara,a.hasil_wawancara,'belum') hasil_wawancara,coalesce(s.catatan,a.catatan) catatan,
   coalesce(s.revisi,a.revisi) revisi,s.prodi_dicalonkan,s.dicalonkan_pada,s.ditetapkan_pada,s.mundur_pada,
   c.mundur_pada is not null pmb_mundur,
   c.hasil_pembiayaan='menunggu' and c.status in ('dikirim','diperiksa') bisa_dicalonkan,
   case when s.dicalonkan_pada is not null and s.ditetapkan_pada is null then pmb_private.berkas_kip_siap(c.id) else false end berkas_siap,
   case when c.id is null then 'belum_pmb' when k.nik is null then 'belum'
    when (select count(*) from pmb_private.kip_calon_terdaftar x
          where (x.tahun,x.nik)=(c.tahun,c.nik) and x.mundur_pada is null)>1 then 'periksa' else 'cocok' end status_portal
  from (select * from pmb_private.kip_calon_terdaftar where tahun=p_tahun) c
  full join (select * from pmb_private.kip_portal_pmb where tahun=p_tahun) k on k.nik=c.nik
  left join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=c.id
  left join pmb_private.kip_penilaian_portal a on (a.tahun,a.nik)=(k.tahun,k.nik) and c.id is null
  left join public.penerbitan_nim_pmb n on n.pendaftaran_id=c.id and n.status_nim='berlaku'
  where strpos(lower(concat_ws(' ',c.nomor,c.nama,k.nama,c.nik,k.nik,k.nomor_kip,k.kartu_kip,n.nim)),
    lower(left(trim(coalesce(p_cari,'')),100)))>0
  order by c.nomor desc nulls last,coalesce(c.nik,k.nik),c.id limit 21 offset greatest(0,p_offset)
 ) q),'[]'::jsonb);
end $$;

create function public.tetapkan_seleksi_kip(p_id uuid,p_revisi uuid,p_jenis text,p_nilai numeric,
 p_jadwal timestamptz,p_hasil text,p_catatan text) returns uuid
language plpgsql security definer set search_path='' as $$
declare versi uuid; c record;
begin
 -- Mengunci pendaftaran dan memeriksa revisi, penarikan, hasil dan izin dalam transaksi yang sama.
 versi:=public.simpan_penilaian_kip_pmb(p_id,p_revisi,p_nilai,p_jadwal,p_hasil,p_catatan,p_jenis);
 select * into c from pmb_private.kip_calon_terdaftar where id=p_id;
 if not exists(select 1 from pmb_private.kip_seleksi_pmb where pendaftaran_id=p_id and dicalonkan_pada is not null)
  or not exists(select 1 from pmb_private.kip_portal_pmb where (tahun,nik)=(c.tahun,c.nik))
  or (select count(*) from pmb_private.kip_calon_terdaftar x where (x.tahun,x.nik)=(c.tahun,c.nik) and x.mundur_pada is null)<>1
  then raise exception 'Penetapan memerlukan pencalonan dan kecocokan data Kementerian.'; end if;
 if not pmb_private.berkas_kip_siap(p_id) then raise exception 'Periksa berkas pencalonan terlebih dahulu.'; end if;
 update pmb_private.kip_seleksi_pmb set ditetapkan_pada=now(),ditetapkan_oleh=auth.uid() where pendaftaran_id=p_id;
 return versi;
end $$;
revoke all on function public.simpan_penilaian_portal_kip(integer,text,uuid,text,numeric,timestamptz,text,text),
 public.tetapkan_seleksi_kip(uuid,uuid,text,numeric,timestamptz,text,text) from public,anon;
grant execute on function public.simpan_penilaian_portal_kip(integer,text,uuid,text,numeric,timestamptz,text,text),
 public.tetapkan_seleksi_kip(uuid,uuid,text,numeric,timestamptz,text,text) to authenticated;
notify pgrst,'reload schema';
