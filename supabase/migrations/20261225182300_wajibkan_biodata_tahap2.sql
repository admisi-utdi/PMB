-- Pendaftar hanya dapat mengirim melalui RPC Tahap 2 yang memvalidasi biodata.
-- Fungsi lama tetap ada untuk dipanggil secara internal oleh fungsi SECURITY DEFINER.
revoke execute on function public.kirim_pendaftaran(uuid,text,text,text,text,text,text,jsonb) from public,anon,authenticated;
revoke execute on function public.kirim_pendaftaran_awal(jsonb,jsonb) from public,anon,authenticated;
revoke execute on function public.kirim_pendaftaran_dengan_klaim(uuid,text,text,text,text,text,text,jsonb,boolean,text) from public,anon,authenticated;
revoke execute on function public.kirim_pendaftaran_paket(uuid,text,text,text,jsonb) from public,anon,authenticated;
revoke execute on function public.kirim_pendaftaran_dinamis(jsonb,jsonb) from public,anon,authenticated;
