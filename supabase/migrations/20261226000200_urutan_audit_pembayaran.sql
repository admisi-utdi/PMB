-- Urutan eksplisit diperlukan bila verifikasi dan koreksi terjadi dalam transaksi yang sama.
alter table public.riwayat_verifikasi_pembayaran_pmb
 add column urutan bigint generated always as identity;
create unique index riwayat_verifikasi_pembayaran_pmb_urutan_idx
 on public.riwayat_verifikasi_pembayaran_pmb(urutan);

create or replace function public.batalkan_verifikasi_pembayaran_manual_pmb(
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
  where tagihan_id=p_tagihan order by urutan desc limit 1;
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
