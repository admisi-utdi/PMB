alter table public.gelombang_pmb
  add column kombinasi_tutup text[] not null default '{}',
  add column kombinasi_diminta text[] not null default '{}',
  add column seleksi_tutup text[] not null default '{}';

-- Derive bookable offers from the existing tariffs. Keys survive package IDs changing in a new draft.
create function public.matriks_pilihan_pmb(p_gelombang uuid)
returns table(kode text, jalur text, kelas text, dana text, asal text, bayar text, paket_id uuid, kunci text, buka boolean)
language sql stable security invoker set search_path='' as $$
 with g as (select * from public.gelombang_pmb where id=p_gelombang),
 pilihan as (
   select pp.kode_prodi, 'non_rpl'::text jalur, case when ps.jenjang='S2' then '-' else 'reguler' end kelas,
     'mandiri'::text dana, '-'::text asal, b.bayar, null::uuid paket_id
   from g join public.pengaturan_prodi pp on pp.konfigurasi_id=g.konfigurasi_id and pp.dibuka
   join public.program_studi ps on ps.kode=pp.kode_prodi
   join public.konfigurasi_pmb k on k.id=g.konfigurasi_id
   cross join lateral unnest(case when ps.jenjang='S2' then array['bulanan','semesteran','lunas']
                                 else array['semesteran'] end) b(bayar)
   where ps.jenjang='S2' or k.semester_masuk<>'genap'
   union all
   select p.kode_prodi, p.jalur, case when ps.jenjang='S2' then '-' else p.kelas end,
     case p.kelompok when 'kip' then 'kip' when 'kerjasama' then 'kerjasama' else 'mandiri' end,
     coalesce(p.kategori_rpl,'-'), case when p.kelompok='kip' then 'hasil'
       when p.satuan_berkala='bulan' then 'bulanan' when p.satuan_berkala='tahun' then 'tahunan' else 'semesteran' end, p.id
   from g join public.paket_biaya_pmb p on p.konfigurasi_id=g.konfigurasi_id and (p.gelombang_id is null or p.gelombang_id=g.id)
   join public.program_studi ps on ps.kode=p.kode_prodi
   where p.aktif and (p.hasil='menunggu' or (p.kelompok<>'kip' and p.hasil='langsung'))
 ), keyed as (select p.*,concat_ws('|',p.kode_prodi,p.jalur,p.kelas,p.dana,p.asal,p.bayar) k from pilihan p)
 select a.*,not (a.k=any(g.kombinasi_tutup)) from keyed a cross join g
$$;
revoke all on function public.matriks_pilihan_pmb(uuid) from public;
grant execute on function public.matriks_pilihan_pmb(uuid) to authenticated,anon;

create function public.atur_matriks_pmb(p_gelombang uuid,p_kunci text,p_buka boolean,p_metode boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare g public.gelombang_pmb%rowtype; dim text[]; jenjang text;
begin
 if public.admin_pmb() is not true then raise exception 'Hanya admin yang dapat mengubah matriks.'; end if;
 select w.* into strict g from public.gelombang_pmb w join public.konfigurasi_pmb k on k.id=w.konfigurasi_id
 where w.id=p_gelombang and k.status in ('terbit','rancangan') for update of w for share of k;
 if p_buka is null or p_kunci is null then raise exception 'Pilihan tidak valid.'; end if;
 if p_metode then
   if p_kunci not in ('rapor','utbk','tka','prestasi') then raise exception 'Metode seleksi belum tersedia.'; end if;
   update public.gelombang_pmb set seleksi_tutup=array_remove(g.seleksi_tutup,p_kunci) ||
     case when p_buka then '{}'::text[] else array[p_kunci] end where id=g.id;
 else
   if not exists(select 1 from public.matriks_pilihan_pmb(g.id) m where m.kunci=p_kunci) then
     dim:=string_to_array(p_kunci,'|');
     select ps.jenjang into jenjang from public.program_studi ps
       join public.pengaturan_prodi pp on pp.kode_prodi=ps.kode
       where pp.konfigurasi_id=g.konfigurasi_id and ps.kode=dim[1];
     if cardinality(dim)<>6 or jenjang is null or dim[2] not in ('non_rpl','rpl')
       or (jenjang='S1' and dim[3] not in ('reguler','karyawan')) or (jenjang='S2' and dim[3]<>'-')
       or dim[4] not in ('mandiri','kip','kerjasama') or (jenjang='S2' and dim[4]<>'mandiri')
       or (dim[2]='rpl' and dim[5] not in ('internal','eksternal')) or (dim[2]='non_rpl' and dim[5]<>'-')
       or (dim[4]='kip' and dim[6]<>'hasil') or (dim[4]<>'kip' and dim[6] not in ('bulanan','semesteran','lunas')) then
       raise exception 'Kombinasi tidak sesuai dengan program studi.'; end if;
   end if;
   update public.gelombang_pmb set
     kombinasi_diminta=array_remove(g.kombinasi_diminta,p_kunci) || case when p_buka then array[p_kunci] else '{}'::text[] end,
     kombinasi_tutup=array_remove(g.kombinasi_tutup,p_kunci) || case when p_buka then '{}'::text[] else array[p_kunci] end
     where id=g.id;
 end if;
end $$;
revoke all on function public.atur_matriks_pmb(uuid,text,boolean,boolean) from public,anon;
grant execute on function public.atur_matriks_pmb(uuid,text,boolean,boolean) to authenticated;

-- S2 payment and selection for special packages are completed after the initial insert in the same RPC.
create function pmb_private.periksa_matriks_pendaftaran() returns trigger
language plpgsql security definer set search_path='' as $$
declare p public.pendaftaran%rowtype; g public.gelombang_pmb%rowtype; kedua text;
begin
 select * into p from public.pendaftaran where id=new.id;
 if not found then return null; end if;
 select * into strict g from public.gelombang_pmb where id=p.gelombang_id for share;
 if not exists(select 1 from public.matriks_pilihan_pmb(g.id) m where m.kode=p.kode_prodi and m.buka
   and m.paket_id is not distinct from p.paket_biaya_id
   and (m.paket_id is not null or m.kelas<>'-' or m.bayar=coalesce(p.cara_bayar_s2,'bulanan'))) then
   raise exception 'Kombinasi pendaftaran ini sudah ditutup. Muat ulang dan pilih kombinasi lain.'; end if;
 if p.dasar_seleksi=any(g.seleksi_tutup) or p.dasar_seleksi='tes' then raise exception 'Metode seleksi ini belum dibuka.'; end if;
 select kode_prodi_2 into kedua from public.data_kip_pendaftaran where pendaftaran_id=p.id;
 if kedua is not null and not exists(select 1 from public.matriks_pilihan_pmb(g.id) m where m.kode=kedua and m.dana='kip' and m.buka) then
   raise exception 'Pilihan kedua KIP sudah ditutup.'; end if;
 return null;
end $$;
revoke all on function pmb_private.periksa_matriks_pendaftaran() from public,anon,authenticated;
create constraint trigger matriks_pendaftaran_baru after insert on public.pendaftaran
deferrable initially deferred for each row execute function pmb_private.periksa_matriks_pendaftaran();

create or replace function public.salin_gelombang_paket() returns trigger language plpgsql security definer set search_path='' as $$
declare sumber uuid;
begin
 select id into sumber from public.konfigurasi_pmb where status='terbit' order by terbit_pada desc limit 1;
 if sumber is not null then
  insert into public.gelombang_pmb(konfigurasi_id,nama,mulai,selesai,aktif,potongan_ipi_persen,kombinasi_tutup,kombinasi_diminta,seleksi_tutup) select new.id,nama,mulai,selesai,aktif,potongan_ipi_persen,kombinasi_tutup,kombinasi_diminta,seleksi_tutup from public.gelombang_pmb where konfigurasi_id=sumber;
  insert into public.tarif_gelombang_reguler(gelombang_id,kode_prodi,biaya_daftar,ipi,spp_tetap,tarif_sks,spp_bulanan)
  select ng.id,t.kode_prodi,t.biaya_daftar,t.ipi,t.spp_tetap,t.tarif_sks,t.spp_bulanan from public.tarif_gelombang_reguler t join public.gelombang_pmb og on og.id=t.gelombang_id join public.gelombang_pmb ng on ng.konfigurasi_id=new.id and ng.nama=og.nama where og.konfigurasi_id=sumber;
  insert into public.paket_biaya_pmb(konfigurasi_id,gelombang_id,kode_prodi,nama,kelompok,program,hasil,jalur,kategori_rpl,kelas,cara_kuliah,sumber_pembiayaan,pembayar,biaya_daftar,ipi,kemahasiswaan,anvullen_per_sks,biaya_berkala,satuan_berkala,bulan_awal,ipi_saat_daftar,tunggu_hasil,syarat,aktif)
  select new.id,(select ng.id from public.gelombang_pmb ng join public.gelombang_pmb og on og.nama=ng.nama and og.konfigurasi_id=sumber where og.id=p.gelombang_id and ng.konfigurasi_id=new.id limit 1),p.kode_prodi,p.nama,p.kelompok,p.program,p.hasil,p.jalur,p.kategori_rpl,case when ps.jenjang='S2' then 'reguler' else p.kelas end,p.cara_kuliah,p.sumber_pembiayaan,p.pembayar,p.biaya_daftar,p.ipi,p.kemahasiswaan,p.anvullen_per_sks,p.biaya_berkala,p.satuan_berkala,p.bulan_awal,p.ipi_saat_daftar,p.tunggu_hasil,p.syarat,p.aktif from public.paket_biaya_pmb p join public.program_studi ps on ps.kode=p.kode_prodi where p.konfigurasi_id=sumber;
 end if;
 return new;
end $$;
