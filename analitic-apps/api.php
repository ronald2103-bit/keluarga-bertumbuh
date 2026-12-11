<?php
/**
 * Analitik Keluarga Bertumbuh — API panel admin (gpib-eirene.org/analitic-apps).
 *
 * Login tanpa password: kode 6 angka dikirim ke email admin yang terdaftar.
 *   POST ?action=request  {email}        -> kirim kode (berlaku 10 menit)
 *   POST ?action=verify   {email, code}  -> sesi 7 hari (cookie HttpOnly)
 *   POST ?action=pin_login {email, pin}  -> masuk dengan PIN 6 angka (dibuat setelah login kode email)
 *   POST ?action=pin_set   {pin}         -> buat/ubah PIN (harus sudah masuk)
 *   GET  ?action=me | ?action=apps | ?action=stats&app=<id>&days=30 | POST ?action=logout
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

function start_session(string $email): void {
    global $AUTH;
    $tok = bin2hex(random_bytes(32));
    $exp = time() + SESSION_DAYS * 86400;
    $s = array_filter(jread("$AUTH/sessions.json"), fn($x) => $x['exp'] > time());
    $s[hash('sha256', $tok)] = ['email' => $email, 'exp' => $exp, 'at' => date('c')];
    jwrite("$AUTH/sessions.json", $s);
    set_cookie($tok, $exp);
}
function pin_file(string $email): string { global $AUTH; return "$AUTH/pin-" . hash('sha256', strtolower($email)) . '.json'; }
function is_admin(string $email): bool { return in_array(strtolower($email), array_map('strtolower', (array) cfg()['ADMIN_EMAILS']), true); }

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
    // Login lewat kode email juga membuka PIN yang terkunci
    $pf = pin_file($email);
    if (is_file($pf)) { $p = jread($pf); $p['fails'] = 0; $p['locked'] = false; jwrite($pf, $p); }
    start_session($email);
    out(200, ['ok' => true, 'email' => $email, 'hasPin' => is_file($pf) && !empty(jread($pf)['h'])]);
}

if ($action === 'pin_login' && $method === 'POST') {
    $b = body();
    $email = strtolower(trim((string) ($b['email'] ?? '')));
    $pin = preg_replace('/\D/', '', (string) ($b['pin'] ?? ''));
    $generic = 'Email atau PIN salah, atau PIN belum dibuat. Masuk dengan kode email.';
    if (limited('pin-ip:' . client_ip(), 15, 3600)) out(429, ['error' => 'Terlalu banyak percobaan. Coba lagi dalam satu jam atau masuk dengan kode email.']);
    if (!filter_var($email, FILTER_VALIDATE_EMAIL) || strlen($pin) !== 6 || !is_admin($email)) out(401, ['error' => $generic]);
    $pf = pin_file($email);
    $p = jread($pf);
    if (empty($p['h'])) out(401, ['error' => $generic]);
    if (!empty($p['locked'])) out(423, ['error' => 'PIN terkunci karena terlalu banyak salah. Masuk dengan kode email untuk membukanya.']);
    if (!password_verify($pin, $p['h'])) {
        $p['fails'] = (int) ($p['fails'] ?? 0) + 1;
        if ($p['fails'] >= 5) $p['locked'] = true;
        jwrite($pf, $p);
        out(401, ['error' => $p['locked'] ? 'PIN terkunci karena 5 kali salah. Masuk dengan kode email untuk membukanya.' : 'PIN salah. Sisa percobaan: ' . (5 - $p['fails']) . '.']);
    }
    $p['fails'] = 0; jwrite($pf, $p);
    start_session($email);
    out(200, ['ok' => true, 'email' => $email, 'hasPin' => true]);
}

if ($action === 'pin_set' && $method === 'POST') {
    $email = session_email();
    if (!$email) out(401, ['error' => 'Belum masuk.']);
    $pin = preg_replace('/\D/', '', (string) (body()['pin'] ?? ''));
    if (strlen($pin) !== 6) out(400, ['error' => 'PIN harus 6 angka.']);
    if (preg_match('/^(\d)\1{5}$/', $pin) || in_array($pin, ['123456', '654321', '012345', '123123'], true)) out(400, ['error' => 'PIN terlalu mudah ditebak. Pilih 6 angka lain.']);
    jwrite(pin_file($email), ['h' => password_hash($pin, PASSWORD_DEFAULT), 'fails' => 0, 'locked' => false, 'at' => date('c')]);
    out(200, ['ok' => true]);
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
    out($e ? 200 : 401, $e ? ['email' => $e, 'hasPin' => !empty(jread(pin_file($e))['h'])] : ['error' => 'Belum masuk.']);
}

/* ---------- Data per aplikasi ---------- */
function apps(): array {
    $c = cfg();
    $list = !empty($c['APPS']) ? $c['APPS'] : (include __DIR__ . '/apps.php');
    return array_values(array_filter($list, fn($a) => preg_match('/^[a-z0-9-]{2,40}$/', (string) ($a['id'] ?? ''))));
}
function app_by_id(string $id): ?array { foreach (apps() as $a) if ($a['id'] === $id) return $a; return null; }
function public_app(array $a): array {
    return ['id' => $a['id'], 'name' => $a['name'], 'desc' => $a['desc'] ?? '', 'url' => $a['url'] ?? '', 'kind' => $a['kind'] ?? 'generic',
            'icon' => !empty($a['icon']) ? 'icons/' . basename((string) $a['icon']) : '', 'color' => $a['color'] ?? '#1f7a74', 'repo' => $a['repo'] ?? ''];
}

/** Mengumpulkan statistik $days hari terakhir untuk satu aplikasi. */
function collect_stats(array $app, int $days): array {
    global $DATA;
    $dir = $DATA . '/' . trim((string) $app['data'], '/');
    $tz = new DateTimeZone('Asia/Jakarta');
    $today = new DateTime('today', $tz);
    $series = []; $all = []; $last7 = []; $events = []; $labels = [];
    $books = []; $chapters = []; $kids = 0; $mSum = 0; $mN = 0;
    for ($i = $days - 1; $i >= 0; $i--) {
        $d = (clone $today)->modify("-$i day")->format('Y-m-d');
        $x = jread("$dir/$d.json");
        $dev = $x['devices'] ?? [];
        $ev = $x['events'] ?? [];
        $acts = 0;
        foreach ($ev as $k => $n) { $events[$k] = ($events[$k] ?? 0) + (int) $n; if ($k !== 'open') $acts += (int) $n; }
        $series[] = ['date' => $d, 'active' => count($dev), 'actions' => $acts,
                     'chapters' => (int) ($ev['chapter_done'] ?? 0), 'prayers' => (int) ($ev['prayer_done'] ?? 0)];
        foreach ($dev as $id => $info) { $all[$id] = $info; if ($i < 7) $last7[$id] = true; }
        foreach (($x['books'] ?? []) as $k => $n) $books[$k] = ($books[$k] ?? 0) + $n;
        foreach (($x['chapters'] ?? []) as $k => $n) $chapters[$k] = ($chapters[$k] ?? 0) + $n;
        foreach (($x['labels'] ?? []) as $e => $ls) foreach ($ls as $l => $n) $labels["$e · $l"] = ($labels["$e · $l"] ?? 0) + $n;
    }
    $platform = ['web' => 0, 'android' => 0];
    foreach ($all as $info) {
        $platform[($info['p'] ?? '') === 'android' ? 'android' : 'web']++;
        if (!empty($info['k'])) $kids++;
        if (!empty($info['m'])) { $mSum += $info['m']; $mN++; }
    }
    arsort($events); arsort($books); arsort($chapters); arsort($labels);
    $lastActive = null;
    for ($j = count($series) - 1; $j >= 0; $j--) if ($series[$j]['active']) { $lastActive = $series[$j]['date']; break; }
    return [
        'days' => $days, 'series' => $series, 'devices' => count($all), 'active7' => count($last7),
        'activeToday' => end($series)['active'], 'platform' => $platform, 'events' => $events,
        'lastActive' => $lastActive,
        'kidMode' => $kids, 'avgMembers' => $mN ? round($mSum / $mN, 1) : 0,
        'books' => array_slice($books, 0, 11, true), 'topChapters' => array_slice($chapters, 0, 10, true),
        'labels' => array_slice($labels, 0, 12, true),
    ];
}

if ($action === 'apps') {
    if (!session_email()) out(401, ['error' => 'Belum masuk.']);
    $list = [];
    foreach (apps() as $a) {
        $st = collect_stats($a, 14);
        $list[] = public_app($a) + ['active7' => $st['active7'], 'activeToday' => $st['activeToday'], 'devices14' => $st['devices'],
                                     'lastActive' => $st['lastActive'], 'spark' => array_column($st['series'], 'active')];
    }
    out(200, ['apps' => $list, 'generated' => (new DateTime('now', new DateTimeZone('Asia/Jakarta')))->format('c')]);
}

if ($action === 'stats') {
    if (!session_email()) out(401, ['error' => 'Belum masuk.']);
    $app = app_by_id((string) ($_GET['app'] ?? 'keluarga-bertumbuh'));
    if (!$app) out(404, ['error' => 'Aplikasi tidak dikenal.']);
    $days = max(7, min(365, (int) ($_GET['days'] ?? 30)));
    out(200, ['app' => public_app($app), 'generated' => (new DateTime('now', new DateTimeZone('Asia/Jakarta')))->format('c')] + collect_stats($app, $days));
}

out(404, ['error' => 'Tidak ditemukan.']);
