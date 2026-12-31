-- Tawaran subsidi tidak boleh berubah menjadi keputusan penerimaan tanpa persetujuan calon.
create or replace function public.verifikasi_tarif_kip(p_pendaftaran uuid,p_tarif text,p_catatan text) returns void
language plpgsql security definer set search_path='' as $$
declare p public.pendaftaran%rowtype; asal public.paket_biaya_pmb%rowtype; tujuan uuid; harga jsonb; nominal bigint; pengalihan boolean;
begin
 if auth.uid() is null or public.admin_pmb() is not true then raise exception 'Hanya admin dapat menetapkan tarif setelah hasil KIP'; end if;
 if p_tarif is null or p_tarif not in ('subsidi','normal') or length(trim(coalesce(p_catatan,'')))<5 then raise exception 'Pilih tarif dan isi catatan verifikasi'; end if;
 select * into strict p from public.pendaftaran where id=p_pendaftaran for update;
 pengalihan:=p.hasil_pembiayaan='tidak_lolos' and p.rincian_biaya->>'verifikasi_tarif_kip'='subsidi'
   and p.rincian_biaya->>'persetujuan_subsidi_kip'='ditolak' and p_tarif='normal';
 if not pengalihan and (p.mundur_pada is not null or p.hasil_pembiayaan is distinct from 'menunggu'
   or p.rincian_biaya->>'verifikasi_tarif_kip' is distinct from 'menunggu' or p.status not in ('dikirim','diperiksa'))
   then raise exception 'Tidak ada verifikasi tarif KIP yang menunggu'; end if;
 if pengalihan and (p.mundur_pada is not null or p.status not in ('dikirim','diperiksa')) then raise exception 'Pendaftaran sudah ditutup'; end if;
 select * into strict asal from public.paket_biaya_pmb where id=p.paket_biaya_id and kelompok='kip' and konfigurasi_id=p.konfigurasi_id;
 if exists(select 1 from public.tagihan_aktif_pmb where pendaftaran_id=p.id and jenis in ('kuliah_pertama','ipi')) then raise exception 'Tagihan sudah terbit. Perlu penyesuaian Keuangan.'; end if;
 if p_tarif='subsidi' then
  harga:=pmb_private.harga_subsidi_kip(p);
  tujuan:=(harga->>'paket_id')::uuid;
  if tujuan is null then raise exception 'Belum tersedia paket subsidi bulanan aktif untuk prodi dan gelombang ini'; end if;
 else
  if asal.kelas<>'reguler' or asal.jalur<>'non_rpl' or not exists(select 1 from public.program_studi where kode=p.kode_prodi and jenjang='S1') then raise exception 'Tarif dasar Mandiri hanya tersedia untuk S1 Non-RPL pagi'; end if;
  harga:=pmb_private.hitung_biaya_gelombang(p.konfigurasi_id,p.kode_prodi,p.gelombang_id);
  tujuan:=null;
 end if;
 if harga is null or harga->>'tagihan_pertama' is null then raise exception 'Tarif tidak tersedia untuk prodi dan gelombang pendaftaran'; end if;
 harga:=harga||jsonb_build_object('gelombang_id',p.gelombang_id,'verifikasi_tarif_kip',p_tarif,
   'biaya_daftar',p.rincian_biaya->'biaya_daftar');
 if p_tarif='subsidi' then
  harga:=harga||jsonb_build_object('persetujuan_subsidi_kip','menunggu','subsidi_ditawarkan_pada',now());
 elsif pengalihan then
  harga:=harga||jsonb_build_object('persetujuan_subsidi_kip','ditolak','subsidi_ditanggapi_pada',p.rincian_biaya->'subsidi_ditanggapi_pada');
 end if;
 update public.pendaftaran set paket_biaya_id=tujuan,hasil_pembiayaan='tidak_lolos',rincian_biaya=harga where id=p.id;
 update public.data_awal_pendaftaran set pembiayaan_diminati='Mandiri' where pendaftaran_id=p.id;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id)
 values(p.id,p.status,case when pengalihan then 'Calon menolak Subsidi 500. ' else '' end||'Tarif setelah verifikasi KIP: '||case p_tarif when 'subsidi' then
  'Rp'||replace(to_char((harga->>'biaya_berkala')::bigint,'FM9,999,999,999,999,999,999'),',','.')||'/bulan; menunggu persetujuan calon'
  else 'Mandiri normal' end||'. '||trim(p_catatan),auth.uid());
end $$;
revoke all on function public.verifikasi_tarif_kip(uuid,text,text) from public,anon;
grant execute on function public.verifikasi_tarif_kip(uuid,text,text) to authenticated;

create function public.jawab_subsidi_kip(p_pendaftaran uuid,p_setuju boolean) returns void
language plpgsql security definer set search_path='' as $$
declare p public.pendaftaran%rowtype;
begin
 if auth.uid() is null or public.calon_pmb_aktif() is not true then raise exception 'Masuk sebagai calon terlebih dahulu'; end if;
 if p_setuju is null then raise exception 'Pilih bersedia atau tidak bersedia'; end if;
 select * into strict p from public.pendaftaran where id=p_pendaftaran and pengguna_id=auth.uid() for update;
 if p.mundur_pada is not null or p.status not in ('dikirim','diperiksa') or p.hasil_pembiayaan<>'tidak_lolos'
   or p.rincian_biaya->>'verifikasi_tarif_kip'<>'subsidi'
   or p.rincian_biaya->>'persetujuan_subsidi_kip'<>'menunggu' then
  raise exception 'Tawaran Subsidi 500 tidak lagi menunggu jawaban';
 end if;
 update public.pendaftaran set rincian_biaya=rincian_biaya||jsonb_build_object(
   'persetujuan_subsidi_kip',case when p_setuju then 'setuju' else 'ditolak' end,
   'subsidi_ditanggapi_pada',now()) where id=p.id;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id)
 values(p.id,p.status,case when p_setuju then 'Calon bersedia menerima Subsidi 500.' else 'Calon tidak bersedia menerima Subsidi 500; menunggu keputusan tarif lain dari Admisi.' end,auth.uid());
end $$;
revoke all on function public.jawab_subsidi_kip(uuid,boolean) from public,anon;
grant execute on function public.jawab_subsidi_kip(uuid,boolean) to authenticated;

create function pmb_private.jaga_persetujuan_subsidi_kip() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 if new.status='diterima' and old.status is distinct from 'diterima'
   and new.rincian_biaya->>'verifikasi_tarif_kip'='subsidi'
   and new.rincian_biaya->>'persetujuan_subsidi_kip' is distinct from 'setuju' then
  raise exception 'Calon harus menyetujui tawaran Subsidi 500 sebelum diterima di PMB';
 end if;
 return new;
end $$;
create trigger jaga_persetujuan_subsidi_kip before update of status on public.pendaftaran
for each row execute function pmb_private.jaga_persetujuan_subsidi_kip();
revoke all on function pmb_private.jaga_persetujuan_subsidi_kip() from public,anon,authenticated;

-- Antrean Kelola KIP menampilkan jawaban calon tanpa permintaan tambahan per baris.
do $migrasi$
declare def text; lama text:=$lama$p.rincian_biaya->>'verifikasi_tarif_kip' verifikasi_tarif_kip$lama$;
begin
 def:=pg_get_functiondef('pmb_private.daftar_prodi_kip(integer,text,integer,integer,text)'::regprocedure);
 if strpos(def,lama)=0 then raise exception 'Definisi antrean KIP berubah'; end if;
 execute replace(def,lama,lama||$baru$,
   p.rincian_biaya->>'persetujuan_subsidi_kip' persetujuan_subsidi_kip$baru$);
end $migrasi$;
notify pgrst,'reload schema';

