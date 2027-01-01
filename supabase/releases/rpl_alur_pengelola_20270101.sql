-- Perubahan khusus alur RPL. Pendaftaran Non-RPL dan KIP tidak diubah.
alter table public.pengguna drop constraint pengguna_peran_check;
alter table public.pengguna add constraint pengguna_peran_check
  check (peran in ('admin','operator','calon','kaprodi','pengelola_rpl'));

alter table pmb_private.rpl_pengajuan drop constraint rpl_pengajuan_status_check;
alter table pmb_private.rpl_pengajuan add constraint rpl_pengajuan_status_check
  check (status in ('draf','validasi_biaya_pendaftaran','menunggu_berkas',
   'verifikasi_berkas','revisi_berkas','menunggu_pengelola','asesmen',
   'hasil_kaprodi','menunggu_tanggapan','peninjauan','disetujui',
   'tagihan_registrasi','lunas','nim_terbit'));
alter table pmb_private.rpl_pengajuan
  add column awal_diperiksa_oleh uuid references public.pengguna(id),
  add column awal_diperiksa_pada timestamptz;

-- Pengajuan yang sudah dibuka calon masuk antrean pemeriksaan awal Admin.
update pmb_private.rpl_pengajuan set status='validasi_biaya_pendaftaran' where status='draf';

create or replace function public.rpl_siapkan_pengajuan(p_pendaftaran uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare p public.pendaftaran%rowtype; hasil uuid;
begin
 if not public.admin_pmb() then raise exception 'Hanya Admin PMB yang dapat membuka pemeriksaan RPL.'; end if;
 select * into p from public.pendaftaran where id=p_pendaftaran;
 if not found or p.paket_biaya_id is null or not exists(select 1 from public.paket_biaya_pmb b
  where b.id=p.paket_biaya_id and b.jalur='rpl' and b.kode_prodi=p.kode_prodi)
  then raise exception 'Pendaftaran bukan jalur RPL.'; end if;
 insert into pmb_private.rpl_pengajuan(pendaftaran_id,pengguna_id,kode_prodi,status)
 values(p.id,p.pengguna_id,p.kode_prodi,'validasi_biaya_pendaftaran')
 on conflict(pendaftaran_id) do nothing returning id into hasil;
 if hasil is not null then
  insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan)
  values(hasil,auth.uid(),'siapkan_pengajuan');
 else
  select id into hasil from pmb_private.rpl_pengajuan where pendaftaran_id=p.id;
 end if;
 return hasil;
end $$;
revoke all on function public.rpl_siapkan_pengajuan(uuid) from public,anon;
grant execute on function public.rpl_siapkan_pengajuan(uuid) to authenticated;

do $$
declare kode text; baru text;
begin
 select pg_get_functiondef('public.rpl_mulai_pengajuan(uuid)'::regprocedure) into kode;
 baru:=replace(kode,'values(v_p.id,v_aktor,v_p.kode_prodi)','values(v_p.id,v_aktor,v_p.kode_prodi,''validasi_biaya_pendaftaran'')');
 baru:=replace(baru,'insert into pmb_private.rpl_pengajuan(pendaftaran_id,pengguna_id,kode_prodi)',
  'insert into pmb_private.rpl_pengajuan(pendaftaran_id,pengguna_id,kode_prodi,status)');
 if baru=kode then raise exception 'Pembuatan pengajuan RPL berubah'; end if;
 execute baru;

 select pg_get_functiondef('public.rpl_simpan_biodata(uuid,jsonb)'::regprocedure) into kode;
 baru:=replace(kode,$teks$('draf','revisi_berkas')$teks$,$teks$('menunggu_berkas','revisi_berkas')$teks$);
 if baru=kode then raise exception 'Aturan biodata RPL berubah'; end if;
 execute baru;

 select pg_get_functiondef('public.rpl_lanjut_tahap(uuid,text,text)'::regprocedure) into kode;
 baru:=replace(kode,'v_status:=''asesmen'';','v_status:=''menunggu_pengelola'';');
 baru:=replace(baru,$teks$p_tindakan='validasi_biaya'$teks$,$teks$false and p_tindakan='validasi_biaya'$teks$);
 baru:=replace(baru,$teks$p_tindakan='teruskan_asesmen' and v_j.status='verifikasi_berkas' and public.petugas_pmb()$teks$,
  $teks$p_tindakan='teruskan_asesmen' and v_j.status='verifikasi_berkas' and public.admin_pmb()$teks$);
 baru:=replace(baru,$teks$p_tindakan='minta_perbaikan' and v_j.status='verifikasi_berkas' and public.petugas_pmb()$teks$,
  $teks$p_tindakan='minta_perbaikan' and v_j.status='verifikasi_berkas' and public.admin_pmb()$teks$);
 baru:=replace(baru,$teks$p_tindakan='teruskan_peninjauan' and v_j.status='peninjauan' and public.petugas_pmb()$teks$,
  $teks$p_tindakan='teruskan_peninjauan' and v_j.status='peninjauan' and public.admin_pmb()$teks$);
 if baru=kode then raise exception 'Serah terima RPL berubah'; end if;
 execute baru;
end $$;

-- Pengelola melihat antreannya; Kaprodi baru melihat pengajuan setelah diserahkan.
do $$
declare nama text; kode text; baru text;
begin
 foreach nama in array array['rpl_daftar_pengajuan','rpl_detail_pengajuan','rpl_akses_berkas','rpl_ringkasan_pengajuan'] loop
  select pg_get_functiondef(p.oid) into kode from pg_proc p join pg_namespace n on n.oid=p.pronamespace
  where n.nspname='public' and p.proname=nama;
  if kode is null then raise exception 'Fungsi % tidak tersedia',nama; end if;
  baru:=regexp_replace(kode,'or \(u\.peran[[:space:]]*=[[:space:]]*''kaprodi''',
   'or (u.peran=''pengelola_rpl'' and j.status=''menunggu_pengelola'') or (u.peran=''kaprodi'' and j.status not in (''draf'',''validasi_biaya_pendaftaran'',''menunggu_berkas'',''verifikasi_berkas'',''revisi_berkas'',''menunggu_pengelola'')','g');
  if baru=kode then raise exception 'Pola akses fungsi % berubah',nama; end if;
  execute baru;
 end loop;
end $$;

-- Calon baru dapat mengunggah setelah Admin membuka tahap berkas.
-- Kelengkapan dan keterbacaan awal diperiksa Admin sebelum tombol validasi.
create or replace function public.rpl_berkas_awal_pmb(p_pengajuan uuid)
returns table(id uuid,jenis text,nama text) language sql stable security definer set search_path='' as $$
 select b.id,b.jenis,b.nama_asli
 from pmb_private.rpl_pengajuan j
 join public.berkas_pendaftaran b on b.pendaftaran_id=j.pendaftaran_id
 where j.id=p_pengajuan and public.admin_pmb()
 order by b.jenis,b.diunggah_pada desc;
$$;
revoke all on function public.rpl_berkas_awal_pmb(uuid) from public,anon;
grant execute on function public.rpl_berkas_awal_pmb(uuid) to authenticated;

create or replace function public.rpl_validasi_awal(p_pengajuan uuid,p_catatan text)
returns void language plpgsql security definer set search_path='' as $$
declare j pmb_private.rpl_pengajuan%rowtype;
begin
 if not public.admin_pmb() then raise exception 'Hanya Admin dapat memeriksa syarat awal RPL.'; end if;
 select * into j from pmb_private.rpl_pengajuan where id=p_pengajuan and status='validasi_biaya_pendaftaran' for update;
 if not found then raise exception 'Pengajuan belum dalam pemeriksaan awal.'; end if;
 if not exists(select 1 from public.tagihan where pendaftaran_id=j.pendaftaran_id and jenis='pendaftaran' and aktif and status='lunas')
  then raise exception 'Pembayaran pendaftaran belum lunas.'; end if;
 if not exists(select 1 from public.berkas_pendaftaran where pendaftaran_id=j.pendaftaran_id)
  then raise exception 'Syarat awal pendaftaran belum diunggah.'; end if;
 update pmb_private.rpl_pengajuan set status='menunggu_berkas',
  awal_diperiksa_oleh=auth.uid(),awal_diperiksa_pada=now() where id=j.id;
 insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan,detail)
 values(j.id,auth.uid(),'validasi_awal',jsonb_build_object('catatan',p_catatan,'dari',j.status,'ke','menunggu_berkas'));
end $$;
revoke all on function public.rpl_validasi_awal(uuid,text) from public,anon;
grant execute on function public.rpl_validasi_awal(uuid,text) to authenticated;

-- Hak Pengelola RPL disiapkan terpisah dari hak Admin PMB.
create or replace function public.rpl_tetapkan_pengelola(p_pengguna uuid,p_alasan text)
returns void language plpgsql security definer set search_path='' as $$
declare u public.pengguna%rowtype;
begin
 if not public.admin_pmb() then raise exception 'Hanya Admin PMB yang dapat menetapkan Pengelola RPL.'; end if;
 if length(btrim(coalesce(p_alasan,'')))<5 then raise exception 'Alasan wajib diisi.'; end if;
 select * into u from public.pengguna where id=p_pengguna for update;
 if not found or not u.aktif or u.peran='admin' or exists(select 1 from public.pendaftaran where pengguna_id=p_pengguna)
  then raise exception 'Akun tidak dapat ditetapkan sebagai Pengelola RPL.'; end if;
 update public.pengguna set peran='pengelola_rpl' where id=p_pengguna;
 insert into public.riwayat_akses_pengguna(pengguna_id,admin_id,peran_lama,peran_baru,aktif_lama,aktif_baru,alasan)
 values(p_pengguna,auth.uid(),u.peran,'pengelola_rpl',u.aktif,true,btrim(p_alasan));
end $$;
revoke all on function public.rpl_tetapkan_pengelola(uuid,text) from public,anon;
grant execute on function public.rpl_tetapkan_pengelola(uuid,text) to authenticated;

create or replace function public.rpl_teruskan_kaprodi(p_pengajuan uuid)
returns void language plpgsql security definer set search_path='' as $$
declare j pmb_private.rpl_pengajuan%rowtype;
begin
 if not exists(select 1 from public.pengguna where id=auth.uid() and peran='pengelola_rpl' and aktif)
  then raise exception 'Hanya Pengelola RPL yang dapat meneruskan ke Kaprodi.'; end if;
 select * into j from pmb_private.rpl_pengajuan where id=p_pengajuan and status='menunggu_pengelola' for update;
 if not found then raise exception 'Pengajuan belum diserahkan Admin.'; end if;
 if not exists(select 1 from pmb_private.rpl_akses_prodi a join public.pengguna u on u.id=a.pengguna_id
  where a.kode_prodi=j.kode_prodi and a.aktif and u.peran='kaprodi' and u.aktif)
  then raise exception 'Belum ada Kaprodi aktif untuk prodi ini.'; end if;
 update pmb_private.rpl_pengajuan set status='asesmen' where id=j.id;
 insert into pmb_private.rpl_riwayat(pengajuan_id,pengguna_id,tindakan,detail)
 values(j.id,auth.uid(),'teruskan_kaprodi',jsonb_build_object('dari',j.status,'ke','asesmen'));
end $$;
revoke all on function public.rpl_teruskan_kaprodi(uuid) from public,anon;
grant execute on function public.rpl_teruskan_kaprodi(uuid) to authenticated;

