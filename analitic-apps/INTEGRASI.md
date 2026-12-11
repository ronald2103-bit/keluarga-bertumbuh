# Integrasi aplikasi ke Panel Analitik GPIB Eirene

Panel: **https://gpib-eirene.org/analitic-apps/** (login kode email, admin `adm.gpibeirene@gmail.com`).
Kode panel ada di repo `ronald2103-bit/keluarga-bertumbuh`, folder `analitic-apps/` — satu panel untuk semua aplikasi jemaat.

## Aplikasi yang sudah terdaftar (`analitic-apps/apps.php`)

| id | Aplikasi | Ikon | Status |
|---|---|---|---|
| `keluarga-bertumbuh` | Keluarga Bertumbuh | `icons/keluarga-bertumbuh.svg` | terhubung (pencatat bawaan `keluarga-bertumbuh/api/stats.php`) |
| `daniel-learning-sd` | Daniel – Smart & Faithful | `icons/daniel-learning-sd.svg` (dari `assets/logo.svg` repo Daniel) | **tinggal pasang pencatat** |

## Untuk tim/sesi aplikasi Daniel (atau aplikasi lain)

Tidak perlu mengubah apa pun di repo Keluarga Bertumbuh. Cukup di aplikasi Daniel:

1. Muat pencatat dari panel (satu domain dengan gpib-eirene.org/daniel-learning-sd, jadi juga jalan di APK yang memuat halaman web):
   ```html
   <script src="/analitic-apps/gpib-analytics.js"></script>
   <script>GPIBAnalytics.init('daniel-learning-sd');</script>
   ```
   `open` tercatat otomatis sekali sehari per perangkat.
2. Catat aktivitas penting:
   ```js
   GPIBAnalytics.track('lesson_done', 'kelas-3');   // pelajaran selesai, label = kelas
   GPIBAnalytics.track('quiz_done', 'matematika');  // kuis selesai, label = mapel
   GPIBAnalytics.track('game_done');                // tanpa label
   ```
   - Nama aktivitas: huruf kecil, angka, `_`, 2–30 karakter. Panel sudah punya nama Indonesia untuk `lesson_done`, `quiz_done`, `game_done`, `story_done`; nama lain ditampilkan apa adanya.
   - Label: maks. 30 karakter, huruf/angka/spasi/`-`/`_`. **Jangan** kirim nama anak, skor per anak, jawaban, atau data pribadi lain.
   - Batas: 200 kejadian per perangkat per hari, 50 jenis aktivitas, 100 label per aktivitas per hari.
3. Beri tahu pengguna dan sediakan pilihan menolak, misalnya di pengaturan:
   ```js
   checkbox.checked = GPIBAnalytics.isEnabled();
   checkbox.onchange = () => GPIBAnalytics.setEnabled(checkbox.checked);
   ```
   Contoh teks: "Bantu pengurus jemaat dengan statistik anonim (tanpa nama atau jawaban)."

## Menambah aplikasi baru

1. Tambahkan entri di `analitic-apps/apps.php` (`id`, `name`, `desc`, `url`, `icon`, `color`, `data` = `apps/<id>`, `kind` = `generic`, `repo`).
2. Simpan ikon persegi (SVG/PNG) di `analitic-apps/icons/<id>.svg`. Tanpa ikon, panel memakai inisial nama pada warna aplikasi.
3. Unggah `apps.php` + ikon ke `public_html/analitic-apps/`, lalu pasang pencatat seperti di atas.

## Data
- Disimpan per hari di luar public_html: `/home/<akun>/kb-data/apps/<id>/YYYY-MM-DD.json` (Keluarga Bertumbuh: `kb-data/stats/`).
- ID perangkat acak di-hash dengan garam rahasia server; tidak ada IP atau identitas yang disimpan.
