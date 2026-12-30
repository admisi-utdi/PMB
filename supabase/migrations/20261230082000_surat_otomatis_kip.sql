-- Hanya keputusan penerimaan PMB baru yang mengaktifkan pengiriman.
-- Surat lama, penetapan beasiswa, dan pendaftar non-KIP tidak dijadwalkan.
alter table public.surat_penerimaan_pmb
 add column otomatis_kip boolean not null default false,
 add column id_drive_rencana text unique;

create or replace function public.antrikan_surat_penerimaan_pmb() returns trigger
language plpgsql security definer set search_path='' as $$
declare kirim boolean;
begin
 if new.status='diterima' and old.status is distinct from 'diterima' then
  kirim:=new.mundur_pada is null and new.hasil_pembiayaan is not distinct from 'lolos'
   and new.rincian_biaya->>'kelompok' is not distinct from 'kip'
   and exists(select 1 from pmb_private.kip_seleksi_pmb s where s.pendaftaran_id=new.id
     and s.ditetapkan_pada is not null and s.mundur_pada is null and s.prodi_dicalonkan=new.kode_prodi);
  insert into public.surat_penerimaan_pmb(pendaftaran_id,otomatis_kip) values(new.id,kirim)
   on conflict(pendaftaran_id) do nothing;
  if found and kirim then
   -- Satu transaksi dengan penerimaan. Kunci pekerja yang sedang berjalan tetap berlaku.
   insert into public.antrean_penataan_drive_pmb as a(pendaftaran_id) values(new.id)
    on conflict(pendaftaran_id) do update set versi=a.versi+1,
     status=case when a.status='diproses' then 'diproses' else 'menunggu' end,
     coba_pada=now(),percobaan=0,galat=null,diperbarui_pada=now();
  end if;
 end if;
 return new;
end $$;
revoke all on function public.antrikan_surat_penerimaan_pmb() from public,anon,authenticated;
