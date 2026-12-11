<?php
/**
 * Pencatat statistik ANONIM untuk aplikasi lain (selain Keluarga Bertumbuh).
 * POST /analitic-apps/collect.php?app=<id>   body JSON:
 *   { d: id perangkat acak (16–40 huruf kecil/angka), e: nama kejadian (mis. open, lesson_done, quiz_done),
 *     p: web|android, x: label opsional (mis. kelas-3, matematika) }
 * Jangan kirim nama, email, atau data pribadi. id aplikasi harus terdaftar di apps.php.
 */
declare(strict_types=1);
header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
function o(int $c, array $b): void { http_response_code($c); echo json_encode($b); exit; }
if ($_SERVER['REQUEST_METHOD'] !== 'POST') o(405, ['ok' => false]);

$HOME = getenv('KB_DATA_HOME') ?: dirname(__DIR__, 2);
$cfgFile = getenv('KB_ANALITIC_CONFIG') ?: $HOME . '/kb-analitic-config.php';
$cfg = is_file($cfgFile) ? (include $cfgFile) : [];
$apps = (is_array($cfg) && !empty($cfg['APPS'])) ? $cfg['APPS'] : (include __DIR__ . '/apps.php');
$appId = (string) ($_GET['app'] ?? '');
$app = null;
foreach ($apps as $a) if ($a['id'] === $appId && $a['data'] !== 'stats') $app = $a;
if (!$app) o(404, ['ok' => false]);

$in = json_decode((string) file_get_contents('php://input', false, null, 0, 2048), true);
if (!is_array($in)) o(400, ['ok' => false]);
$dev = (string) ($in['d'] ?? '');
$ev = (string) ($in['e'] ?? '');
if (!preg_match('/^[a-z0-9]{16,40}$/', $dev) || !preg_match('/^[a-z][a-z0-9_]{1,29}$/', $ev)) o(400, ['ok' => false]);
$plat = ($in['p'] ?? '') === 'android' ? 'android' : 'web';
$label = preg_match('/^[a-z0-9][a-z0-9 _-]{0,29}$/i', (string) ($in['x'] ?? '')) ? strtolower((string) $in['x']) : '';

$dir = $HOME . '/kb-data/' . $app['data'];
if (!is_dir($dir) && !@mkdir($dir, 0700, true)) o(500, ['ok' => false]);
$saltFile = $HOME . '/kb-data/salt.txt';
if (!is_file($saltFile)) { @file_put_contents($saltFile, bin2hex(random_bytes(16)), LOCK_EX); @chmod($saltFile, 0600); }
$hid = substr(hash('sha256', file_get_contents($saltFile) . '|' . $appId . '|' . $dev), 0, 16);
$day = (new DateTime('now', new DateTimeZone('Asia/Jakarta')))->format('Y-m-d');

$fh = @fopen("$dir/$day.json", 'c+');
if (!$fh) o(500, ['ok' => false]);
flock($fh, LOCK_EX);
$data = json_decode((string) stream_get_contents($fh), true);
if (!is_array($data)) $data = ['devices' => [], 'events' => [], 'labels' => []];
$d = $data['devices'][$hid] ?? ['p' => $plat, 'n' => 0];
if ($d['n'] >= 200) { flock($fh, LOCK_UN); fclose($fh); o(429, ['ok' => false]); }
$d['n']++; $d['p'] = $plat;
$data['devices'][$hid] = $d;
if (count($data['events']) < 50 || isset($data['events'][$ev])) $data['events'][$ev] = ($data['events'][$ev] ?? 0) + 1;
if ($label && (count($data['labels'][$ev] ?? []) < 100 || isset($data['labels'][$ev][$label]))) $data['labels'][$ev][$label] = ($data['labels'][$ev][$label] ?? 0) + 1;
ftruncate($fh, 0); rewind($fh); fwrite($fh, json_encode($data)); fflush($fh);
flock($fh, LOCK_UN); fclose($fh);
o(200, ['ok' => true]);
