# Akses Supabase PMB

Konektor Supabase sudah tersambung dan diuji dengan query langsung pada proyek `rxmbmnpcqvulyivkqtgi`.

Gunakan konektor `execute_sql` untuk pemeriksaan data dan `apply_migration` untuk DDL. Jangan meminta pengguna menyalin SQL manual selama konektor tersedia.

CLI lokal sebelumnya mengembalikan AccessTokenRequiredError. Login browser tidak sama dengan sesi CLI. Penyelesaian akses dilakukan melalui konektor, bukan dengan menyalin token browser atau menyimpan token ke repo.

Skema 001–004 di folder supabase/rebuild telah dijalankan pengguna secara manual. Jangan mengulang berkas tersebut. Sebelum perubahan, periksa struktur aktual. Jangan menjalankan `supabase db push` atas folder migrations lama: folder itu berisi sejarah skema yang sudah digantikan.

Tidak ada sandi, token, atau service-role key yang perlu dikirim melalui chat.
