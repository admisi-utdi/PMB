-- Koreksi hanya pasangan hasil yang belum aktif pada periode ganjil 2027.
-- Tidak menambah pilihan prodi, mengubah nominal, atau menyentuh arsip dan tagihan.
do $paket$
begin
 perform pg_advisory_xact_lock(2027001);
 update public.paket_biaya_pmb b set aktif=true
 from public.konfigurasi_pmb k
 where k.id=b.konfigurasi_id and k.tahun_akademik_mulai=2027 and k.semester_masuk='ganjil'
   and k.status='terbit' and b.kode_prodi in ('SI','TK') and b.kelompok='kip'
   and b.program='KIP' and b.gelombang_id is null and b.jalur='non_rpl' and b.kelas='reguler'
   and not b.aktif and b.biaya_daftar=0 and b.kemahasiswaan=0 and not b.tunggu_hasil
   and ((b.hasil='lolos' and b.pembayar='program' and b.biaya_berkala=0 and b.ipi=0)
    or (b.hasil='tidak_lolos' and b.pembayar='calon' and b.biaya_berkala=500000
      and b.satuan_berkala='bulan' and b.ipi=1000000 and b.bulan_awal=3 and not b.ipi_saat_daftar))
   and exists(select 1 from public.paket_biaya_pmb a where a.konfigurasi_id=b.konfigurasi_id
    and a.kode_prodi=b.kode_prodi and a.kelompok=b.kelompok and a.program=b.program
    and a.kelas=b.kelas and a.jalur=b.jalur and a.cara_kuliah=b.cara_kuliah
    and a.gelombang_id is null and a.hasil='menunggu' and a.aktif);
end $paket$;

-- Pada penerbitan berikutnya cek pilihan KIP yang benar-benar dibuka.
-- Pembuatan dan penyuntingan rancangan boleh dilakukan bertahap.
create function pmb_private.periksa_paket_kip_terbit() returns trigger
language plpgsql security invoker set search_path='' as $$
declare pilihan record;
begin
 for pilihan in
  select g.id gelombang,g.nama gelombang_nama,a.*
  from public.gelombang_pmb g cross join lateral public.matriks_pilihan_pmb(g.id) m
  join public.paket_biaya_pmb a on a.id=m.paket_id
  where g.konfigurasi_id=new.id and g.aktif and m.dana='kip' and m.buka
 loop
  if not exists(select 1 from public.paket_biaya_pmb b where b.konfigurasi_id=new.id
    and b.kode_prodi=pilihan.kode_prodi and b.aktif and b.kelompok='kip'
    and b.program=pilihan.program and b.kelas=pilihan.kelas and b.jalur=pilihan.jalur
    and b.cara_kuliah=pilihan.cara_kuliah and b.hasil='lolos' and b.pembayar='program'
    and b.biaya_daftar=0 and b.ipi=0 and b.kemahasiswaan=0 and b.biaya_berkala=0
    and (b.gelombang_id is null or b.gelombang_id=pilihan.gelombang))
  then raise exception 'KIP % · %. Aktifkan paket Lolos yang ditanggung program (Rp0) di Pengaturan Paket.',pilihan.kode_prodi,pilihan.gelombang_nama; end if;
  if not exists(select 1 from public.paket_biaya_pmb b where b.konfigurasi_id=new.id
    and b.kode_prodi=pilihan.kode_prodi and b.aktif and b.kelompok='kip'
    and b.program=pilihan.program and b.kelas=pilihan.kelas and b.hasil='tidak_lolos'
    and b.pembayar='calon' and b.satuan_berkala='bulan' and b.biaya_berkala=500000
    and (b.gelombang_id is null or b.gelombang_id=pilihan.gelombang))
  then raise exception 'KIP % · %. Aktifkan paket Tidak lolos Rp500.000 per bulan di Pengaturan Paket.',pilihan.kode_prodi,pilihan.gelombang_nama; end if;
 end loop;
 return new;
end $$;
revoke all on function pmb_private.periksa_paket_kip_terbit() from public,anon,authenticated;
create trigger periksa_paket_kip_terbit before update of status on public.konfigurasi_pmb
 for each row when (new.status='terbit' and old.status='rancangan')
 execute function pmb_private.periksa_paket_kip_terbit();
