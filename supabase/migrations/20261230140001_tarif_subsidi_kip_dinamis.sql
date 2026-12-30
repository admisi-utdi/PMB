-- Nominal subsidi mengikuti paket Tidak lolos. Pilih paket dari versi
-- pendaftaran, termasuk yang sudah diarsipkan setelah revisi tarif.
create function pmb_private.harga_subsidi_kip(p public.pendaftaran) returns jsonb
language sql stable security invoker set search_path='' as $$
 select public.hitung_paket_biaya_pmb(b.id,p.sks_anvullen)
   || jsonb_build_object('gelombang_id',p.gelombang_id,'prodi_tarif_kip',b.kode_prodi)
 from public.paket_biaya_pmb asal join public.paket_biaya_pmb b
   on b.konfigurasi_id=asal.konfigurasi_id and b.kelompok=asal.kelompok and b.program=asal.program
   and b.kelas=asal.kelas and b.jalur=asal.jalur and b.cara_kuliah=asal.cara_kuliah
 where asal.id=p.paket_biaya_id and asal.konfigurasi_id=p.konfigurasi_id and asal.kelompok='kip'
   and b.kode_prodi=case when p.rincian_biaya->>'prodi_tarif_kip'=asal.kode_prodi
                         then asal.kode_prodi else p.kode_prodi end
   and b.aktif and b.hasil='tidak_lolos' and b.pembayar='calon'
   and b.satuan_berkala='bulan' and b.biaya_berkala>0
   and (b.gelombang_id is null or b.gelombang_id=p.gelombang_id)
 order by b.gelombang_id nulls last,b.id limit 1
$$;
revoke all on function pmb_private.harga_subsidi_kip(public.pendaftaran) from public,anon,authenticated;

create function public.pratinjau_subsidi_kip_pmb(p_pendaftaran uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare harga jsonb;
begin
 if auth.uid() is null or public.admin_pmb() is not true then raise exception 'Hanya Admin aktif dapat melihat pratinjau subsidi KIP'; end if;
 select pmb_private.harga_subsidi_kip(p) into harga from public.pendaftaran p
 where p.id=p_pendaftaran and p.mundur_pada is null and p.status in ('dikirim','diperiksa','diterima')
   and p.hasil_pembiayaan='menunggu';
 if harga->>'tagihan_pertama' is null then return null; end if;
 return jsonb_build_object('paket_id',harga->'paket_id','biaya_berkala',harga->'biaya_berkala',
   'ipi',harga->'ipi_awal','kemahasiswaan',harga->'kemahasiswaan',
   'bulan_awal',harga->'bulan_awal','tagihan_pertama',harga->'tagihan_pertama');
end $$;
revoke all on function public.pratinjau_subsidi_kip_pmb(uuid) from public,anon;
grant execute on function public.pratinjau_subsidi_kip_pmb(uuid) to authenticated;

create or replace function public.verifikasi_tarif_kip(p_pendaftaran uuid,p_tarif text,p_catatan text) returns void
language plpgsql security definer set search_path='' as $$
declare p public.pendaftaran%rowtype; asal public.paket_biaya_pmb%rowtype; tujuan uuid; harga jsonb; nominal bigint;
begin
 if auth.uid() is null or public.admin_pmb() is not true then raise exception 'Hanya admin dapat menetapkan tarif setelah hasil KIP'; end if;
 if p_tarif is null or p_tarif not in ('subsidi','normal') or length(trim(coalesce(p_catatan,'')))<5 then raise exception 'Pilih tarif dan isi catatan verifikasi'; end if;
 select * into strict p from public.pendaftaran where id=p_pendaftaran for update;
 select * into strict asal from public.paket_biaya_pmb where id=p.paket_biaya_id and kelompok='kip' and konfigurasi_id=p.konfigurasi_id;
 if p.mundur_pada is not null or p.hasil_pembiayaan is distinct from 'menunggu' or p.rincian_biaya->>'verifikasi_tarif_kip' is distinct from 'menunggu' or p.status not in ('dikirim','diperiksa','diterima') then raise exception 'Tidak ada verifikasi tarif KIP yang menunggu'; end if;
 if exists(select 1 from public.tagihan_aktif_pmb where pendaftaran_id=p.id and jenis in ('kuliah_pertama','ipi')) then raise exception 'Tagihan sudah terbit. Perlu penyesuaian Keuangan.'; end if;
 if p_tarif='subsidi' then
  harga:=pmb_private.harga_subsidi_kip(p);
  tujuan:=(harga->>'paket_id')::uuid;
  if tujuan is null then raise exception 'Belum tersedia paket subsidi bulanan aktif untuk prodi dan gelombang ini'; end if;
 else
  if asal.kelas<>'reguler' or asal.jalur<>'non_rpl' or not exists(select 1 from public.program_studi where kode=p.kode_prodi and jenjang='S1') then raise exception 'Tarif dasar Mandiri hanya tersedia untuk S1 Non-RPL pagi'; end if;
  harga:=pmb_private.hitung_biaya_gelombang(p.konfigurasi_id,p.kode_prodi,p.gelombang_id);
 end if;
 if harga is null or harga->>'tagihan_pertama' is null then raise exception 'Tarif tidak tersedia untuk prodi dan gelombang pendaftaran'; end if;
 harga:=harga||jsonb_build_object('gelombang_id',p.gelombang_id,'verifikasi_tarif_kip',p_tarif,'biaya_daftar',p.rincian_biaya->'biaya_daftar');
 update public.pendaftaran set paket_biaya_id=tujuan,hasil_pembiayaan='tidak_lolos',rincian_biaya=harga where id=p.id;
 update public.data_awal_pendaftaran set pembiayaan_diminati='Mandiri' where pendaftaran_id=p.id;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id)
 values(p.id,p.status,'Tarif setelah verifikasi KIP: '||case p_tarif when 'subsidi' then
  'Rp'||replace(to_char((harga->>'biaya_berkala')::bigint,'FM9,999,999,999,999,999,999'),',','.')||'/bulan'
  else 'Mandiri normal' end||'. '||trim(p_catatan),auth.uid());
 if p.status='diterima' then
  if tujuan is not null then perform public.terbitkan_tagihan_awal_paket(p.id);
  else
   nominal:=(harga->>'tagihan_pertama')::bigint;
   if nominal>0 then insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian) values(p.id,'kuliah_pertama',nominal,public.batas_tagihan_pertama_pmb(p.konfigurasi_id,p.diterima_pada,false),harga->'rincian'); end if;
  end if;
 end if;
end $$;
revoke all on function public.verifikasi_tarif_kip(uuid,text,text) from public,anon;
grant execute on function public.verifikasi_tarif_kip(uuid,text,text) to authenticated;

create or replace function pmb_private.periksa_paket_kip_terbit() returns trigger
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
    and b.program=pilihan.program and b.kelas=pilihan.kelas and b.jalur=pilihan.jalur
    and b.cara_kuliah=pilihan.cara_kuliah and b.hasil='tidak_lolos'
    and b.pembayar='calon' and b.satuan_berkala='bulan' and b.biaya_berkala>0
    and (b.gelombang_id is null or b.gelombang_id=pilihan.gelombang))
  then raise exception 'KIP % · %. Aktifkan paket Tidak lolos dengan tarif bulanan lebih dari Rp0 di Pengaturan Paket.',pilihan.kode_prodi,pilihan.gelombang_nama; end if;
 end loop;
 return new;
end $$;

-- Tampilkan tarif yang benar-benar diputuskan di antrean tanpa menghitung ulang.
do $migrasi$
declare def text; lama text:=$lama$p.rincian_biaya->>'verifikasi_tarif_kip' verifikasi_tarif_kip$lama$;
begin
 def:=pg_get_functiondef('pmb_private.daftar_prodi_kip(integer,text,integer,integer,text)'::regprocedure);
 if strpos(def,lama)=0 then raise exception 'Definisi antrean KIP berubah'; end if;
 execute replace(def,lama,lama||$baru$,
   case when p.rincian_biaya->>'verifikasi_tarif_kip'='subsidi'
     then p.rincian_biaya->'biaya_berkala' end biaya_berkala$baru$);
end $migrasi$;
notify pgrst,'reload schema';
