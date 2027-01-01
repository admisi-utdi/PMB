-- DRAF: tagihan RPL harus berasal dari hasil yang disetujui dan paket PMB periode/prodi terkait.
begin;
create function public.rpl_terbitkan_tagihan(p_pengajuan uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare v_j pmb_private.rpl_pengajuan%rowtype; v_a pmb_private.rpl_asesmen%rowtype;
 v_p public.pendaftaran%rowtype; v_b public.paket_biaya_pmb%rowtype; v_biaya jsonb;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas PMB.'; end if;
 if not exists(select 1 from pmb_private.rpl_pengaturan where aktif) then raise exception 'RPL belum aktif.'; end if;
 select * into v_j from pmb_private.rpl_pengajuan where id=p_pengajuan for update;
 if not found or v_j.status<>'disetujui' then raise exception 'Persetujuan hasil belum tersedia.'; end if;
 select * into v_a from pmb_private.rpl_asesmen where pengajuan_id=v_j.id and status='disetujui' for update;
 if not found or not exists(select 1 from pmb_private.rpl_tanggapan_hasil
  where asesmen_id=v_a.id and keputusan='setuju' and pengguna_id=v_j.pengguna_id) then
  raise exception 'Versi hasil belum disetujui calon.'; end if;
 select * into v_p from public.pendaftaran where id=v_j.pendaftaran_id for update;
 select * into v_b from public.paket_biaya_pmb where id=v_p.paket_biaya_id;
 if not found or v_p.kode_prodi<>v_j.kode_prodi or v_b.kode_prodi<>v_j.kode_prodi or
  v_b.jalur<>'rpl' or v_b.anvullen_per_sks is distinct from v_a.tarif_per_sks or
  v_p.status not in ('dikirim','diperiksa') then
  raise exception 'Paket, tarif, prodi, atau status PMB berubah. Tinjau ulang sebelum menagih.'; end if;
 if not exists(select 1 from public.tagihan where pendaftaran_id=v_p.id and jenis='pendaftaran' and aktif and status='lunas')
  then raise exception 'Biaya pendaftaran belum lunas.'; end if;
 v_biaya:=public.hitung_paket_biaya_pmb(v_b.id,v_a.sisa_sks);
 if (v_biaya->>'anvullen_per_sks')::integer is distinct from v_a.tarif_per_sks or
  (v_biaya->>'sks_anvullen')::integer is distinct from v_a.sisa_sks or
  coalesce((v_biaya->>'menunggu_asesmen')::boolean,true) then
  raise exception 'Perhitungan biaya paket tidak cocok dengan hasil asesmen.'; end if;
 update public.pendaftaran set sks_anvullen=v_a.sisa_sks,rincian_biaya=v_biaya where id=v_p.id;
 perform public.proses_pendaftaran(v_p.id,'diterima','RPL: hasil asesmen versi '||v_a.versi||' disetujui calon.');
 if not exists(select 1 from public.tagihan where pendaftaran_id=v_p.id and jenis='kuliah_pertama' and aktif)
  and coalesce((v_biaya->>'tagihan_pertama')::bigint,-1)<>0 then
  raise exception 'Tagihan registrasi PMB tidak terbit.'; end if;
 update pmb_private.rpl_pengajuan set status='tagihan_registrasi' where id=v_j.id;
 insert into pmb_private.rpl_riwayat(pengajuan_id,asesmen_id,pengguna_id,tindakan,detail)
 values(v_j.id,v_a.id,auth.uid(),'terbitkan_tagihan',jsonb_build_object('versi',v_a.versi,
  'sks_diakui',v_a.sks_diakui,'sisa_sks',v_a.sisa_sks,'tarif_per_sks',v_a.tarif_per_sks));
 return jsonb_build_object('pendaftaranId',v_p.id,'asesmenId',v_a.id,'sisaSks',v_a.sisa_sks,
  'tarifPerSks',v_a.tarif_per_sks,'rincian',v_biaya);
end $$;
revoke all on function public.rpl_terbitkan_tagihan(uuid) from public,anon;
grant execute on function public.rpl_terbitkan_tagihan(uuid) to authenticated;

create function public.rpl_sinkron_registrasi(p_pengajuan uuid) returns text
language plpgsql security definer set search_path='' as $$
declare v_j pmb_private.rpl_pengajuan%rowtype; v_bayar boolean; v_nim boolean; v_baru text;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas PMB.'; end if;
 select * into v_j from pmb_private.rpl_pengajuan where id=p_pengajuan for update;
 if not found or v_j.status not in ('tagihan_registrasi','lunas') then raise exception 'Tahap registrasi tidak tersedia.'; end if;
 select exists(select 1 from public.tagihan where pendaftaran_id=v_j.pendaftaran_id and jenis='kuliah_pertama' and aktif and status='lunas') into v_bayar;
 if not v_bayar then
  select p.status='diterima' and (p.rincian_biaya->>'tagihan_pertama')::bigint=0 and
   not exists(select 1 from public.tagihan t where t.pendaftaran_id=p.id and t.jenis='kuliah_pertama' and t.aktif)
   into v_bayar from public.pendaftaran p where p.id=v_j.pendaftaran_id;
 end if;
 if v_bayar is distinct from true then raise exception 'Tagihan registrasi belum lunas.'; end if;
 select exists(select 1 from public.penerbitan_nim_pmb where pendaftaran_id=v_j.pendaftaran_id
  and status_nim='berlaku' and diterbitkan_pada is not null) into v_nim;
 v_baru:=case when v_nim then 'nim_terbit' else 'lunas' end;
 if v_j.status=v_baru then return v_baru; end if;
 update pmb_private.rpl_pengajuan set status=v_baru where id=v_j.id;
 insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan,detail)
 values(v_j.id,auth.uid(),'sinkron_registrasi',jsonb_build_object('dari',v_j.status,'ke',v_baru));
 return v_baru;
end $$;
revoke all on function public.rpl_sinkron_registrasi(uuid) from public,anon;
grant execute on function public.rpl_sinkron_registrasi(uuid) to authenticated;

create function public.rpl_tetapkan_kurikulum(p_pengajuan uuid,p_kurikulum uuid) returns void
language plpgsql security definer set search_path='' as $$
declare v_j pmb_private.rpl_pengajuan%rowtype;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas PMB.'; end if;
 select * into v_j from pmb_private.rpl_pengajuan where id=p_pengajuan for update;
 if not found or v_j.status not in ('menunggu_berkas','verifikasi_berkas','revisi_berkas') or
  not exists(select 1 from pmb_private.rpl_kurikulum where id=p_kurikulum and kode_prodi=v_j.kode_prodi and status='terbit')
  then raise exception 'Kurikulum terbit untuk prodi ini tidak tersedia.'; end if;
 update pmb_private.rpl_pengajuan set kurikulum_id=p_kurikulum where id=p_pengajuan;
 insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan,detail)
 values(p_pengajuan,auth.uid(),'tetapkan_kurikulum',jsonb_build_object('kurikulum_id',p_kurikulum));
end $$;
revoke all on function public.rpl_tetapkan_kurikulum(uuid,uuid) from public,anon;
grant execute on function public.rpl_tetapkan_kurikulum(uuid,uuid) to authenticated;

create function public.rpl_daftar_kurikulum(p_prodi text) returns table(id uuid,nama_versi text,sks_dasar integer)
language sql stable security definer set search_path='' as $$
 select k.id,k.nama_versi,k.sks_dasar from pmb_private.rpl_kurikulum k
 where k.kode_prodi=p_prodi and k.status='terbit' and exists(select 1 from pmb_private.rpl_pengaturan where aktif)
 and exists(select 1 from public.pengguna u where u.id=auth.uid() and u.aktif and
  (u.peran in ('admin','operator') and public.petugas_pmb() or
   u.peran='kaprodi' and auth.jwt()->>'aal'='aal2' and exists(select 1 from pmb_private.rpl_akses_prodi a
    where a.pengguna_id=u.id and a.kode_prodi=p_prodi and a.aktif)));
$$;
revoke all on function public.rpl_daftar_kurikulum(text) from public,anon;
grant execute on function public.rpl_daftar_kurikulum(text) to authenticated;

create function public.rpl_buat_kurikulum(p_prodi text,p_nama text,p_sks_dasar integer,p_sumber text)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin PMB.'; end if;
 if nullif(btrim(coalesce(p_nama,'')),'') is null or nullif(btrim(coalesce(p_sumber,'')),'') is null or
  p_sks_dasar not between 1 and 400 or not exists(select 1 from public.program_studi where kode=p_prodi)
  then raise exception 'Prodi, nama, sumber, atau SKS kurikulum tidak valid.'; end if;
 insert into pmb_private.rpl_kurikulum(kode_prodi,nama_versi,sks_dasar,sumber)
 values(p_prodi,btrim(p_nama),p_sks_dasar,btrim(p_sumber)) returning id into v_id;
 return v_id;
end $$;
revoke all on function public.rpl_buat_kurikulum(text,text,integer,text) from public,anon;
grant execute on function public.rpl_buat_kurikulum(text,text,integer,text) to authenticated;

create function public.rpl_simpan_mata_kuliah(p_kurikulum uuid,p_kode text,p_nama text,p_sks integer,
 p_semester integer,p_sifat text default 'wajib') returns uuid
language plpgsql security definer set search_path='' as $$
declare v_id uuid;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin PMB.'; end if;
 if not exists(select 1 from pmb_private.rpl_kurikulum where id=p_kurikulum and status='rancangan') or
  p_kode !~ '^[A-Z0-9_-]{2,24}$' or nullif(btrim(coalesce(p_nama,'')),'') is null or
  p_sks not between 1 and 12 or p_semester not between 1 and 16 or p_sifat not in ('wajib','pilihan')
  then raise exception 'Mata kuliah atau kurikulum rancangan tidak valid.'; end if;
 insert into pmb_private.rpl_mata_kuliah(kurikulum_id,kode,nama,sks,semester,sifat)
 values(p_kurikulum,p_kode,btrim(p_nama),p_sks,p_semester,p_sifat)
 on conflict (kurikulum_id,kode) do update set nama=excluded.nama,sks=excluded.sks,
  semester=excluded.semester,sifat=excluded.sifat,aktif=true returning id into v_id;
 return v_id;
end $$;
revoke all on function public.rpl_simpan_mata_kuliah(uuid,text,text,integer,integer,text) from public,anon;
grant execute on function public.rpl_simpan_mata_kuliah(uuid,text,text,integer,integer,text) to authenticated;

create function public.rpl_terbitkan_kurikulum(p_kurikulum uuid) returns void
language plpgsql security definer set search_path='' as $$
declare v_k pmb_private.rpl_kurikulum%rowtype; v_sks integer;
begin
 if not public.admin_pmb() then raise exception 'Hanya admin PMB.'; end if;
 select * into v_k from pmb_private.rpl_kurikulum where id=p_kurikulum for update;
 if not found or v_k.status<>'rancangan' then raise exception 'Rancangan kurikulum tidak tersedia.'; end if;
 select coalesce(sum(sks),0) into v_sks from pmb_private.rpl_mata_kuliah where kurikulum_id=p_kurikulum and aktif;
 if v_sks<>v_k.sks_dasar then raise exception 'Jumlah SKS mata kuliah harus sama dengan SKS dasar kurikulum.'; end if;
 update pmb_private.rpl_kurikulum set status='arsip' where kode_prodi=v_k.kode_prodi and status='terbit';
 update pmb_private.rpl_kurikulum set status='terbit',terbit_pada=now() where id=p_kurikulum;
end $$;
revoke all on function public.rpl_terbitkan_kurikulum(uuid) from public,anon;
grant execute on function public.rpl_terbitkan_kurikulum(uuid) to authenticated;

create function public.rpl_katalog_kurikulum(p_prodi text) returns jsonb
language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('id',k.id,'nama',k.nama_versi,'sksDasar',k.sks_dasar,
  'status',k.status,'sumber',k.sumber,'mataKuliah',(select coalesce(jsonb_agg(jsonb_build_object(
   'id',m.id,'kode',m.kode,'nama',m.nama,'sks',m.sks,'semester',m.semester,'sifat',m.sifat)
   order by m.semester,m.kode),'[]'::jsonb) from pmb_private.rpl_mata_kuliah m
   where m.kurikulum_id=k.id and m.aktif)) order by k.dibuat_pada desc),'[]'::jsonb)
 from pmb_private.rpl_kurikulum k where k.kode_prodi=p_prodi and public.admin_pmb();
$$;
revoke all on function public.rpl_katalog_kurikulum(text) from public,anon;
grant execute on function public.rpl_katalog_kurikulum(text) to authenticated;

create function public.rpl_daftar_skala_nilai() returns table(huruf text,bobot numeric,aktif boolean)
language sql stable security definer set search_path='' as $$
 select s.huruf,s.bobot,s.aktif from pmb_private.rpl_skala_nilai s
 where exists(select 1 from public.pengguna u where u.id=auth.uid() and u.aktif
  and (u.peran in ('admin','operator') or u.peran='kaprodi' and auth.jwt()->>'aal'='aal2'))
 order by s.bobot desc,s.huruf;
$$;
revoke all on function public.rpl_daftar_skala_nilai() from public,anon;
grant execute on function public.rpl_daftar_skala_nilai() to authenticated;

create function public.rpl_simpan_skala_nilai(p_huruf text,p_bobot numeric,p_aktif boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.admin_pmb() then raise exception 'Hanya admin PMB.'; end if;
 if p_huruf !~ '^[A-Z][A-Z0-9+-]{0,3}$' or p_bobot not between 0 and 4 or p_aktif is null
  then raise exception 'Skala nilai tidak valid.'; end if;
 insert into pmb_private.rpl_skala_nilai(huruf,bobot,aktif) values(p_huruf,p_bobot,p_aktif)
 on conflict(huruf) do update set bobot=excluded.bobot,aktif=excluded.aktif;
end $$;
revoke all on function public.rpl_simpan_skala_nilai(text,numeric,boolean) from public,anon;
grant execute on function public.rpl_simpan_skala_nilai(text,numeric,boolean) to authenticated;
commit;
