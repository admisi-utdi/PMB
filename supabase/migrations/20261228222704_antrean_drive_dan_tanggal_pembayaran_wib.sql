-- Antrean ditulis dalam transaksi yang sama dengan pendaftaran/berkas.
create table public.antrean_penataan_drive_pmb (
 pendaftaran_id uuid primary key references public.pendaftaran(id) on delete cascade,
 status text not null default 'menunggu' check(status in ('menunggu','diproses','selesai')),
 percobaan integer not null default 0 check(percobaan>=0),
 coba_pada timestamptz not null default now(),
 kunci uuid,
 terkunci_sampai timestamptz,
 versi bigint not null default 1,
 galat text,
 dibuat_pada timestamptz not null default now(),
 diperbarui_pada timestamptz not null default now()
);
alter table public.antrean_penataan_drive_pmb enable row level security;
revoke all on public.antrean_penataan_drive_pmb from public,anon,authenticated;
grant select,insert,update,delete on public.antrean_penataan_drive_pmb to service_role;
create index antrean_drive_jadwal_idx on public.antrean_penataan_drive_pmb(coba_pada) where status<>'selesai';

create or replace function pmb_private.antrekan_penataan_drive() returns trigger
language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if TG_TABLE_NAME='pendaftaran' then v_id:=new.id; else v_id:=new.pendaftaran_id; end if;
 insert into public.antrean_penataan_drive_pmb(pendaftaran_id) values(v_id)
 on conflict(pendaftaran_id) do update set
  versi=public.antrean_penataan_drive_pmb.versi+1,
  status=case when public.antrean_penataan_drive_pmb.status='diproses' then 'diproses' else 'menunggu' end,
  coba_pada=now(),diperbarui_pada=now();
 return new;
end $$;
revoke all on function pmb_private.antrekan_penataan_drive() from public,anon,authenticated;
create trigger antrekan_drive_pendaftaran after insert on public.pendaftaran
for each row execute function pmb_private.antrekan_penataan_drive();
create trigger antrekan_drive_berkas after insert or update of lokasi_berkas on public.berkas_pendaftaran
for each row execute function pmb_private.antrekan_penataan_drive();

-- Lease dan SKIP LOCKED mencegah dua pekerja mengambil pekerjaan yang sama.
create or replace function public.ambil_antrean_drive_pmb(p_pendaftaran uuid default null)
returns table(pendaftaran_id uuid,kunci uuid,versi bigint)
language sql security definer set search_path='' as $$
 with calon as (
  select q.pendaftaran_id from public.antrean_penataan_drive_pmb q
  where (p_pendaftaran is null or q.pendaftaran_id=p_pendaftaran)
   and ((q.status='menunggu' and q.coba_pada<=now())
    or (q.status='diproses' and q.terkunci_sampai<now()))
  order by q.coba_pada for update skip locked limit 1
 )
 update public.antrean_penataan_drive_pmb q set status='diproses',
  kunci=gen_random_uuid(),terkunci_sampai=now()+interval '8 minutes',
  percobaan=q.percobaan+1,diperbarui_pada=now()
 from calon c where q.pendaftaran_id=c.pendaftaran_id
 returning q.pendaftaran_id,q.kunci,q.versi
$$;
revoke all on function public.ambil_antrean_drive_pmb(uuid) from public,anon,authenticated;
grant execute on function public.ambil_antrean_drive_pmb(uuid) to service_role;

create or replace function public.selesaikan_antrean_drive_pmb(
 p_pendaftaran uuid,p_kunci uuid,p_versi bigint,p_berhasil boolean
) returns boolean language plpgsql security definer set search_path='' as $$
begin
 update public.antrean_penataan_drive_pmb q set
  status=case when p_berhasil and q.versi=p_versi then 'selesai' else 'menunggu' end,
  coba_pada=case when p_berhasil then now() else now()+make_interval(mins=>least(60,power(2,least(q.percobaan-1,6))::int)) end,
  galat=case when p_berhasil then null else 'Penataan Drive belum selesai; akan dicoba ulang otomatis.' end,
  kunci=null,terkunci_sampai=null,diperbarui_pada=now()
 where q.pendaftaran_id=p_pendaftaran and q.kunci=p_kunci;
 return found;
end $$;
revoke all on function public.selesaikan_antrean_drive_pmb(uuid,uuid,bigint,boolean) from public,anon,authenticated;
grant execute on function public.selesaikan_antrean_drive_pmb(uuid,uuid,bigint,boolean) to service_role;

-- Backfill berkas Drive yang sudah ada; ID dan isi berkas tidak diubah.
insert into public.antrean_penataan_drive_pmb(pendaftaran_id)
select distinct pendaftaran_id from public.berkas_pendaftaran where lokasi_berkas like '%/drive/%'
on conflict do nothing;

-- Hari pembayaran mengikuti kampus (WIB), bukan pergantian hari UTC.
-- Alasan pengesahan wajib tercatat saat petugas menandai tagihan lunas tanpa VA.
create or replace function public.verifikasi_pembayaran_manual_pmb(
 p_tagihan uuid,p_referensi text,p_konfirmator text,p_tanggal_bayar date,
 p_nominal bigint,p_catatan text default ''
) returns void language plpgsql security definer set search_path = '' as $$
declare v_tagihan public.tagihan%rowtype;
begin
 if not public.petugas_pmb() then raise exception 'Hanya admin atau operator aktif'; end if;
 if length(trim(coalesce(p_referensi,'')))<4 or length(p_referensi)>100 then
  raise exception 'Isi nomor referensi konfirmasi Keuangan'; end if;
 if length(trim(coalesce(p_konfirmator,'')))<3 or length(p_konfirmator)>120 then
  raise exception 'Isi nama petugas Keuangan yang mengonfirmasi'; end if;
 if p_tanggal_bayar is null or p_tanggal_bayar>(now() at time zone 'Asia/Jakarta')::date then
  raise exception 'Tanggal pembayaran wajib diisi dan tidak boleh melewati hari ini (WIB)'; end if;
 if length(trim(coalesce(p_catatan,'')))<10 or length(p_catatan)>1000 then
  raise exception 'Isi alasan pengesahan pembayaran minimal 10 karakter'; end if;
 select * into v_tagihan from public.tagihan where id=p_tagihan for update;
 if not found then raise exception 'Tagihan tidak ditemukan'; end if;
 if v_tagihan.status='lunas' then raise exception 'Tagihan sudah lunas'; end if;
 if v_tagihan.nominal<=0 or v_tagihan.pembayar<>'calon' then
  raise exception 'Tagihan ini tidak memerlukan pembayaran calon'; end if;
 if p_nominal is distinct from v_tagihan.nominal then
  raise exception 'Nominal konfirmasi harus sama dengan tagihan'; end if;
 update public.tagihan set status='lunas' where id=v_tagihan.id;
 insert into public.riwayat_verifikasi_pembayaran_pmb
  (tagihan_id,tindakan,status_sebelum,status_sesudah,nomor_referensi_keuangan,
   nama_konfirmator_keuangan,tanggal_bayar,nominal_dikonfirmasi,catatan,petugas_id)
 values(v_tagihan.id,'verifikasi_manual',v_tagihan.status,'lunas',trim(p_referensi),
  trim(p_konfirmator),p_tanggal_bayar,p_nominal,trim(p_catatan),auth.uid());
end $$;
