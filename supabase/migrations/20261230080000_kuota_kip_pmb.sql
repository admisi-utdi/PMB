-- Kuota lintas gelombang dan revisi dalam tahun akademik yang sama.
-- Tanpa baris berarti belum diatur. Nol berarti tidak ada kursi.
create table pmb_private.kuota_kip (
 tahun integer not null,
 jenis_kip text not null check (jenis_kip in ('reguler','aspirasi')),
 kode_prodi text not null references public.program_studi(kode),
 kuota integer not null check (kuota>=0),
 revisi uuid not null default gen_random_uuid(),
 primary key (tahun,jenis_kip,kode_prodi)
);
create index kuota_kip_prodi on pmb_private.kuota_kip(kode_prodi);
create table pmb_private.riwayat_kuota_kip (
 revisi uuid primary key,
 tahun integer not null,
 jenis_kip text not null,
 kode_prodi text not null,
 sebelumnya integer,
 kuota integer not null,
 petugas_id uuid not null,
 dicatat_pada timestamptz not null default clock_timestamp()
);
alter table pmb_private.kuota_kip enable row level security;
alter table pmb_private.riwayat_kuota_kip enable row level security;
revoke all on pmb_private.kuota_kip,pmb_private.riwayat_kuota_kip from public,anon,authenticated;
create index kip_penetapan_aktif on pmb_private.kip_seleksi_pmb(jenis_kip,prodi_dicalonkan,pendaftaran_id)
 where ditetapkan_pada is not null and mundur_pada is null;

-- Satu baris per pendaftaran PMB, tanpa baris impor yang belum mendaftar.
-- Data PMB berpindah ke pilihan kedua saat ditetapkan. Pilihan pertama
-- yang disimpan di data_kip_pendaftaran tetap dipakai untuk statistik peminat.
create view pmb_private.peserta_kuota_kip with (security_invoker=true) as
 select k.tahun_akademik_mulai tahun,p.id,p.nama,p.nomor,s.jenis_kip,
  coalesce(d.kode_prodi_1,p.kode_prodi) pilihan_pertama,s.prodi_dicalonkan,
  case when p.mundur_pada is not null or s.mundur_pada is not null then 'mundur'
       when p.status='ditolak' or p.hasil_pembiayaan='tidak_lolos'
         or p.rincian_biaya->>'verifikasi_tarif_kip'='menunggu' then 'tidak_lolos'
       when s.ditetapkan_pada is not null then 'ditetapkan'
       when s.dicalonkan_pada is not null then 'dicalonkan'
       else 'pendaftar' end status
 from public.data_kip_pendaftaran d
 join public.pendaftaran p on p.id=d.pendaftaran_id
 join public.konfigurasi_pmb k on k.id=p.konfigurasi_id
 left join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=p.id;
revoke all on pmb_private.peserta_kuota_kip from public,anon,authenticated;

create function pmb_private.kuota_kip_pmb(p_tahun integer)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare hasil jsonb;
begin
 if auth.uid() is null or public.admin_pmb() is not true then
  raise exception 'Kuota KIP hanya untuk Admin aktif' using errcode='42501';
 end if;
 with peserta as materialized (
  select * from pmb_private.peserta_kuota_kip where tahun=p_tahun
 ), minat as (
  select jenis_kip,pilihan_pertama,count(*) pendaftar
  from peserta group by jenis_kip,pilihan_pertama
 ), pencalonan as (
  select jenis_kip,prodi_dicalonkan,count(*) dicalonkan,
   count(*) filter(where status='ditetapkan') ditetapkan
  from peserta where status in ('dicalonkan','ditetapkan') group by jenis_kip,prodi_dicalonkan
 )
 select coalesce(jsonb_agg(jsonb_build_object(
   'kode_prodi',p.kode,'nama_prodi',p.nama,'jenis_kip',j.jenis_kip,'kuota',q.kuota,'revisi',q.revisi,
   'pendaftar',coalesce(m.pendaftar,0),'dicalonkan',coalesce(c.dicalonkan,0),'ditetapkan',coalesce(c.ditetapkan,0)
  ) order by p.nama,p.kode,j.jenis_kip),'[]'::jsonb) into hasil
 from public.program_studi p cross join (values ('reguler'),('aspirasi'),(null)) j(jenis_kip)
 left join pmb_private.kuota_kip q on (q.tahun,q.jenis_kip,q.kode_prodi)=(p_tahun,j.jenis_kip,p.kode)
 left join minat m on m.pilihan_pertama=p.kode and m.jenis_kip is not distinct from j.jenis_kip
 left join pencalonan c on c.prodi_dicalonkan=p.kode and c.jenis_kip is not distinct from j.jenis_kip
 where p.jenjang='S1';
 return hasil;
end $$;

create function pmb_private.rincian_kuota_kip_pmb(p_tahun integer,p_jenis text,p_prodi text,p_kelompok text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare hasil jsonb;
begin
 if auth.uid() is null or public.admin_pmb() is not true then
  raise exception 'Rincian kuota KIP hanya untuk Admin aktif' using errcode='42501';
 end if;
 select coalesce(jsonb_agg(to_jsonb(c) order by c.nama,c.nomor,c.id),'[]'::jsonb) into hasil
 from (
  select id,nomor,nama,jenis_kip,status,
   case when p_kelompok='pendaftar' then pilihan_pertama else prodi_dicalonkan end kode_prodi
  from pmb_private.peserta_kuota_kip
  where tahun=p_tahun and jenis_kip is not distinct from p_jenis
   and (p_kelompok='pendaftar' or (p_kelompok='dicalonkan' and status in ('dicalonkan','ditetapkan'))
    or (p_kelompok='ditetapkan' and status='ditetapkan'))
 ) c where p_prodi is null or c.kode_prodi=p_prodi;
 return hasil;
end $$;

-- Perubahan kuota dan penetapan memakai kunci baris yang sama. Hitung
-- setelah memperoleh kunci agar transaksi lain yang selesai ikut terbaca.
create function pmb_private.terpakai_kip(p_tahun integer,p_jenis text,p_prodi text)
returns bigint language sql volatile security invoker set search_path='' as $$
 select count(*) from pmb_private.peserta_kuota_kip
 where tahun=p_tahun and jenis_kip=p_jenis and prodi_dicalonkan=p_prodi and status='ditetapkan'
$$;
revoke all on function pmb_private.terpakai_kip(integer,text,text) from public,anon,authenticated;

create function pmb_private.simpan_kuota_kip_pmb(p_tahun integer,p_data jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare baris record; lama pmb_private.kuota_kip%rowtype; versi uuid;
begin
 if auth.uid() is null or public.admin_pmb() is not true then
  raise exception 'Pengaturan kuota KIP hanya untuk Admin aktif' using errcode='42501';
 end if;
 if not exists(select 1 from public.konfigurasi_pmb where tahun_akademik_mulai=p_tahun) then
  raise exception 'Tahun akademik PMB tidak ditemukan';
 end if;
 if jsonb_typeof(p_data) is distinct from 'array' or p_data='[]'::jsonb then
  raise exception 'Isi kuota yang akan disimpan';
 end if;
 -- Urutan sama walaupun dua Admin menyimpan beberapa prodi sekaligus.
 for baris in select * from jsonb_to_recordset(p_data)
  as r(kode_prodi text,jenis_kip text,kuota integer,revisi uuid) order by jenis_kip,kode_prodi
 loop
  if baris.kuota is null or baris.kuota<0 or baris.jenis_kip is null or baris.jenis_kip not in ('reguler','aspirasi') then
   raise exception 'Periksa jenis dan jumlah kuota KIP';
  end if;
  if not exists(select 1 from public.program_studi where kode=baris.kode_prodi and jenjang='S1') then
   raise exception 'Prodi KIP tidak ditemukan';
  end if;
  select * into lama from pmb_private.kuota_kip
   where (tahun,jenis_kip,kode_prodi)=(p_tahun,baris.jenis_kip,baris.kode_prodi) for update;
  if lama.revisi is distinct from baris.revisi then raise exception 'Kuota KIP berubah. Muat ulang sebelum menyimpan.'; end if;
  if lama.kuota=baris.kuota then continue; end if;
  if baris.kuota<pmb_private.terpakai_kip(p_tahun,baris.jenis_kip,baris.kode_prodi) then
   raise exception 'Kuota KIP % prodi % kurang dari jumlah yang sudah ditetapkan.',baris.jenis_kip,baris.kode_prodi;
  end if;
  versi:=gen_random_uuid();
  if lama.revisi is null then
   insert into pmb_private.kuota_kip(tahun,jenis_kip,kode_prodi,kuota,revisi)
    values(p_tahun,baris.jenis_kip,baris.kode_prodi,baris.kuota,versi) on conflict do nothing;
   if not found then raise exception 'Kuota KIP berubah. Muat ulang sebelum menyimpan.'; end if;
  else
   update pmb_private.kuota_kip set kuota=baris.kuota,revisi=versi
    where (tahun,jenis_kip,kode_prodi)=(p_tahun,baris.jenis_kip,baris.kode_prodi);
  end if;
  insert into pmb_private.riwayat_kuota_kip(revisi,tahun,jenis_kip,kode_prodi,sebelumnya,kuota,petugas_id)
   values(versi,p_tahun,baris.jenis_kip,baris.kode_prodi,lama.kuota,baris.kuota,auth.uid());
 end loop;
end $$;

create function pmb_private.jaga_kuota_kip() returns trigger
language plpgsql security invoker set search_path='' as $$
declare ta integer; batas integer;
begin
 if tg_op='UPDATE' and old.ditetapkan_pada is not null then
  if (new.jenis_kip,new.prodi_dicalonkan,new.ditetapkan_pada) is distinct from
     (old.jenis_kip,old.prodi_dicalonkan,old.ditetapkan_pada) then
   raise exception 'Jenis dan prodi penerima KIP yang sudah ditetapkan terkunci';
  end if;
  return new;
 end if;
 if new.ditetapkan_pada is null then return new; end if;
 if new.jenis_kip is null then raise exception 'Pilih jenis KIP sebelum penetapan'; end if;
 select tahun into strict ta from pmb_private.kip_calon_terdaftar where id=new.pendaftaran_id;
 -- UPDATE membuat transaksi bersaing pada kursi terakhir menunggu atau
 -- mengulang jika isolasi transaksi menggunakan snapshot yang lebih lama.
 update pmb_private.kuota_kip set revisi=gen_random_uuid()
  where (tahun,jenis_kip,kode_prodi)=(ta,new.jenis_kip,new.prodi_dicalonkan)
  returning kuota into batas;
 if not found then raise exception 'Kuota KIP % prodi % belum diatur. Buka tab Kuota KIP.',new.jenis_kip,new.prodi_dicalonkan; end if;
 if pmb_private.terpakai_kip(ta,new.jenis_kip,new.prodi_dicalonkan)>=batas then
  raise exception 'Kuota KIP % prodi % sudah penuh.',new.jenis_kip,new.prodi_dicalonkan;
 end if;
 return new;
end $$;
revoke all on function pmb_private.jaga_kuota_kip() from public,anon,authenticated;
create trigger jaga_kuota_kip before insert or update of ditetapkan_pada,jenis_kip,prodi_dicalonkan
 on pmb_private.kip_seleksi_pmb for each row execute function pmb_private.jaga_kuota_kip();

create function public.kuota_kip_pmb(p_tahun integer)
returns jsonb language sql stable security invoker set search_path=''
return pmb_private.kuota_kip_pmb(p_tahun);
create function public.rincian_kuota_kip_pmb(p_tahun integer,p_jenis text,p_prodi text,p_kelompok text)
returns jsonb language sql stable security invoker set search_path=''
return pmb_private.rincian_kuota_kip_pmb(p_tahun,p_jenis,p_prodi,p_kelompok);
create function public.simpan_kuota_kip_pmb(p_tahun integer,p_data jsonb)
returns void language sql security invoker set search_path=''
return pmb_private.simpan_kuota_kip_pmb(p_tahun,p_data);
revoke all on function pmb_private.kuota_kip_pmb(integer),public.kuota_kip_pmb(integer),
 pmb_private.rincian_kuota_kip_pmb(integer,text,text,text),public.rincian_kuota_kip_pmb(integer,text,text,text),
 pmb_private.simpan_kuota_kip_pmb(integer,jsonb),public.simpan_kuota_kip_pmb(integer,jsonb) from public,anon;
grant execute on function pmb_private.kuota_kip_pmb(integer),public.kuota_kip_pmb(integer),
 pmb_private.rincian_kuota_kip_pmb(integer,text,text,text),public.rincian_kuota_kip_pmb(integer,text,text,text),
 pmb_private.simpan_kuota_kip_pmb(integer,jsonb),public.simpan_kuota_kip_pmb(integer,jsonb) to authenticated;
notify pgrst,'reload schema';
