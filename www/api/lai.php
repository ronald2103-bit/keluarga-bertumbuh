<?php
/**
 * Keluarga Bertumbuh — proxy Bible API LAI (untuk hosting PHP / WordPress).
 *
 * Browser dan aplikasi Android HANYA memanggil file ini. API key LAI dibaca di server
 * dan dikirim ke LAI sebagai "Authorization: Bearer <key>". Key tidak pernah dikirim ke browser.
 *
 * Urutan sumber API key:
 *   1. Environment variable LAI_API_KEY (jika hosting mendukung, mis. SetEnv di konfigurasi server)
 *   2. File konfigurasi DI LUAR public_html, mis. /home/<akun>/keluarga-bertumbuh-config.php :
 *        <?php return ['LAI_API_KEY' => 'isi-key-dari-LAI', 'LAI_BIBLE_VERSION' => 'tb'];
 *
 * Endpoint:
 *   api/lai.php?action=status
 *   api/lai.php?action=chapter&version=tb&book=yohanes&chapter=3
 */
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('Cache-Control: no-store');
// Sengaja TIDAK ada header Access-Control-Allow-Origin: hanya halaman di domain ini yang boleh memakai proxy.

function kb_config(): array {
    $cfg = [];
    $home = getenv('HOME') ?: '';
    $candidates = array_filter([
        getenv('KB_CONFIG_FILE') ?: null,
        dirname(__DIR__, 3) . '/keluarga-bertumbuh-config.php', // /home/akun/ (di luar public_html)
        dirname(__DIR__, 2) . '/../keluarga-bertumbuh-config.php',
        $home ? $home . '/keluarga-bertumbuh-config.php' : null,
    ]);
    foreach ($candidates as $file) {
        if (is_file($file) && is_readable($file)) {
            $loaded = include $file;
            if (is_array($loaded)) { $cfg = $loaded; break; }
        }
    }
    foreach (['LAI_API_KEY', 'LAI_API_BASE_URL', 'LAI_BIBLE_VERSION', 'LAI_ALLOWED_VERSIONS'] as $k) {
        $env = getenv($k);
        if ($env !== false && $env !== '') $cfg[$k] = $env;
    }
    return $cfg + [
        'LAI_API_KEY' => '',
        'LAI_API_BASE_URL' => 'https://bible-api.alkitab.or.id/bible-api/api/v1',
        'LAI_BIBLE_VERSION' => 'tb',
        'LAI_ALLOWED_VERSIONS' => 'tb,tb2',
    ];
}

function kb_json(int $status, array $body): void {
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function kb_fetch(string $url, string $key): array {
    if (!function_exists('curl_init')) {
        return [500, null, 'Ekstensi PHP cURL tidak tersedia di hosting.'];
    }
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 12,
        CURLOPT_CONNECTTIMEOUT => 6,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $key, 'Accept: application/json'],
    ]);
    $body = curl_exec($ch);
    $err = curl_error($ch);
    $status = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($body === false) return [502, null, 'Gagal menghubungi Bible API LAI: ' . $err];
    return [$status, $body, ''];
}

if ($_SERVER['REQUEST_METHOD'] !== 'GET') kb_json(405, ['error' => 'Metode tidak diizinkan.']);

$cfg = kb_config();
$key = trim((string) $cfg['LAI_API_KEY']);
$action = $_GET['action'] ?? 'status';

if ($action === 'status') {
    kb_json(200, ['configured' => $key !== '', 'version' => $cfg['LAI_BIBLE_VERSION']]);
}

if ($action !== 'chapter') kb_json(400, ['error' => 'Aksi tidak dikenal.']);
if ($key === '') kb_json(503, ['error' => 'API key LAI belum diatur di server.']);

$allowed = array_map('trim', explode(',', (string) $cfg['LAI_ALLOWED_VERSIONS']));
$version = strtolower((string) ($_GET['version'] ?? $cfg['LAI_BIBLE_VERSION']));
$book = strtolower((string) ($_GET['book'] ?? ''));
$chapter = (string) ($_GET['chapter'] ?? '');

if (!in_array($version, $allowed, true)) kb_json(400, ['error' => 'Versi Alkitab tidak diizinkan.']);
if (!preg_match('/^[a-z0-9-]{2,30}$/', $book)) kb_json(400, ['error' => 'Nama kitab tidak valid.']);
if (!preg_match('/^\d{1,3}$/', $chapter) || (int) $chapter < 1) kb_json(400, ['error' => 'Nomor pasal tidak valid.']);

// Cache singkat di folder sementara server (mengurangi panggilan ke LAI).
$cacheFile = rtrim(sys_get_temp_dir(), '/') . '/kb-lai-' . sha1($version . '|' . $book . '|' . $chapter) . '.json';
if (is_file($cacheFile) && (time() - filemtime($cacheFile)) < 3600) {
    echo file_get_contents($cacheFile);
    exit;
}

$base = rtrim((string) $cfg['LAI_API_BASE_URL'], '/');
[$status, $body, $err] = kb_fetch("$base/bible/$version/$book/$chapter", $key);
// Jika LAI hanya menerima rentang ayat, coba ambil satu pasal penuh (maks. 176 ayat).
if (($status < 200 || $status >= 300) && !in_array($status, [401, 403, 429], true) && $err === '') {
    [$status, $body, $err] = kb_fetch("$base/bible/$version/$book/$chapter/1-176", $key);
}
if ($err !== '') kb_json(502, ['error' => $err]);
if ($status < 200 || $status >= 300) {
    $msg = [401 => 'API key ditolak LAI (401).', 403 => 'Akses ditolak LAI (403). Periksa lisensi/izin key.', 429 => 'Terlalu banyak permintaan ke LAI (429).'][$status] ?? "Bible API LAI mengembalikan status $status.";
    kb_json($status >= 400 && $status < 600 ? $status : 502, ['error' => $msg]);
}
$decoded = json_decode((string) $body, true);
if ($decoded === null) kb_json(502, ['error' => 'Respons LAI bukan JSON.']);

@file_put_contents($cacheFile, $body, LOCK_EX);
echo $body;
