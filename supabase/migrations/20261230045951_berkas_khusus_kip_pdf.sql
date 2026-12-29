-- Tahap 4 khusus untuk berkas setelah pencalonan KIP. Aturan unggah dan
-- penyimpanan Drive/Storage membaca format dari persyaratan versi pencalonan.
create function pmb_private.format_pdf_pencalonan_kip() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
 new.format_berkas := array['application/pdf'];
 return new;
end $$;
revoke all on function pmb_private.format_pdf_pencalonan_kip() from public,anon,authenticated;

-- Berlaku untuk persyaratan bawaan, salinan rancangan, dan koreksi Admin.
create trigger format_pdf_pencalonan_kip
 before insert or update of tahap,format_berkas on public.persyaratan_pmb
 for each row when (new.tahap=4)
 execute function pmb_private.format_pdf_pencalonan_kip();

update public.persyaratan_pmb
 set format_berkas=array['application/pdf']
 where tahap=4 and format_berkas is distinct from array['application/pdf'];
