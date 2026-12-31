-- Rekap Berita Acara Verval dihitung dari data impor Web KIP dan keputusan KIP.
-- Hanya kategori akreditasi prodi yang perlu diisi Admin per tahun akademik.

-- Kategori akreditasi disimpan per TA agar lampiran lama tidak mengikuti perubahan terbaru.
create table public.akreditasi_prodi_kip_pmb (
  tahun integer not null check (tahun between 2000 and 2099),
  kode_prodi text not null references public.program_studi(kode),
  kategori text not null check (kategori in ('A','B','C')),
  revisi uuid not null default gen_random_uuid(),
  diubah_oleh uuid not null default auth.uid() references public.pengguna(id),
  diubah_pada timestamptz not null default now(),
  primary key (tahun,kode_prodi)
);
alter table public.akreditasi_prodi_kip_pmb enable row level security;
revoke all on public.akreditasi_prodi_kip_pmb from public,anon,authenticated;
grant select on public.akreditasi_prodi_kip_pmb to authenticated;
create policy akreditasi_kip_admin_baca on public.akreditasi_prodi_kip_pmb
  for select to authenticated using ((select public.admin_pmb()));
create function pmb_private.catat_revisi_akreditasi_kip() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  new.revisi:=gen_random_uuid();
  new.diubah_oleh:=auth.uid();
  new.diubah_pada:=now();
  return new;
end $$;
revoke all on function pmb_private.catat_revisi_akreditasi_kip() from public,anon,authenticated;
create trigger catat_revisi_akreditasi_kip before update on public.akreditasi_prodi_kip_pmb
  for each row execute function pmb_private.catat_revisi_akreditasi_kip();

create function public.simpan_akreditasi_prodi_kip_pmb(p_tahun integer,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare item record; lama public.akreditasi_prodi_kip_pmb%rowtype;
begin
  if auth.uid() is null or public.admin_pmb() is not true then
    raise exception 'Akreditasi KIP hanya untuk Admin aktif' using errcode='42501';
  end if;
  if p_tahun not between 2000 and 2099 or not exists
    (select 1 from public.konfigurasi_pmb where tahun_akademik_mulai=p_tahun) then
    raise exception 'Tahun akademik tidak tersedia';
  end if;
  if jsonb_typeof(p_data) is distinct from 'array' or jsonb_array_length(p_data) not between 1 and 20 then
    raise exception 'Periksa daftar akreditasi prodi';
  end if;
  for item in select * from jsonb_to_recordset(p_data)
    as r(kode_prodi text,kategori text,revisi uuid) order by kode_prodi
  loop
    if item.kategori not in ('A','B','C') or not exists
      (select 1 from public.program_studi where kode=item.kode_prodi and jenjang='S1') then
      raise exception 'Akreditasi atau program studi KIP tidak valid';
    end if;
    select * into lama from public.akreditasi_prodi_kip_pmb
      where (tahun,kode_prodi)=(p_tahun,item.kode_prodi) for update;
    if lama.revisi is distinct from item.revisi then
      raise exception 'Akreditasi berubah. Muat ulang sebelum menyimpan.';
    end if;
    if lama.kategori=item.kategori then continue; end if;
    if lama.revisi is null then
      insert into public.akreditasi_prodi_kip_pmb(tahun,kode_prodi,kategori)
        values(p_tahun,item.kode_prodi,item.kategori) on conflict do nothing;
      if not found then raise exception 'Akreditasi berubah. Muat ulang sebelum menyimpan.'; end if;
    else
      update public.akreditasi_prodi_kip_pmb set kategori=item.kategori
        where (tahun,kode_prodi)=(p_tahun,item.kode_prodi);
    end if;
  end loop;
end $$;
revoke all on function public.simpan_akreditasi_prodi_kip_pmb(integer,jsonb) from public,anon;
grant execute on function public.simpan_akreditasi_prodi_kip_pmb(integer,jsonb) to authenticated;

-- Satu baris per peserta impor. NIK dipakai untuk mencocokkan PMB;
-- peserta yang belum mendaftar PMB tetap masuk ke lampiran dan rekap.
create view pmb_private.baris_ba_verval_kip_pmb as
select portal.tahun,portal.nik,portal.nama as nama_portal,portal.nisn as nisn_portal,
  portal.desil,portal.kartu_kip,
  coalesce(s.jenis_kip,pen.jenis_kip) as jenis_kip,
  p.id,p.nomor,coalesce(nullif(p.nama,''),portal.nama) as nama,
  coalesce(nullif(d.nisn,''),nullif(a.nisn,''),portal.nisn) as nisn,
  ps.nama as prodi,ps.jenjang,ak.kategori as akreditasi,
  (s.ditetapkan_pada is not null and s.mundur_pada is null and p.mundur_pada is null) as lolos,
  s.dicalonkan_pada,s.mundur_pada,p.mundur_pada as pmb_mundur_pada,p.hasil_pembiayaan,
  exists (
    select 1 from public.berkas_pendaftaran b
    join pmb_private.kip_periksa_berkas_pmb per on per.berkas_id=b.id and per.status='sesuai'
    where b.pendaftaran_id=p.id and b.jenis='kip_pasca_penghasilan_sktm'
  ) as bukti_penghasilan_sesuai,
  case when substring(portal.desil from '([0-9]+)') ~ '^[0-9]{1,2}$'
    then substring(portal.desil from '([0-9]+)')::integer else null end as nomor_desil,
  (nullif(btrim(coalesce(portal.kartu_kip,'')),'') is not null and btrim(portal.kartu_kip)<>'-') as punya_kartu
from pmb_private.kip_portal_pmb portal
left join lateral (
  select c.id,c.nomor,c.nama,c.kode_prodi,c.mundur_pada,c.hasil_pembiayaan
  from pmb_private.kip_calon_terdaftar c
  where c.tahun=portal.tahun and c.nik=portal.nik
  order by c.mundur_pada nulls first,c.nomor desc,c.id limit 1
) p on true
left join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=p.id
left join pmb_private.kip_penilaian_portal pen on (pen.tahun,pen.nik)=(portal.tahun,portal.nik)
left join public.data_kip_pendaftaran d on d.pendaftaran_id=p.id
left join public.data_awal_pendaftaran a on a.pendaftaran_id=p.id
left join public.program_studi ps on ps.kode=coalesce(s.prodi_dicalonkan,p.kode_prodi)
left join public.akreditasi_prodi_kip_pmb ak on (ak.tahun,ak.kode_prodi)=(portal.tahun,ps.kode);
revoke all on pmb_private.baris_ba_verval_kip_pmb from public,anon,authenticated;

create function public.rekap_ba_verval_kip_pmb(p_tahun integer,p_jenis text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare hasil jsonb;
begin
  if auth.uid() is null or public.admin_pmb() is not true then
    raise exception 'Rekap KIP hanya untuk Admin aktif' using errcode='42501';
  end if;
  if p_jenis not in ('reguler','aspirasi') or p_tahun not between 2000 and 2099 then
    raise exception 'Tahun dan jenis KIP tidak valid';
  end if;
  with sumber as (
    select b.*,
      case
        when b.nomor_desil between 1 and 4 and b.punya_kartu then 1
        when b.nomor_desil between 1 and 4 then 2
        when p_jenis='reguler' and b.nomor_desil between 5 and 10 then 3
        when p_jenis='aspirasi' and b.punya_kartu and (b.nomor_desil between 5 and 10 or b.nomor_desil is null) then 3
        when b.nomor_desil is null and b.bukti_penghasilan_sesuai then 4
        else null end as kelompok
    from pmb_private.baris_ba_verval_kip_pmb b
    where b.tahun=p_tahun and b.jenis_kip=p_jenis
  ), hitung as (
    select count(*) filter(where kelompok=1) as p1,count(*) filter(where kelompok=2) as p2,
      count(*) filter(where kelompok=3) as p3,count(*) filter(where kelompok=4) as p4,
      count(*) as total,count(*) filter(where kelompok is null) as tak_klasifikasi,
      count(*) filter(where lolos and kelompok=1) as l1,count(*) filter(where lolos and kelompok=2) as l2,
      count(*) filter(where lolos and kelompok=3) as l3,count(*) filter(where lolos and kelompok=4) as l4,
      count(*) filter(where lolos) as total_lolos,
      count(*) filter(where lolos and kelompok is null) as lolos_tak_klasifikasi,
      count(*) filter(where lolos and akreditasi='A') as a,
      count(*) filter(where lolos and akreditasi='B') as b,
      count(*) filter(where lolos and akreditasi='C') as c,
      count(*) filter(where lolos and akreditasi is null) as belum_akreditasi
    from sumber
  )
  select jsonb_build_object(
    'prioritas',jsonb_build_array(jsonb_build_array(p1,p2,p3,p4,total),jsonb_build_array(l1,l2,l3,l4,total_lolos)),
    'akreditasi',jsonb_build_array(total_lolos,a,b,c),
    'belum_terklasifikasi',jsonb_build_array(tak_klasifikasi,lolos_tak_klasifikasi),
    'belum_akreditasi',belum_akreditasi,
    'jenis_belum_diatur',(select count(*) from pmb_private.baris_ba_verval_kip_pmb where tahun=p_tahun and jenis_kip is null)
  ) into hasil from hitung;
  return hasil;
end $$;
revoke all on function public.rekap_ba_verval_kip_pmb(integer,text) from public,anon;
grant execute on function public.rekap_ba_verval_kip_pmb(integer,text) to authenticated;

create function public.lampiran_ba_verval_kip_pmb(p_tahun integer,p_jenis text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare hasil jsonb;
begin
  if auth.uid() is null or public.admin_pmb() is not true then
    raise exception 'Lampiran KIP hanya untuk Admin aktif' using errcode='42501';
  end if;
  if p_jenis not in ('reguler','aspirasi') or p_tahun not between 2000 and 2099 then
    raise exception 'Tahun dan jenis KIP tidak valid';
  end if;
  select coalesce(jsonb_agg(to_jsonb(b) order by b.nama,b.nomor,b.nik),'[]'::jsonb) into hasil
  from (
    select nik,id,nomor,nama,nisn,prodi,jenjang,akreditasi,
      case when lolos then 'Ya' else 'Tidak' end as status,
      case when lolos then '-'
        when id is null then 'Belum mendaftar PMB UTDI'
        when mundur_pada is not null or pmb_mundur_pada is not null then 'Mengundurkan diri'
        when hasil_pembiayaan='tidak_lolos' then 'Tidak lolos seleksi KIP Kuliah'
        when dicalonkan_pada is null then 'Belum dicalonkan'
        else 'Belum ditetapkan' end as keterangan
    from pmb_private.baris_ba_verval_kip_pmb
    where tahun=p_tahun and jenis_kip=p_jenis
  ) b;
  return hasil;
end $$;
revoke all on function public.lampiran_ba_verval_kip_pmb(integer,text) from public,anon;
grant execute on function public.lampiran_ba_verval_kip_pmb(integer,text) to authenticated;
notify pgrst,'reload schema';

