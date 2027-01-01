-- Pengajuan RPL baru aktif setelah Admin menandai pendaftaran PMB diperiksa.
-- Trigger terbatas pada paket dan data awal jalur RPL; jalur lain tidak berubah.
create or replace function pmb_private.rpl_aktif_setelah_pmb_diperiksa()
returns trigger language plpgsql security definer set search_path='' as $$
declare v_pengajuan uuid;
begin
 if new.status<>'diperiksa' or old.status=new.status then return new; end if;
 if not exists(select 1 from public.paket_biaya_pmb b where b.id=new.paket_biaya_id
   and b.jalur='rpl' and b.kode_prodi=new.kode_prodi)
   or not exists(select 1 from public.data_awal_pendaftaran a
     where a.pendaftaran_id=new.id and a.jalur_masuk='rpl') then return new; end if;
 if not public.admin_pmb() then raise exception 'Pemeriksaan awal RPL harus dilakukan Admin PMB.'; end if;
 if not exists(select 1 from public.tagihan t where t.pendaftaran_id=new.id
   and t.jenis='pendaftaran' and t.aktif and t.status='lunas')
   then raise exception 'Biaya pendaftaran RPL belum lunas.'; end if;
 if not exists(select 1 from public.berkas_pendaftaran b where b.pendaftaran_id=new.id)
   then raise exception 'Berkas awal pendaftaran RPL belum tersedia.'; end if;
 insert into pmb_private.rpl_pengajuan
   (pendaftaran_id,pengguna_id,kode_prodi,status,awal_diperiksa_oleh,awal_diperiksa_pada)
 values(new.id,new.pengguna_id,new.kode_prodi,'menunggu_berkas',auth.uid(),now())
 on conflict(pendaftaran_id) do update set status='menunggu_berkas',
   kode_prodi=excluded.kode_prodi,awal_diperiksa_oleh=excluded.awal_diperiksa_oleh,
   awal_diperiksa_pada=excluded.awal_diperiksa_pada
 where rpl_pengajuan.status in ('draf','validasi_biaya_pendaftaran')
 returning id into v_pengajuan;
 if v_pengajuan is null then raise exception 'Tahap RPL sudah berjalan; pemeriksaan awal tidak dapat diulang.'; end if;
 insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan,detail)
 values(v_pengajuan,auth.uid(),'validasi_awal_pmb',
   jsonb_build_object('dari',old.status,'ke','menunggu_berkas','catatan','Pendaftaran PMB ditandai diperiksa'));
 return new;
end $$;

create trigger rpl_aktif_setelah_pmb_diperiksa
after update of status on public.pendaftaran
for each row execute function pmb_private.rpl_aktif_setelah_pmb_diperiksa();

-- Tombol calon/Admin yang dahulu membuat atau membuka pemeriksaan RPL dinonaktifkan.
revoke execute on function public.rpl_mulai_pengajuan(uuid) from authenticated;
revoke execute on function public.rpl_siapkan_pengajuan(uuid) from authenticated;
revoke execute on function public.rpl_validasi_awal(uuid,text) from authenticated;

-- Antrean hanya memuat pendaftaran yang benar-benar sudah diperiksa dan masih RPL.
create or replace function public.rpl_daftar_pengajuan()
returns table (id uuid, pendaftaran_id uuid, nomor text, nama text, kode_prodi text,
  status text, versi_terakhir integer, asesmen_id_hasil uuid, dibuat_pada timestamptz)
language sql stable security definer set search_path='' as $$
 select j.id,j.pendaftaran_id,p.nomor,p.nama,j.kode_prodi,j.status,
  (select max(a.versi) from pmb_private.rpl_asesmen a where a.pengajuan_id=j.id),
  (select a.id from pmb_private.rpl_asesmen a where a.pengajuan_id=j.id
    and a.status in ('selesai','disampaikan','disetujui','ditinjau_ulang')
    order by a.versi desc limit 1),j.dibuat_pada
 from pmb_private.rpl_pengajuan j
 join public.pendaftaran p on p.id=j.pendaftaran_id
 join public.paket_biaya_pmb b on b.id=p.paket_biaya_id
   and b.jalur='rpl' and b.kode_prodi=j.kode_prodi
 join public.pengguna u on u.id=auth.uid() and u.aktif
 where p.status in ('diperiksa','diterima')
  and j.status not in ('draf','validasi_biaya_pendaftaran')
  and exists(select 1 from public.data_awal_pendaftaran da
    where da.pendaftaran_id=p.id and da.jalur_masuk='rpl')
  and exists(select 1 from pmb_private.rpl_pengaturan where aktif)
  and (
   (u.peran='calon' and j.pengguna_id=u.id)
   or (u.peran in ('admin','operator') and public.petugas_pmb())
   or (u.peran='pengelola_rpl' and j.status='menunggu_pengelola')
   or (u.peran='kaprodi' and j.status not in
     ('menunggu_berkas','verifikasi_berkas','revisi_berkas','menunggu_pengelola')
     and (auth.jwt()->>'aal'='aal2' or not pmb_private.rpl_mfa_wajib())
     and exists(select 1 from pmb_private.rpl_akses_prodi ap
       where ap.pengguna_id=u.id and ap.kode_prodi=j.kode_prodi and ap.aktif))
  );
$$;

-- Rekonsiliasi pendaftaran yang telah diperiksa sebelum migrasi ini.
with siap as (
 select p.id,p.pengguna_id,p.kode_prodi from public.pendaftaran p
 join public.paket_biaya_pmb b on b.id=p.paket_biaya_id and b.jalur='rpl' and b.kode_prodi=p.kode_prodi
 join public.data_awal_pendaftaran a on a.pendaftaran_id=p.id and a.jalur_masuk='rpl'
 where p.status='diperiksa'
  and exists(select 1 from public.tagihan t where t.pendaftaran_id=p.id and t.jenis='pendaftaran' and t.aktif and t.status='lunas')
  and exists(select 1 from public.berkas_pendaftaran d where d.pendaftaran_id=p.id)
)
insert into pmb_private.rpl_pengajuan(pendaftaran_id,pengguna_id,kode_prodi,status)
select id,pengguna_id,kode_prodi,'menunggu_berkas' from siap
on conflict(pendaftaran_id) do update set status='menunggu_berkas'
where rpl_pengajuan.status in ('draf','validasi_biaya_pendaftaran');

