-- Keputusan operator harus memakai tarif yang terkunci saat calon mendaftar,
-- sekalipun konfigurasi asal sudah menjadi arsip.
create function public.hitung_biaya_s2_dari_snapshot(p_pendaftaran uuid,p_cara text,p_kategori text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare v_p public.pendaftaran%rowtype;v_a public.aturan_biaya_s2%rowtype;v_dasar jsonb;
 v_total bigint;v_potongan bigint;v_bersih bigint;v_bulanan bigint;v_nominal bigint;
 v_awal bigint:=0;v_semester bigint:=0;v_lama integer;v_bulan_semester integer;v_i integer;
 v_jadwal jsonb:='[]';v_rincian jsonb:='[]';v_nama text;v_bulan text;
begin
 if p_cara not in ('bulanan','lunas') or p_kategori not in ('umum','alumni','alumni_terbaik') then raise exception 'Pilihan S2 tidak valid'; end if;
 select * into v_p from public.pendaftaran where id=p_pendaftaran;
 if not found or v_p.cara_bayar_s2 is null or v_p.paket_biaya_id is not null then raise exception 'Pendaftaran S2 tidak ditemukan'; end if;
 select * into v_a from public.aturan_biaya_s2 where konfigurasi_id=v_p.konfigurasi_id and kode_prodi=v_p.kode_prodi;
 if not found then raise exception 'Aturan S2 pada versi pendaftaran tidak ada'; end if;
 select bulan_semester_1 into v_bulan_semester from public.pengaturan_prodi where konfigurasi_id=v_p.konfigurasi_id and kode_prodi=v_p.kode_prodi;
 v_dasar:=v_p.rincian_biaya;
 v_total:=(v_dasar->>'total_sebelum_potongan_s2')::bigint;
 v_lama:=(v_dasar->>'lama_bulan')::integer;
 if v_total is null or v_lama is null or v_lama<1 or v_bulan_semester is null then raise exception 'Snapshot tarif S2 tidak lengkap'; end if;
 v_potongan:=case p_kategori when 'alumni' then least(v_total,v_a.potongan_alumni)
  when 'alumni_terbaik' then round(v_total*v_a.potongan_terbaik_persen/100)::bigint else 0 end;
 v_nama:=case p_kategori when 'alumni' then 'Alumni UTDI' when 'alumni_terbaik' then 'Alumni UTDI · lulusan terbaik' else 'Tanpa potongan' end;
 v_bersih:=v_total-v_potongan;v_bulanan:=floor(v_bersih::numeric/v_lama)::bigint;
 for v_i in 1..v_lama loop
  v_nominal:=case when v_i=v_lama then v_bersih-v_bulanan*(v_lama-1) else v_bulanan end;
  v_bulan:=(array['Agustus','September','Oktober','November','Desember','Januari','Februari','Maret','April','Mei','Juni','Juli'])[((v_i-1)%12)+1];
  v_jadwal:=v_jadwal||jsonb_build_array(jsonb_build_object('bulan_ke',v_i,'nama','SPP '||v_bulan,'nominal',v_nominal,'pertama',p_cara='bulanan' and v_i<=v_a.bulan_awal));
  if v_i<=v_bulan_semester then
   v_semester:=v_semester+v_nominal;
   if p_cara='bulanan' then v_rincian:=v_rincian||jsonb_build_array(jsonb_build_object('kode','bulan_'||v_i,'nama','SPP '||v_bulan,'nominal',v_nominal,'pertama',v_i<=v_a.bulan_awal)); end if;
  end if;
  if v_i<=v_a.bulan_awal then v_awal:=v_awal+v_nominal; end if;
 end loop;
 if p_cara='lunas' then
  v_awal:=v_bersih;
  v_rincian:=jsonb_build_array(jsonb_build_object('kode','s2_lunas','nama','Biaya kuliah '||v_lama||' bulan · lunas','nominal',v_bersih,'pertama',true));
 end if;
 return v_dasar||jsonb_build_object('skema_s2',true,'cara_bayar_s2',p_cara,'kategori_s2',p_kategori,
  'nama_potongan_s2',v_nama,'total_sebelum_potongan_s2',v_total,'potongan_s2',v_potongan,
  'total_setelah_potongan_s2',v_bersih,'bulanan_s2',v_bulanan,'bulan_awal_s2',v_a.bulan_awal,
  'jadwal_s2',v_jadwal,'tagihan_pertama',v_awal,'semester_1',v_semester,'proyeksi_studi',v_bersih,
  'rincian',v_rincian,'pembayaran_bulanan',p_cara='bulanan');
end $$;
revoke all on function public.hitung_biaya_s2_dari_snapshot(uuid,text,text) from public,anon,authenticated;

create or replace function public.tetapkan_kategori_biaya_s2(p_pendaftaran uuid,p_kategori text,p_cara_bayar text,p_catatan text)
returns void language plpgsql security definer set search_path='' as $$
declare v_p public.pendaftaran%rowtype;v_kutipan jsonb;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 if p_kategori not in ('umum','alumni','alumni_terbaik') or p_cara_bayar not in ('bulanan','lunas') or length(trim(coalesce(p_catatan,'')))<5 then
  raise exception 'Isi kategori, cara bayar, dan alasan keputusan'; end if;
 select * into v_p from public.pendaftaran where id=p_pendaftaran for update;
 if not found or v_p.status in ('diterima','ditolak') or v_p.paket_biaya_id is not null or
  not exists(select 1 from public.program_studi where kode=v_p.kode_prodi and jenjang='S2') then
  raise exception 'Pendaftaran S2 tidak dapat diubah'; end if;
 v_kutipan:=public.hitung_biaya_s2_dari_snapshot(p_pendaftaran,p_cara_bayar,p_kategori);
 update public.pendaftaran set kategori_biaya_s2=p_kategori,cara_bayar_s2=p_cara_bayar,
  verifikasi_biaya_s2=true,alumni_terverifikasi=(p_kategori<>'umum'),rincian_biaya=v_kutipan where id=p_pendaftaran;
 insert into public.keputusan_biaya_s2(pendaftaran_id,kategori,cara_bayar,catatan,petugas_id)
 values(p_pendaftaran,p_kategori,p_cara_bayar,trim(p_catatan),auth.uid());
end $$;
