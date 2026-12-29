alter table pmb_private.kip_seleksi_pmb add column jenis_kip text check(jenis_kip in ('reguler','aspirasi'));

create or replace function public.antrean_kip_pmb(p_tahun integer,p_cari text default '',p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.admin_pmb() then raise exception 'Antrean KIP hanya untuk Admin aktif'; end if;
 return coalesce((
  select jsonb_agg(to_jsonb(q) order by q.nomor desc,q.id) from (
   select c.id,c.nomor,c.nama,c.nik,s.jenis_kip,c.kode_prodi,c.kode_prodi_2,k.nomor_kip,k.desil,k.prodi_1,k.prodi_2,
    c.mundur_pada is not null as pmb_mundur,c.hasil_pembiayaan='menunggu' and c.status in ('dikirim','diperiksa') as bisa_dicalonkan,
    s.nilai_tpa,s.jadwal_wawancara,coalesce(s.hasil_wawancara,'belum') as hasil_wawancara,s.catatan,
    s.prodi_dicalonkan,s.dicalonkan_pada,s.mundur_pada,s.revisi,
    case when k.nik is null then 'belum' when
      (select count(*) from pmb_private.kip_calon_terdaftar d where d.tahun=c.tahun and d.nik=c.nik and d.mundur_pada is null)>1
     then 'periksa' else 'cocok' end as status_portal
   from pmb_private.kip_calon_terdaftar c
   left join pmb_private.kip_portal_pmb k on (k.tahun,k.nik)=(c.tahun,c.nik)
   left join pmb_private.kip_seleksi_pmb s on s.pendaftaran_id=c.id
   where c.tahun=p_tahun and strpos(lower(c.nomor||' '||c.nama||' '||coalesce(c.nik,'')||' '||coalesce(k.nomor_kip,'')),lower(left(btrim(coalesce(p_cari,'')),100)))>0
   order by c.nomor desc,c.id limit 21 offset greatest(0,coalesce(p_offset,0))
  ) q
 ),'[]'::jsonb);
end $$;


-- Simpan jenis dan penilaian dalam satu transaksi dengan pemeriksaan revisi yang sama.
create function public.simpan_penilaian_kip_pmb(p_id uuid,p_revisi uuid,p_nilai numeric,p_jadwal timestamptz,
 p_hasil text,p_catatan text,p_jenis text,p_prodi text default null,p_mundur boolean default false)
returns uuid language plpgsql security definer set search_path='' as $$
declare revisi_baru uuid;
begin
 if not public.admin_pmb() then raise exception 'Hanya Admin aktif'; end if;
 if p_jenis is not null and p_jenis not in ('reguler','aspirasi') then raise exception 'Jenis KIP tidak valid'; end if;
 revisi_baru:=public.simpan_seleksi_kip_pmb(p_id,p_revisi,p_nilai,p_jadwal,p_hasil,p_catatan,p_prodi,p_mundur);
 update pmb_private.kip_seleksi_pmb set jenis_kip=p_jenis where pendaftaran_id=p_id and revisi=revisi_baru;
 return revisi_baru;
end $$;
revoke all on function public.simpan_penilaian_kip_pmb(uuid,uuid,numeric,timestamptz,text,text,text,text,boolean) from public,anon;
grant execute on function public.simpan_penilaian_kip_pmb(uuid,uuid,numeric,timestamptz,text,text,text,text,boolean) to authenticated;

CREATE OR REPLACE FUNCTION pmb_private.kirim_pendaftaran_paket(p_calon uuid, p_admin uuid, p_paket uuid, p_nama text, p_telepon text, p_sekolah text, p_harga jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare s public.paket_biaya_pmb%rowtype;v uuid;q jsonb;k public.konfigurasi_pmb%rowtype;
begin
 if not pmb_private.calon_aktif(p_calon) then raise exception 'Hanya calon aktif'; end if;
 if length(trim(p_nama))<3 or length(trim(p_telepon))<8 or length(trim(p_sekolah))<2 then raise exception 'Lengkapi biodata'; end if;
 select * into s from public.paket_biaya_pmb where id=p_paket and aktif for share;
 if not found then raise exception 'Paket tidak tersedia'; end if;
 select * into k from public.konfigurasi_pmb where id=s.konfigurasi_id and status='terbit' and (now() at time zone 'Asia/Jakarta')::date between mulai and selesai for share;
 if not found then raise exception 'Periode tidak aktif'; end if;
 q:=public.hitung_paket_biaya_pmb(p_paket,null);
 if q is null or q is distinct from p_harga then raise exception 'Biaya atau gelombang berubah. Muat ulang'; end if;
 v:=gen_random_uuid();
 insert into public.pendaftaran(id,pengguna_id,konfigurasi_id,kode_prodi,nomor,nama,telepon,asal_sekolah,dasar_seleksi,cara_kuliah,rincian_biaya,gelombang_id,paket_biaya_id,hasil_pembiayaan)
 values(v,p_calon,s.konfigurasi_id,s.kode_prodi,'UTDI-'||upper(substr(replace(v::text,'-',''),1,12)),trim(p_nama),trim(p_telepon),trim(p_sekolah),case when s.jalur='rpl' then 'asesmen_rpl' else 'paket_khusus' end,s.cara_kuliah,q,(q->>'gelombang_id')::uuid,s.id,case when s.tunggu_hasil then 'menunggu' else s.hasil end);
 if s.biaya_daftar>0 and (not s.tunggu_hasil or s.kelompok='kip') then
  insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian,pembayar) values(v,'pendaftaran',s.biaya_daftar,now()+interval '7 days',jsonb_build_array(jsonb_build_object('kode','pendaftaran','nominal',s.biaya_daftar)),s.pembayar);
 end if;
 if s.ipi>0 then s.kemahasiswaan:=0; end if;
 if s.ipi_saat_daftar and s.ipi>0 then
  insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian,pembayar) values(v,'ipi',s.ipi+s.kemahasiswaan,now()+interval '7 days',jsonb_build_array(jsonb_build_object('kode','ipi','nama','IPI','nominal',s.ipi)) ||
   case when s.kemahasiswaan>0 then jsonb_build_array(jsonb_build_object('kode','kemahasiswaan','nama','Dana kemahasiswaan','nominal',s.kemahasiswaan)) else '[]'::jsonb end,s.pembayar);
 end if;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,petugas_id) values(v,'dikirim',coalesce(p_admin,p_calon));
 return v;
end $function$
;

CREATE OR REPLACE FUNCTION public.tetapkan_hasil_paket(p_pendaftaran uuid, p_hasil text, p_paket_tujuan uuid, p_catatan text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare p public.pendaftaran%rowtype;asal public.paket_biaya_pmb%rowtype;tujuan public.paket_biaya_pmb%rowtype;h jsonb;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 if p_hasil not in ('lolos','tidak_lolos') or length(trim(coalesce(p_catatan,'')))<5 then raise exception 'Hasil dan catatan diperlukan'; end if;
 select * into p from public.pendaftaran where id=p_pendaftaran for update;
 if not found or p.hasil_pembiayaan<>'menunggu' then raise exception 'Pendaftaran tidak menunggu hasil'; end if;
 select * into asal from public.paket_biaya_pmb where id=p.paket_biaya_id;
 if p.mundur_pada is not null or p.status='ditolak' or p.rincian_biaya ? 'verifikasi_tarif_kip' then raise exception 'Keputusan awal sudah ditutup'; end if;
 if asal.kelompok='kip' and p_hasil='tidak_lolos' then
  if exists (select 1 from public.tagihan_aktif_pmb where pendaftaran_id=p.id and jenis='kuliah_pertama') then raise exception 'Periksa tagihan yang sudah terbit'; end if;
  update public.pendaftaran set rincian_biaya=rincian_biaya||jsonb_build_object('verifikasi_tarif_kip','menunggu') where id=p.id;
  insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p.id,p.status,'KIP tidak lolos. Menunggu verifikasi tarif oleh admin. '||trim(p_catatan),auth.uid());
  return;
 end if;
 select * into tujuan from public.paket_biaya_pmb where id=p_paket_tujuan and aktif and konfigurasi_id=p.konfigurasi_id and kode_prodi=p.kode_prodi and program=asal.program and hasil=p_hasil and kelompok=asal.kelompok and kelas=asal.kelas and (gelombang_id is null or gelombang_id=p.gelombang_id);
 if not found then raise exception 'Paket hasil tidak cocok'; end if;
 if exists(select 1 from public.tagihan_aktif_pmb where pendaftaran_id=p.id and jenis='kuliah_pertama') then raise exception 'Tagihan kuliah sudah dibuat; perlu penyesuaian Keuangan'; end if;
 h:=public.hitung_paket_biaya_pmb(tujuan.id,p.sks_anvullen);
 if h is null then raise exception 'Paket hasil tidak aktif'; end if;
 if asal.kelompok='kip' then h:=h||jsonb_build_object('biaya_daftar',p.rincian_biaya->'biaya_daftar'); end if;
 update public.pendaftaran set paket_biaya_id=tujuan.id,hasil_pembiayaan=p_hasil,rincian_biaya=h where id=p.id;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id) values(p.id,p.status,'Hasil '||asal.program||': '||p_hasil||'. '||trim(p_catatan),auth.uid());
 if p.status='diterima' then perform public.terbitkan_tagihan_awal_paket(p.id); end if;
end $function$;

notify pgrst, 'reload schema';
