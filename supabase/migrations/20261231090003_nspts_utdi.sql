-- Kode NSPTS UTDI untuk Bulk Rekening KIP, sesuai konfirmasi Admisi.
alter table public.bulk_rekening_kip_kampus_pmb
  alter column nspts set default '051028';

update public.bulk_rekening_kip_kampus_pmb
set nspts='051028', diubah_pada=now()
where id=true and nspts='';

