<?php
/**
 * Daftar aplikasi yang dipantau panel analitik.
 * Tambah aplikasi baru di sini (atau lewat 'APPS' di /home/<akun>/kb-analitic-config.php):
 *   id     : huruf kecil, angka, tanda minus (dipakai di URL & folder data)
 *   icon   : file di analitic-apps/icons/ (kosong = ikon inisial otomatis)
 *   data   : folder data di /home/<akun>/kb-data/ ('stats' khusus Keluarga Bertumbuh; lainnya 'apps/<id>')
 *   kind   : 'keluarga' (statistik pasal & doa) atau 'generic' (aktivitas umum)
 * Aplikasi lain mengirim statistik ke /analitic-apps/collect.php?app=<id> (lihat collect.php).
 */
return [
    [
        'id' => 'keluarga-bertumbuh',
        'name' => 'Keluarga Bertumbuh',
        'desc' => 'Baca Alkitab & doa keluarga',
        'url' => 'https://gpib-eirene.org/keluarga-bertumbuh/',
        'icon' => 'keluarga-bertumbuh.svg',
        'color' => '#1f7a74',
        'data' => 'stats',
        'kind' => 'keluarga',
        'repo' => 'ronald2103-bit/keluarga-bertumbuh',
    ],
    [
        'id' => 'daniel-learning-sd',
        'name' => 'Daniel – Smart & Faithful',
        'desc' => 'Belajar Kristen untuk anak SD',
        'url' => 'https://gpib-eirene.org/daniel-learning-sd/',
        'icon' => 'daniel-learning-sd.svg',
        'color' => '#6366f1',
        'data' => 'apps/daniel-learning-sd',
        'kind' => 'generic',
        'repo' => 'ronald2103-bit/daniel-learning-sd',
    ],
];
