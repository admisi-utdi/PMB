create or replace function public.batas_tagihan_pertama_pmb(p_konfigurasi uuid,p_diterima timestamptz,p_bulanan boolean) returns timestamptz language plpgsql stable security definer set search_path='' as $$
declare batas date;akhir_gelombang timestamptz;mulai_bayar timestamptz;
begin
 if not coalesce(p_bulanan,false) then return p_diterima+interval '30 days'; end if;
 select selesai into batas from public.konfigurasi_pmb where id=p_konfigurasi;
 if batas is null then raise exception 'Batas pendaftaran belum ditetapkan'; end if;
 select max(selesai) into akhir_gelombang from public.gelombang_pmb where konfigurasi_id=p_konfigurasi and aktif;
 mulai_bayar:=make_timestamptz(extract(year from batas)::int,8,1,0,0,0,'Asia/Jakarta');
 return greatest(mulai_bayar,least(p_diterima+interval '30 days',coalesce(akhir_gelombang,((batas+1)::timestamp at time zone 'Asia/Jakarta'))-interval '1 second'));
end $$;
