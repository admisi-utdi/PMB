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
 if p_tanggal_bayar is null or p_tanggal_bayar>current_date then
  raise exception 'Tanggal pembayaran tidak valid'; end if;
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
