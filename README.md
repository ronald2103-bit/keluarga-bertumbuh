# Keluarga Bertumbuh

Aplikasi baca Alkitab dan doa bersama untuk keluarga: sapaan dan doa yang menyebut nama keluarga serta setiap anggota, satu pasal per hari, renungan dan pertanyaan diskusi, doa bersama yang mengikuti tema bacaan, pokok doa, papan syukur, catatan dan ayat favorit, mode anak dengan tantangan hafalan, pengingat, serta laporan mingguan.

- **Web:** `https://gpib-eirene.org/keluarga-bertumbuh/`
- **Android:** APK dibuat otomatis oleh GitHub Actions (Capacitor). Aplikasi Android memuat versi web di atas, jadi perubahan fitur cukup diunggah ke hosting tanpa membuat APK baru.

Tanpa framework dan tanpa dependensi di browser. Data keluarga tersimpan di perangkat masing-masing (localStorage).

## Isi folder

| Path | Fungsi |
|---|---|
| `www/index.html` | Struktur halaman |
| `www/styles.css` | Tampilan (teal, krem, coral; mode anak; responsif) |
| `www/app.js` | Tampilan & interaksi |
| `www/lai-api.js` | Integrasi Bible API LAI lewat proxy + data contoh pratinjau |
| `www/family-features.js` | Penyimpanan, rencana baca, anggota, renungan/doa per tema, syukur, catatan, laporan, pengingat |
| `www/api/lai.php` | **Proxy Bible API LAI di hosting** — satu-satunya tempat API key dipakai |
| `www/.htaccess`, `www/api/.htaccess` | Pengamanan folder (tanpa daftar file; hanya `api/lai.php` yang boleh dijalankan) |
| `www/manifest.webmanifest`, `www/sw.js`, `www/icons/` | PWA: bisa di-install dari browser, terbuka saat offline, notifikasi pengingat |
| `www/offline.html` | Halaman Android saat belum ada internet |
| `server.js`, `.env.example` | Server lokal untuk mencoba di komputer (meniru `api/lai.php`) |
| `keluarga-bertumbuh-config.example.php` | Contoh file konfigurasi API key untuk hosting |
| `package.json`, `capacitor.config.json`, `assets/` | Konfigurasi & ikon aplikasi Android |
| `.github/workflows/android.yml` | GitHub membuat APK otomatis |
| `.github/workflows/deploy-hosting.yml` | GitHub mengunggah `www/` ke hosting lewat FTPS |

## 1. Menjalankan di komputer

Perlu Node.js 18 atau lebih baru.

```
cp .env.example .env      # lalu isi LAI_API_KEY bila sudah ada
npm start
```

Buka `http://localhost:3000`. Tanpa sumber teks online, kartu bacaan mengarahkan jemaat membaca TB di aplikasi Alkitab atau Alkitab cetak; renungan, doa, dan semua fitur lain tetap berjalan.

Alternatif dengan PHP: `cd www && LAI_API_KEY=... php -S localhost:8000`.

## 2. Versi web: gpib-eirene.org/keluarga-bertumbuh

**Cara manual (cPanel):** File Manager → `public_html` → buat folder `keluarga-bertumbuh` → unggah seluruh isi `www/` (termasuk `.htaccess`, folder `api` dan `icons`). WordPress tidak terganggu karena folder yang benar-benar ada dilayani langsung oleh server.

> Catatan (Des 2026): server hosting gpib-eirene.org menolak koneksi keluar ke github.com, jadi cara cPanel Git di bawah gagal saat *clone*. Unggah lewat File Manager atau FTPS, atau minta penyedia hosting membuka akses keluar.

**Cara cPanel Git (tanpa password FTP):** cPanel → *Git™ Version Control* → *Create* → Clone URL `https://github.com/ronald2103-bit/keluarga-bertumbuh`, Repository Path `repositories/keluarga-bertumbuh`. Setelah itu buka *Manage → Pull or Deploy*: tekan **Update from Remote** lalu **Deploy HEAD Commit**. File `.cpanel.yml` menyalin `www/` ke `public_html/keluarga-bertumbuh`. Ulangi dua tombol itu setiap ada pembaruan.

**Cara otomatis (GitHub → FTPS):** di repo GitHub buka *Settings → Secrets and variables → Actions*, isi `FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD` (sebaiknya akun FTP khusus yang hanya bisa mengakses folder ini) dan opsional `FTP_DIR` (bawaan `/public_html/keluarga-bertumbuh/`). Setiap perubahan di `www/` terunggah otomatis.

**Pembaruan otomatis di perangkat jemaat:** setelah mengubah file di `www/`, jalankan `npm run bump` (atau `node scripts/bump-version.cjs`) lalu unggah. Perintah ini menaikkan versi di `www/version.json`, `index.html` (meta `app-version` dan `?v=` pada file CSS/JS), dan `www/sw.js`. Setiap kali aplikasi dibuka, kembali ke layar, atau tiap 30 menit, aplikasi membandingkan versinya dengan `version.json` di server. Bila berbeda, cache aplikasi dihapus dan halaman dimuat ulang otomatis (di web maupun APK Android). Data keluarga (localStorage dan Alkitab offline) tidak ikut terhapus. Bila pengguna sedang mengetik atau membuka pengaturan, yang muncul hanya tombol "Perbarui sekarang".

## 3e. Statistik anonim & panel analitik (gpib-eirene.org/analitic-apps)

- Aplikasi mengirim kejadian anonim ke `www/api/stats.php`: aplikasi dibuka (sekali sehari), pasal selesai, doa bersama, jenis perangkat (web/Android), jumlah anggota, mode anak. **Tidak ada** nama, isi doa, catatan, atau syukur. ID perangkat acak di-hash dengan garam rahasia server. Jemaat bisa mematikannya di *Atur keluarga → Statistik anonim*.
- Data disimpan per hari di luar `public_html`: `/home/<akun>/kb-data/stats/YYYY-MM-DD.json`.
- Panel admin multi-aplikasi di folder `analitic-apps/` (unggah ke `public_html/analitic-apps/`), tampilan mengikuti gpib-eirene.org. Login: email + **PIN 6 angka**; pertama kali atau lupa PIN memakai kode 6 angka lewat email (fungsi `mail()` hosting, berlaku 10 menit). PIN terkunci setelah 5 kali salah dan dibuka lewat kode email; sesi 7 hari dengan cookie HttpOnly/Secure/SameSite=Strict; percobaan dibatasi per email dan per IP. Aplikasi lain (mis. Daniel) dihubungkan lewat `analitic-apps/gpib-analytics.js` — lihat `analitic-apps/INTEGRASI.md`.
- Email admin bawaan: `adm.gpibeirene@gmail.com`. Untuk mengubah atau menambah, buat `/home/<akun>/kb-analitic-config.php` (di luar public_html): `<?php return ['ADMIN_EMAILS' => ['adm.gpibeirene@gmail.com'], 'MAIL_FROM' => 'noreply@gpib-eirene.org'];`
- Bila email kode tidak sampai: periksa folder Spam, pastikan alamat pengirim (`MAIL_FROM`) ada di domain gpib-eirene.org, dan aktifkan SPF/DKIM di cPanel → Email Deliverability.

## 3d. Renungan & doa per pasal, bacaan sebelumnya, ceklis harian

- `www/bacaan-data.js` berisi bahan renungan untuk setiap pasal di 11 kitab rencana baca (351 pasal): judul, tema, pokok bacaan, dan referensi ayat utama — tulisan sendiri, tanpa teks Alkitab. Renungan, pertanyaan diskusi, dan **doa bersama** disusun dari bahan ini, jadi berubah setiap hari mengikuti pasal yang dibaca, menyebut nama keluarga dan setiap anggota, serta memasukkan pokok doa keluarga yang masih aktif.
- *Atur keluarga → Bacaan sebelum memakai aplikasi*: pilih kitab dan pasal yang sudah dibaca, tanggal mulai, lalu **Buat ceklis harian**. Hapus centang untuk hari yang terlewat atau ubah tanggalnya, lalu **Simpan ke riwayat**. Rencana baca otomatis dilanjutkan dari pasal berikutnya.
- Kartu progres punya **Ceklis harian** (kalender per bulan): hijau tua = dicatat di aplikasi, hijau muda = bacaan sebelum aplikasi. Entri riwayat yang salah bisa dihapus.

## 3c. Baca TB di aplikasi Alkitab (offline, tanpa menyimpan teks TB)

Tombol **"Baca … (TB) di aplikasi Alkitab"** membuka pasal hari ini di aplikasi Alkitab (Yuku, `yuku.alkitab`) yang sudah berisi TB dan bisa dibaca tanpa internet. Aplikasi ini memakai jalur resmi dari pengembang Alkitab: intent `yuku.alkitab.action.VIEW` dengan extra integer `ari` (`ari = idKitab << 16 | pasal << 8 | ayat`; lihat `docs/developer/opening-verses.md` di repo yukuku/androidbible). Teks TB tampil di aplikasi Alkitab itu sendiri, jadi Keluarga Bertumbuh tidak menyimpan atau menyebarkan teks TB.

- APK Android: plugin `android-src/AlkitabLauncherPlugin.java` (disalin otomatis oleh GitHub Actions). Bila aplikasi Alkitab belum terpasang, pengguna diarahkan ke Google Play.
- Chrome di Android: memakai alamat `intent:`; bila aplikasi belum ada, diarahkan ke Google Play.
- Desktop/iPhone: menampilkan petunjuk.

## 3b. Alkitab offline (tanpa internet)

Di *Atur keluarga → Alkitab offline*, pilih file teks Alkitab lalu tekan **Impor teks**. Teks disimpan di perangkat itu (IndexedDB) dan dipakai lebih dulu daripada sumber online, jadi bacaan tampil tanpa koneksi internet. Aplikasinya sendiri juga tersimpan offline lewat service worker setelah dibuka sekali.

Gunakan hanya file yang sah (misalnya file dari LAI setelah izin diberikan). Repo ini tidak menyertakan teks TB.

Format yang diterima (satu ayat per baris; nama kitab boleh nama lengkap, singkatan Indonesia, atau kode USFM seperti `JHN`):
```
Yohanes<TAB>1<TAB>1<TAB>teks ayat
Yoh;1;2;teks ayat
Yohanes 1:3 teks ayat
```
atau JSON: `[{"book":"Yohanes","chapter":1,"verse":1,"text":"..."}]`, `{"Yohanes":{"1":{"1":"..."}}}`, atau `{"Yohanes":[["ayat 1","ayat 2"]]}`.

Urutan sumber teks: offline di perangkat → YouVersion → Bible API LAI → tanpa teks (arahkan ke Alkitab TB).

## 3a. Sumber teks TB gratis: YouVersion Platform (disarankan)

YouVersion Platform gratis untuk pelayanan non-komersial (aplikasi ini dibagikan gratis untuk jemaat GPIB Eirene).

1. Daftar di https://platform.youversion.com, buat aplikasi, salin **App Key**.
2. Isi di `www/config.js`: `youversionAppKey: 'APP-KEY-ANDA'`. App key YouVersion bukan rahasia — memang dipakai langsung dari browser/HP — jadi aman berada di file ini.
3. Biarkan `youversionBibleId: null`: aplikasi otomatis mencari versi "TB" berbahasa Indonesia yang diizinkan untuk app key Anda. Bila TB tidak muncul, banner di aplikasi menampilkan versi Indonesia yang tersedia; TB baru bisa dipakai bila LAI mengizinkannya di YouVersion Platform.
4. Unggah ulang `config.js` ke hosting.

Urutan sumber teks: YouVersion (bila app key diisi) → Bible API LAI lewat `api/lai.php` (bila key LAI diatur) → tanpa teks: jemaat diarahkan membaca TB di aplikasi Alkitab atau Alkitab cetak. Atribusi hak cipta diambil dari data versi YouVersion dan tampil di bawah bacaan.

## 3. Memasukkan API key LAI

API key **hanya** disimpan di server. Browser dan APK memanggil `api/lai.php`, lalu server meneruskan permintaan ke
`https://bible-api.alkitab.or.id/bible-api/api/v1/bible/{versi}/{kitab}/{pasal}` dengan header `Authorization: Bearer <key>`.

**Di hosting (disarankan):**
1. Salin `keluarga-bertumbuh-config.example.php` menjadi `keluarga-bertumbuh-config.php`.
2. Isi `LAI_API_KEY` (dan `LAI_BIBLE_VERSION` = `tb` atau `tb2` sesuai lisensi).
3. Unggah ke folder akun **di luar** `public_html`, sejajar dengannya: `/home/<akun>/keluarga-bertumbuh-config.php`.
4. Buka `https://gpib-eirene.org/keluarga-bertumbuh/api/lai.php?action=status` — harus tampil `"configured":true`. Key tidak pernah ikut ditampilkan.

Bila hosting mendukung environment variable, `LAI_API_KEY` juga bisa diisi di sana. Lokasi file lain bisa ditunjuk dengan environment variable `KB_CONFIG_FILE`.

**Di komputer:** isi `LAI_API_KEY` di file `.env` (sudah ada di `.gitignore`).

Format respons API dibaca secara toleran oleh `normalize()` di `www/lai-api.js`. Bila format resmi LAI berbeda, sesuaikan fungsi itu; slug nama kitab bisa diubah di daftar `BOOKS`.

## 4. Catatan keamanan

- Jangan pernah menulis API key di `www/` (HTML/CSS/JS) atau di repo GitHub. Semua yang ada di `www/` bisa dibaca siapa pun, dan APK bisa dibongkar.
- `keluarga-bertumbuh-config.php` dan `.env` tidak boleh di-commit dan tidak boleh berada di dalam `public_html`.
- `api/lai.php` hanya menerima GET dengan parameter yang divalidasi ketat (versi dari daftar izin, slug kitab, nomor pasal), tidak mengirim header CORS (hanya halaman di domain sendiri yang bisa memakainya), dan tidak meneruskan pesan error mentah yang bisa memuat key.
- `.htaccess` memblokir semua file PHP/script lain di folder aplikasi, sesuai pengalaman situs pernah disisipi file peretas.
- Bila key pernah bocor, minta LAI mencabut dan menerbitkan key baru, lalu ganti di file konfigurasi.

## 5. Hak cipta teks Alkitab

- Teks Alkitab Terjemahan Baru (TB/TB2) adalah hak cipta Lembaga Alkitab Indonesia (LAI). Penggunaan teks dalam aplikasi ini **mengikuti kebijakan dan lisensi LAI**; gunakan Bible API LAI hanya setelah memperoleh akses dan lisensi yang sesuai.
- Repo ini **tidak** berisi teks TB/TB2. `lai-api.js` hanya berisi judul, tema, ringkasan, dan referensi ayat utama buatan sendiri untuk renungan — tanpa teks Alkitab.
- Atribusi tampil di bawah teks dan di footer; sesuaikan kalimatnya (`LAI_CONFIG.attribution` di `lai-api.js`) dengan ketentuan tertulis dari LAI.
- Teks dari API tidak disimpan oleh service worker. `api/lai.php` menyimpan cache sementara 1 jam di server untuk mengurangi beban; hapus bagian cache bila lisensi tidak mengizinkannya.
- Fitur audio menunggu sumber audio resmi; aplikasi tidak memakai rekaman berhak cipta tanpa izin.

## 6. Aplikasi Android

Setiap perubahan pengaturan Android di branch `main` (atau *Actions → Build APK Android → Run workflow*) membuat APK. Unduh di **Actions → Build APK Android → (proses terbaru) → Artifacts → keluarga-bertumbuh-apk**, lalu pasang di HP (izinkan "instal dari sumber tidak dikenal").

- ID aplikasi: `org.gpibeirene.keluargabertumbuh`, nama: **Keluarga Bertumbuh**.
- Pengingat di Android memakai notifikasi lokal harian (`@capacitor/local-notifications`), izin diminta hanya setelah pengguna menekan "Aktifkan pengingat".
- Untuk APK bertanda tangan dan Release otomatis, isi secrets `ANDROID_KEYSTORE_BASE64` dan `ANDROID_KEYSTORE_PASSWORD` (alias kunci: `keluargabertumbuh`). Untuk Google Play diperlukan AAB bertanda tangan dan akun Play Console.

Build di komputer sendiri (perlu Node.js dan Android Studio):
```
npm install
npx cap add android
npx cap sync android
npx cap open android
```

## 7. Migrasi ke database (Firebase / Supabase)

Semua data ada di satu objek `Store.state` (`family-features.js`) dengan koleksi yang sudah terpisah:
`members`, `history`, `memberReads`, `prayers`, `prayerLog`, `gratitude`, `notes`, `favorites`, `memory`, `settings`, `plan`.
Setiap item punya `id` dan `date`, sehingga bisa langsung dipetakan menjadi tabel/koleksi dengan kolom tambahan `family_id`. Ganti `Store.adapter` dengan adapter baru yang punya method `read`, `write`, `remove` (misalnya memanggil Supabase), tanpa mengubah tampilan. Tombol "Unduh cadangan data" di footer mengekspor JSON yang sama untuk impor awal.
