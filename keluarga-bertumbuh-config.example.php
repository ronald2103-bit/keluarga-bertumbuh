<?php
// CONTOH. Salin menjadi "keluarga-bertumbuh-config.php" dan letakkan DI LUAR public_html,
// misalnya /home/<akun-cpanel>/keluarga-bertumbuh-config.php (sejajar dengan folder public_html).
// File ini dibaca oleh www/api/lai.php. Jangan pernah mengunggahnya ke GitHub atau ke dalam public_html.
return [
    'LAI_API_KEY'       => 'ISI_API_KEY_DARI_LAI',
    'LAI_BIBLE_VERSION' => 'tb',      // atau 'tb2' sesuai lisensi
    // 'LAI_API_BASE_URL' => 'https://bible-api.alkitab.or.id/bible-api/api/v1',
];
