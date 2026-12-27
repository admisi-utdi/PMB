-- Pendaftaran uji yang pernah dinyatakan diterima dapat memiliki tagihan
-- kuliah pertama saat statusnya kembali menjadi dikirim. Gunakan tagihan
-- tersebut ketika keputusan diterima dibuat ulang, tanpa membuat duplikat.
create or replace function public.proses_pendaftaran(p_id uuid,p_status text,p_catatan text)
returns void language plpgsql security definer set search_path='' as $$
declare
 r public.pendaftaran%rowtype;
 v_tagihan public.tagihan%rowtype;
 v_nominal bigint;
 v_tenggat timestamptz;
 v_rincian jsonb;
begin
 if not public.petugas_pmb() then raise exception 'Hanya petugas'; end if;
 select * into r from public.pendaftaran where id=p_id for update;
 if not found or r.status in ('diterima','ditolak') or p_status not in ('diperiksa','diterima','ditolak') then
  raise exception 'Perubahan status tidak valid';
 end if;
 if p_status='diterima' and r.paket_biaya_id is null
    and coalesce(jsonb_array_length(r.rincian_biaya->'jadwal_ipi'),0)>0
    and r.seleksi_terverifikasi is null then
  raise exception 'Verifikasi dasar potongan SPA sebelum menerima pendaftar';
 end if;
 if p_status='diterima' and r.cara_bayar_s2 is not null
    and r.verifikasi_biaya_s2 is distinct from true then
  raise exception 'Verifikasi kategori biaya S2 sebelum menerima pendaftar';
 end if;
 if p_status='diterima' and r.paket_biaya_id is not null
    and (r.rincian_biaya->>'menunggu_asesmen')::boolean then
  raise exception 'Tetapkan SKS Anvullen sebelum menerima pendaftar';
 end if;

 update public.pendaftaran set status=p_status,
  diterima_pada=case when p_status='diterima' then now() end where id=p_id;
 insert into public.riwayat_pendaftaran(pendaftaran_id,status,catatan,petugas_id)
  values(p_id,p_status,coalesce(p_catatan,''),auth.uid());

 if p_status='diterima' then
  if r.paket_biaya_id is null then
   v_nominal:=(r.rincian_biaya->>'tagihan_pertama')::bigint;
   v_tenggat:=public.batas_tagihan_pertama_pmb(
    r.konfigurasi_id,now(),(r.rincian_biaya->>'pembayaran_bulanan')::boolean);
   v_rincian:=coalesce(r.rincian_biaya->'rincian','[]'::jsonb);
   select * into v_tagihan from public.tagihan
    where pendaftaran_id=p_id and jenis='kuliah_pertama' and urutan=1 for update;
   if found then
    if v_tagihan.status<>'belum_bayar' or v_tagihan.nominal is distinct from v_nominal
       or v_tagihan.nomor_keuangan is not null then
     raise exception 'Tagihan registrasi lama perlu rekonsiliasi Keuangan sebelum calon diterima';
    end if;
    update public.tagihan set jatuh_tempo=v_tenggat,rincian=v_rincian
     where id=v_tagihan.id;
   else
    insert into public.tagihan(pendaftaran_id,jenis,nominal,jatuh_tempo,rincian)
     values(p_id,'kuliah_pertama',v_nominal,v_tenggat,v_rincian);
   end if;
  else
   perform public.terbitkan_tagihan_awal_paket(p_id);
  end if;
 end if;
end $$;
