-- Konfirmasi manual mencatat kabar dari Keuangan; PMB tidak menerima pembayaran.
-- Sumber VA tetap nomor_keuangan dan dapat diintegrasikan tanpa mengubah riwayat ini.
create or replace function public.petugas_pmb() returns boolean
language sql stable security definer set search_path = '' as $$
 select exists(select 1 from public.pengguna
  where id=(select auth.uid()) and peran in ('admin','operator') and aktif)
$$;
revoke all on function public.petugas_pmb() from public,anon;
grant execute on function public.petugas_pmb() to authenticated;

create table public.riwayat_verifikasi_pembayaran_pmb (
 id uuid primary key default gen_random_uuid(),
 tagihan_id uuid not null references public.tagihan(id),
 tindakan text not null check(tindakan in ('verifikasi_manual','pembatalan_manual')),
 status_sebelum text not null,
 status_sesudah text not null,
 nomor_referensi_keuangan text,
 nama_konfirmator_keuangan text,
 tanggal_bayar date,
 nominal_dikonfirmasi bigint,
 catatan text not null default '',
 petugas_id uuid not null references public.pengguna(id),
 dicatat_pada timestamptz not null default now()
);
create index riwayat_verifikasi_pembayaran_pmb_tagihan_idx
 on public.riwayat_verifikasi_pembayaran_pmb(tagihan_id,dicatat_pada desc);
alter table public.riwayat_verifikasi_pembayaran_pmb enable row level security;
revoke all on public.riwayat_verifikasi_pembayaran_pmb from public,anon,authenticated;
grant select on public.riwayat_verifikasi_pembayaran_pmb to authenticated;
create policy baca_riwayat_verifikasi_pembayaran_pmb
 on public.riwayat_verifikasi_pembayaran_pmb for select to authenticated
 using (public.petugas_pmb());

create function public.verifikasi_pembayaran_manual_pmb(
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
 if p_tanggal_bayar is null or p_tanggal_bayar>current_date then
  raise exception 'Tanggal pembayaran tidak valid'; end if;
 if length(coalesce(p_catatan,''))>1000 then raise exception 'Catatan terlalu panjang'; end if;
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
  trim(p_konfirmator),p_tanggal_bayar,p_nominal,trim(coalesce(p_catatan,'')),auth.uid());
end $$;
revoke all on function public.verifikasi_pembayaran_manual_pmb(uuid,text,text,date,bigint,text)
 from public,anon;
grant execute on function public.verifikasi_pembayaran_manual_pmb(uuid,text,text,date,bigint,text)
 to authenticated;

create function public.batalkan_verifikasi_pembayaran_manual_pmb(
 p_tagihan uuid,p_alasan text
) returns void language plpgsql security definer set search_path = '' as $$
declare v_tagihan public.tagihan%rowtype;v_terakhir public.riwayat_verifikasi_pembayaran_pmb%rowtype;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin aktif'; end if;
 if length(trim(coalesce(p_alasan,'')))<10 or length(p_alasan)>1000 then
  raise exception 'Isi alasan koreksi minimal 10 karakter'; end if;
 select * into v_tagihan from public.tagihan where id=p_tagihan for update;
 if not found or v_tagihan.status<>'lunas' then raise exception 'Tagihan tidak berstatus lunas'; end if;
 select * into v_terakhir from public.riwayat_verifikasi_pembayaran_pmb
  where tagihan_id=p_tagihan order by dicatat_pada desc,id desc limit 1;
 if not found or v_terakhir.tindakan<>'verifikasi_manual' then
  raise exception 'Hanya verifikasi manual terakhir yang dapat dikoreksi'; end if;
 if exists(select 1 from public.penerbitan_nim_pmb
  where pendaftaran_id=v_tagihan.pendaftaran_id) then
  raise exception 'NIM sudah terbit; koreksi memerlukan prosedur khusus'; end if;
 update public.tagihan set status=v_terakhir.status_sebelum where id=p_tagihan;
 insert into public.riwayat_verifikasi_pembayaran_pmb
  (tagihan_id,tindakan,status_sebelum,status_sesudah,catatan,petugas_id)
 values(p_tagihan,'pembatalan_manual','lunas',v_terakhir.status_sebelum,
  trim(p_alasan),auth.uid());
end $$;
revoke all on function public.batalkan_verifikasi_pembayaran_manual_pmb(uuid,text)
 from public,anon;
grant execute on function public.batalkan_verifikasi_pembayaran_manual_pmb(uuid,text)
 to authenticated;

-- Tahap 3 menunggu pelunasan tagihan awal yang dibayar calon. Program/mitra dan Rp0
-- tidak memerlukan tombol verifikasi manual.
alter function public.simpan_registrasi_lanjutan(uuid,jsonb)
 rename to simpan_registrasi_lanjutan_sebelum_verifikasi_bayar;
revoke all on function public.simpan_registrasi_lanjutan_sebelum_verifikasi_bayar(uuid,jsonb)
 from public,anon,authenticated;
create function public.simpan_registrasi_lanjutan(p_pendaftaran uuid,p_data jsonb)
returns void language plpgsql security definer set search_path = '' as $$
begin
 if exists(select 1 from public.tagihan where pendaftaran_id=p_pendaftaran
  and jenis='kuliah_pertama' and pembayar='calon' and nominal>0 and status<>'lunas') then
  raise exception 'Data registrasi dibuka setelah pembayaran awal dikonfirmasi Keuangan';
 end if;
 perform public.simpan_registrasi_lanjutan_sebelum_verifikasi_bayar(p_pendaftaran,p_data);
end $$;
revoke all on function public.simpan_registrasi_lanjutan(uuid,jsonb) from public,anon;
grant execute on function public.simpan_registrasi_lanjutan(uuid,jsonb) to authenticated;
