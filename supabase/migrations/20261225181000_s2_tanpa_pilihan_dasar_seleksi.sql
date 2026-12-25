-- S2 tidak meminta pilihan Rapor/UTBK/TKA dari calon. Nilai internal hanya
-- memenuhi kolom lama yang belum boleh kosong; bukan pilihan pada formulir.
create or replace function public.kirim_pendaftaran(
 p_konfigurasi uuid,p_prodi text,p_seleksi text,p_kuliah text,
 p_nama text,p_telepon text,p_sekolah text,p_harga jsonb
) returns uuid language plpgsql security definer set search_path='' as $$
declare v uuid;q jsonb;g uuid;v_jenjang text;v_seleksi text;
begin
 if not public.calon_pmb_aktif() then raise exception 'Masuk sebagai calon mahasiswa'; end if;
 if length(trim(p_nama))<3 or length(trim(p_telepon))<8 or length(trim(p_sekolah))<2 then
  raise exception 'Lengkapi biodata'; end if;
 perform 1 from public.konfigurasi_pmb
  where id=p_konfigurasi and status='terbit'
   and (now() at time zone 'Asia/Jakarta')::date between mulai and selesai for share;
 if not found then raise exception 'Periode pendaftaran tidak aktif'; end if;
 g:=public.gelombang_aktif_pmb(p_konfigurasi);
 if g is null then raise exception 'Belum ada gelombang aktif'; end if;
 select jenjang into v_jenjang from public.program_studi where kode=p_prodi;
 perform 1 from public.pengaturan_prodi
  where konfigurasi_id=p_konfigurasi and kode_prodi=p_prodi and dibuka
   and p_kuliah=any(cara_kuliah)
   and ((v_jenjang='S2' and p_seleksi is null)
    or (v_jenjang<>'S2' and p_seleksi=any(seleksi)));
 if not found then raise exception 'Pilihan tidak tersedia'; end if;
 v_seleksi:=case when v_jenjang='S2' then 'seleksi_s2' else p_seleksi end;
 q:=public.hitung_biaya_pmb(p_konfigurasi,p_prodi);
 if q is distinct from p_harga then raise exception 'Biaya atau gelombang berubah. Muat ulang simulasi'; end if;
 v:=gen_random_uuid();
 insert into public.pendaftaran(id,pengguna_id,konfigurasi_id,kode_prodi,nomor,nama,telepon,asal_sekolah,dasar_seleksi,cara_kuliah,rincian_biaya,gelombang_id)
 values(v,auth.uid(),p_konfigurasi,p_prodi,'UTDI-'||upper(substr(replace(v::text,'-',''),1,12)),
  trim(p_nama),trim(p_telepon),trim(p_sekolah),v_seleksi,p_kuliah,q,g);
 insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian)
 values(v,'pendaftaran',(q->>'biaya_daftar')::bigint,now()+interval '7 days',
  jsonb_build_array(jsonb_build_object('kode','pendaftaran','nominal',(q->>'biaya_daftar')::bigint)));
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,petugas_id)
 values(v,'dikirim',auth.uid());
 return v;
end $$;
