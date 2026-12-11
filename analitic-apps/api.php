<?php
/**
 * Analitik Keluarga Bertumbuh — API panel admin (gpib-eirene.org/analitic-apps).
 *
 * Login tanpa password: kode 6 angka dikirim ke email admin yang terdaftar.
 *   POST ?action=request  {email}        -> kirim kode (berlaku 10 menit)
 *   POST ?action=verify   {email, code}  -> sesi 7 hari (cookie HttpOnly)
 *   GET  ?action=me | ?action=stats&days=30 | POST ?action=logout
 *
 * Konfigurasi opsional DI LUAR public_html: /home/<akun>/kb-analitic-config.php
 *   <?php return ['ADMIN_EMAILS' => ['adm.gpibeirene@gmail.com'], 'MAIL_FROM' => 'noreply@gpib-eirene.org'];
 * Data: /home/<akun>/kb-data/ (stats dari aplikasi + data login).
 */
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('Cache-Control: no-store');
header('X-Frame-Options: DENY');

const SESSION_DAYS = 7;
const CODE_MINUTES = 10;
const COOKIE = 'kb_admin';

$HOME = getenv('KB_DATA_HOME') ?: dirname(__DIR__, 2);
$DATA = $HOME . '/kb-data';
$AUTH = $DATA . '/auth';

function out(int $code, array $body): void { http_response_code($code); echo json_encode($body, JSON_UNESCAPED_UNICODE); exit; }

function cfg(): array {
    global $HOME;
    $c = [];
    $f = getenv('KB_ANALITIC_CONFIG') ?: $HOME . '/kb-analitic-config.php';
    if (is_file($f)) { $x = include $f; if (is_array($x)) $c = $x; }
    return $c + [
        'ADMIN_EMAILS' => ['adm.gpibeirene@gmail.com'],
        'MAIL_FROM' => 'noreply@gpib-eirene.org',
        'MAIL_FROM_NAME' => 'Keluarga Bertumbuh',
    ];
}

function jread(string $f): array { $d = is_file($f) ? json_decode((string) file_get_contents($f), true) : null; return is_array($d) ? $d : []; }
function jwrite(string $f, array $d): void { @mkdir(dirname($f), 0700, true); file_put_contents($f, json_encode($d), LOCK_EX); @chmod($f, 0600); }
function body(): array { $d = json_decode((string) file_get_contents('php://input', false, null, 0, 4096), true); return is_array($d) ? $d : []; }
function client_ip(): string { return (string) ($_SERVER['REMOTE_ADDR'] ?? '0'); }

/** Batas laju sederhana: maks. $max kejadian per $key dalam $window detik. */
function limited(string $key, int $max, int $window): bool {
    global $AUTH;
    $f = "$AUTH/rate.json";
    $r = jread($f);
    $now = time();
    foreach ($r as $k => $ts) { $r[$k] = array_values(array_filter($ts, fn($t) => $t > $now - 86400)); if (!$r[$k]) unset($r[$k]); }
    $hits = array_filter($r[$key] ?? [], fn($t) => $t > $now - $window);
    if (count($hits) >= $max) { jwrite($f, $r); return true; }
    $r[$key][] = $now;
    jwrite($f, $r);
    return false;
}

function session_email(): ?string {
    global $AUTH;
    $tok = (string) ($_COOKIE[COOKIE] ?? '');
    if (!preg_match('/^[a-f0-9]{64}$/', $tok)) return null;
    $s = jread("$AUTH/sessions.json");
    $h = hash('sha256', $tok);
    if (empty($s[$h]) || $s[$h]['exp'] < time()) return null;
    return (string) $s[$h]['email'];
}

function set_cookie(string $val, int $exp): void {
    setcookie(COOKIE, $val, ['expires' => $exp, 'path' => '/analitic-apps/', 'secure' => true, 'httponly' => true, 'samesite' => 'Strict']);
}

$action = (string) ($_GET['action'] ?? '');
$method = $_SERVER['REQUEST_METHOD'];
// Semua POST harus dari halaman panel sendiri (cegah CSRF bersama cookie SameSite=Strict)
if ($method === 'POST' && ($_SERVER['HTTP_X_KB_PANEL'] ?? '') !== '1') out(403, ['error' => 'Permintaan ditolak.']);

if ($action === 'request' && $method === 'POST') {
    $email = strtolower(trim((string) (body()['email'] ?? '')));
    $generic = ['ok' => true, 'message' => 'Jika email terdaftar sebagai admin, kode masuk sudah dikirim. Periksa juga folder Spam.'];
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) out(400, ['error' => 'Format email tidak valid.']);
    if (limited('ip:' . client_ip(), 10, 3600) || limited('mail:' . $email, 5, 3600)) out(429, ['error' => 'Terlalu banyak permintaan kode. Coba lagi dalam satu jam.']);
    $admins = array_map('strtolower', (array) cfg()['ADMIN_EMAILS']);
    if (!in_array($email, $admins, true)) out(200, $generic); // jangan bocorkan email mana yang terdaftar

    $code = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    jwrite("$AUTH/otp-" . hash('sha256', $email) . '.json', ['h' => password_hash($code, PASSWORD_DEFAULT), 'exp' => time() + CODE_MINUTES * 60, 'tries' => 0]);

    if (getenv('KB_DEV') === '1') { file_put_contents("$AUTH/dev-code.txt", $code); out(200, $generic); }

    $c = cfg();
    $subject = 'Kode masuk Analitik Keluarga Bertumbuh: ' . $code;
    $msg = "Shalom,\r\n\r\nKode masuk panel Analitik Keluarga Bertumbuh:\r\n\r\n    $code\r\n\r\n"
         . "Kode berlaku " . CODE_MINUTES . " menit dan hanya bisa dipakai sekali.\r\n"
         . "Abaikan email ini jika Anda tidak sedang masuk ke gpib-eirene.org/analitic-apps.\r\n\r\nGPIB Jemaat Eirene";
    $headers = 'From: ' . $c['MAIL_FROM_NAME'] . ' <' . $c['MAIL_FROM'] . ">\r\n"
             . "Reply-To: " . $c['MAIL_FROM'] . "\r\nContent-Type: text/plain; charset=UTF-8\r\nX-Mailer: KeluargaBertumbuh";
    $sent = @mail($email, '=?UTF-8?B?' . base64_encode($subject) . '?=', $msg, $headers, '-f' . $c['MAIL_FROM']);
    if (!$sent) out(500, ['error' => 'Server gagal mengirim email. Hubungi pengelola hosting.']);
    out(200, $generic);
}

if ($action === 'verify' && $method === 'POST') {
    $b = body();
    $email = strtolower(trim((string) ($b['email'] ?? '')));
    $code = preg_replace('/\D/', '', (string) ($b['code'] ?? ''));
    if (limited('verify:' . client_ip(), 20, 3600)) out(429, ['error' => 'Terlalu banyak percobaan. Coba lagi nanti.']);
    $f = "$AUTH/otp-" . hash('sha256', $email) . '.json';
    $o = jread($f);
    if (!$o || $o['exp'] < time()) { @unlink($f); out(401, ['error' => 'Kode tidak berlaku atau sudah kedaluwarsa. Minta kode baru.']); }
    if ($o['tries'] >= 5) { @unlink($f); out(401, ['error' => 'Terlalu banyak kode salah. Minta kode baru.']); }
    if (strlen($code) !== 6 || !password_verify($code, $o['h'])) {
        $o['tries']++; jwrite($f, $o);
        out(401, ['error' => 'Kode salah. Sisa percobaan: ' . (5 - $o['tries']) . '.']);
    }
    @unlink($f);
    $tok = bin2hex(random_bytes(32));
    $exp = time() + SESSION_DAYS * 86400;
    $s = array_filter(jread("$AUTH/sessions.json"), fn($x) => $x['exp'] > time());
    $s[hash('sha256', $tok)] = ['email' => $email, 'exp' => $exp, 'at' => date('c')];
    jwrite("$AUTH/sessions.json", $s);
    set_cookie($tok, $exp);
    out(200, ['ok' => true, 'email' => $email]);
}

if ($action === 'logout' && $method === 'POST') {
    $tok = (string) ($_COOKIE[COOKIE] ?? '');
    $s = jread("$AUTH/sessions.json");
    unset($s[hash('sha256', $tok)]);
    jwrite("$AUTH/sessions.json", $s);
    set_cookie('', time() - 3600);
    out(200, ['ok' => true]);
}

if ($action === 'me') {
    $e = session_email();
    out($e ? 200 : 401, $e ? ['email' => $e] : ['error' => 'Belum masuk.']);
}

if ($action === 'stats') {
    if (!session_email()) out(401, ['error' => 'Belum masuk.']);
    $days = max(7, min(365, (int) ($_GET['days'] ?? 30)));
    $tz = new DateTimeZone('Asia/Jakarta');
    $today = new DateTime('today', $tz);
    $series = [];
    $all = []; $last7 = []; $platform = ['web' => 0, 'android' => 0]; $kids = 0; $membersSum = 0; $membersN = 0;
    $events = ['open' => 0, 'chapter_done' => 0, 'prayer_done' => 0];
    $books = []; $chapters = [];
    for ($i = $days - 1; $i >= 0; $i--) {
        $d = (clone $today)->modify("-$i day")->format('Y-m-d');
        $x = jread("$DATA/stats/$d.json");
        $dev = $x['devices'] ?? [];
        $ev = $x['events'] ?? [];
        $series[] = ['date' => $d, 'active' => count($dev), 'chapters' => (int) ($ev['chapter_done'] ?? 0), 'prayers' => (int) ($ev['prayer_done'] ?? 0)];
        foreach ($dev as $id => $info) {
            $all[$id] = $info;
            if ($i < 7) $last7[$id] = true;
        }
        foreach ($events as $k => $_) $events[$k] += (int) ($ev[$k] ?? 0);
        foreach (($x['books'] ?? []) as $k => $n) $books[$k] = ($books[$k] ?? 0) + $n;
        foreach (($x['chapters'] ?? []) as $k => $n) $chapters[$k] = ($chapters[$k] ?? 0) + $n;
    }
    foreach ($all as $info) {
        $platform[$info['p'] === 'android' ? 'android' : 'web']++;
        if (!empty($info['k'])) $kids++;
        if (!empty($info['m'])) { $membersSum += $info['m']; $membersN++; }
    }
    arsort($books); arsort($chapters);
    out(200, [
        'days' => $days,
        'generated' => (new DateTime('now', $tz))->format('c'),
        'series' => $series,
        'devices' => count($all),
        'active7' => count($last7),
        'activeToday' => end($series)['active'],
        'platform' => $platform,
        'kidMode' => $kids,
        'avgMembers' => $membersN ? round($membersSum / $membersN, 1) : 0,
        'events' => $events,
        'books' => array_slice($books, 0, 11, true),
        'topChapters' => array_slice($chapters, 0, 10, true),
    ]);
}

out(404, ['error' => 'Tidak ditemukan.']);
