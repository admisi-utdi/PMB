-- DRAF: A1 berdasarkan kasus, A2 berdasarkan dasar transfer, A3-A16 dapat diwajibkan Admisi.
begin;
insert into pmb_private.rpl_jenis_dokumen_asesmen(kode,nama,wajib,aktif) values
 ('a1_ijazah','A1 Ijazah',false,true),
 ('a1_pindah','A1 Surat pindah',false,true),
 ('a1_pengunduran_diri','A1 Surat pengunduran diri',false,true),
 ('a2','A2 Transkrip mata kuliah asal',false,true),
 ('a3','A3 Riwayat pekerjaan dan rincian tugas',false,true),
 ('a4','A4 Sertifikat kompetensi',false,true),
 ('a5','A5 Lisensi atau sertifikat pengoperasian',false,true),
 ('a6','A6 Foto dan deskripsi pekerjaan',false,true),
 ('a7','A7 Buku harian',false,true),
 ('a8','A8 Lembar tugas perusahaan',false,true),
 ('a9','A9 Dokumen analisis atau perancangan pekerjaan',false,true),
 ('a10','A10 Logbook',false,true),
 ('a11','A11 Catatan pelatihan kerja',false,true),
 ('a12','A12 Keanggotaan asosiasi profesi',false,true),
 ('a13','A13 Referensi pemberi kerja atau supervisor',false,true),
 ('a14','A14 Penghargaan industri',false,true),
 ('a15','A15 Penilaian kinerja',false,true),
 ('a16','A16 Dokumen relevan lain',false,true),
 ('bukti_tambahan','Bukti tambahan peninjauan',false,true);
update pmb_private.rpl_jenis_dokumen_asesmen
 set format_berkas=array['application/pdf','image/jpeg','image/png']::text[]
 where kode ~ '^a([3-9]|1[0-6])$' or kode='bukti_tambahan';

create function public.rpl_daftar_syarat_berkas() returns table(kode text,nama text,wajib boolean,aktif boolean,format_berkas text[])
language sql stable security definer set search_path='' as $$
 select d.kode,d.nama,d.wajib,d.aktif,d.format_berkas from pmb_private.rpl_jenis_dokumen_asesmen d
 where d.kode ~ '^(a1_|a([2-9]|1[0-6])$|bukti_tambahan$)'
 and exists(select 1 from public.pengguna u where u.id=auth.uid() and u.aktif)
 and (exists(select 1 from pmb_private.rpl_pengaturan where aktif) or public.admin_pmb())
 order by d.kode;
$$;
revoke all on function public.rpl_daftar_syarat_berkas() from public,anon;
grant execute on function public.rpl_daftar_syarat_berkas() to authenticated;

create function public.rpl_atur_syarat_berkas(p_kode text,p_wajib boolean,p_aktif boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not public.admin_pmb() then raise exception 'Hanya admin PMB.'; end if;
 if p_kode !~ '^a([3-9]|1[0-6])$' or p_wajib is null or p_aktif is null or (p_wajib and not p_aktif)
  then raise exception 'Aturan dokumen tidak valid.'; end if;
 update pmb_private.rpl_jenis_dokumen_asesmen set wajib=p_wajib,aktif=p_aktif where kode=p_kode;
 if not found then raise exception 'Jenis dokumen tidak ditemukan.'; end if;
end $$;
revoke all on function public.rpl_atur_syarat_berkas(text,boolean,boolean) from public,anon;
grant execute on function public.rpl_atur_syarat_berkas(text,boolean,boolean) to authenticated;
commit;
