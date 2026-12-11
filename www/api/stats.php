<?php
/**
 * Keluarga Bertumbuh — pencatat statistik ANONIM.
 *
 * Yang diterima hanya angka & jenis kejadian, tanpa nama, isi doa, atau catatan:
 *   { d: id perangkat acak, e: open|chapter_done|prayer_done, p: web|android,
 *     b: slug kitab, c: pasal, k: mode anak (0/1), m: jumlah anggota, v: versi aplikasi }
 * id perangkat di-hash dengan garam rahasia server sebelum disimpan.
 * Data disimpan per hari di luar public_html: /home/<akun>/kb-data/stats/YYYY-MM-DD.json
 * Dibaca oleh panel /analitic-apps (login admin).
 */
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

function kb_out(int $code, array $body): void { http_response_code($code); echo json_encode($body); exit; }

if ($_SERVER['REQUEST_METHOD'] !== 'POST') kb_out(405, ['ok' => false]);

$raw = file_get_contents('php://input', false, null, 0, 2048);
$in = json_decode((string) $raw, true);
if (!is_array($in)) kb_out(400, ['ok' => false]);

$events = ['open', 'chapter_done', 'prayer_done'];
$dev = (string) ($in['d'] ?? '');
$ev = (string) ($in['e'] ?? '');
$plat = ($in['p'] ?? '') === 'android' ? 'android' : 'web';
if (!preg_match('/^[a-z0-9]{16,40}$/', $dev) || !in_array($ev, $events, true)) kb_out(400, ['ok' => false]);
$book = preg_match('/^[a-z0-9-]{2,30}$/', (string) ($in['b'] ?? '')) ? (string) $in['b'] : '';
$chap = (int) ($in['c'] ?? 0);
$chap = ($chap >= 1 && $chap <= 150) ? $chap : 0;
$kid = !empty($in['k']) ? 1 : 0;
$members = max(0, min(12, (int) ($in['m'] ?? 0)));

$home = getenv('KB_DATA_HOME') ?: dirname(__DIR__, 3);
$dir = $home . '/kb-data/stats';
if (!is_dir($dir) && !@mkdir($dir, 0700, true)) kb_out(500, ['ok' => false]);

// Garam rahasia agar id perangkat tidak tersimpan apa adanya
$saltFile = $home . '/kb-data/salt.txt';
if (!is_file($saltFile)) { @file_put_contents($saltFile, bin2hex(random_bytes(16)), LOCK_EX); @chmod($saltFile, 0600); }
$salt = (string) @file_get_contents($saltFile);
$hid = substr(hash('sha256', $salt . '|' . $dev), 0, 16);

$tz = new DateTimeZone('Asia/Jakarta');
$day = (new DateTime('now', $tz))->format('Y-m-d');
$file = "$dir/$day.json";

$fh = @fopen($file, 'c+');
if (!$fh) kb_out(500, ['ok' => false]);
flock($fh, LOCK_EX);
$data = json_decode((string) stream_get_contents($fh), true);
if (!is_array($data)) $data = ['devices' => [], 'events' => [], 'chapters' => [], 'books' => []];

// Batas sederhana anti-spam: maks. 60 kejadian per perangkat per hari
$d = $data['devices'][$hid] ?? ['p' => $plat, 'n' => 0, 'k' => 0, 'm' => 0];
if ($d['n'] >= 60) { flock($fh, LOCK_UN); fclose($fh); kb_out(429, ['ok' => false]); }
$d['n']++;
$d['p'] = $plat;
if ($kid) $d['k'] = 1;
if ($members) $d['m'] = $members;
$data['devices'][$hid] = $d;
$data['events'][$ev] = ($data['events'][$ev] ?? 0) + 1;
if ($ev === 'chapter_done' && $book && $chap) {
    $key = "$book:$chap";
    $data['chapters'][$key] = ($data['chapters'][$key] ?? 0) + 1;
    $data['books'][$book] = ($data['books'][$book] ?? 0) + 1;
}

ftruncate($fh, 0);
rewind($fh);
fwrite($fh, json_encode($data));
fflush($fh);
flock($fh, LOCK_UN);
fclose($fh);
kb_out(200, ['ok' => true]);
