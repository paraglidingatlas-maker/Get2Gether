<?php
// Owner page, shared by index.php (log in, page) and api.php (data). Not a page itself.
declare(strict_types=1);
if (count(get_included_files()) === 1) { http_response_code(404); exit; }
require dirname(__DIR__) . '/skjema/lib.php';
header('Cache-Control: no-store'); header('X-Robots-Tag: noindex, nofollow'); header('Referrer-Policy: no-referrer'); header('X-Content-Type-Options: nosniff');
if (!is_dir(DATA)) { http_response_code(503); exit('Not set up'); }

session_save_path(dirp('sessions')); session_name('g2geier');
ini_set('session.gc_maxlifetime', (string)(7 * 86400)); ini_set('session.gc_probability', '1'); ini_set('session.gc_divisor', '50'); ini_set('session.use_strict_mode', '1');
session_set_cookie_params(['lifetime' => 7 * 86400, 'path' => '/eier/', 'secure' => PHP_SAPI !== 'cli-server', 'httponly' => true, 'samesite' => 'Strict']);
session_start();
if (in_array($_GET['lang'] ?? '', ['nb', 'en'], true)) $_SESSION['lang'] = $_GET['lang'];
$en = ($_SESSION['lang'] ?? 'nb') === 'en';
function tt(string $no, string $en_): string { global $en; return $en ? $en_ : $no; }
function e(mixed $s): string { return htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
$_SESSION['csrf'] ??= bin2hex(random_bytes(16)); $csrf = '<input type="hidden" name="csrf" value="' . $_SESSION['csrf'] . '">';
function go(string $q = ''): never { header('Location: ./' . $q, true, 303); exit; }
function acc(): ?array { $f = DATA . '/eier.json'; return is_file($f) ? json_decode((string)file_get_contents($f), true) : null; }
function setpw(string $p): void { $f = DATA . '/eier.json'; file_put_contents($f, json_encode(['hash' => password_hash($p, PASSWORD_DEFAULT), 'v' => bin2hex(random_bytes(8))]), LOCK_EX); chmod($f, 0600); }
function signin(): void { session_regenerate_id(true); $_SESSION['v'] = acc()['v']; $_SESSION['seen'] = time(); $_SESSION['csrf'] = bin2hex(random_bytes(16)); }
/** Counts wrong passwords: 8 an hour from one address, 60 an hour in all. The address is stored only as a scrambled code. */
function tries(bool $add = false): bool {
    $ok = true; foreach ([['a' . ($_SERVER['REMOTE_ADDR'] ?? ''), 8], ['all', 60]] as [$k, $max]) {
        $f = dirp('limit') . '/eier-' . substr(hash_hmac('sha256', $k . date('YmdH'), (string)(cfg()['secret'] ?? 'x')), 0, 24);
        $n = is_file($f) ? (int)file_get_contents($f) : 0; if ($add) file_put_contents($f, (string)($n + 1), LOCK_EX); if ($n >= $max) $ok = false;
    } return $ok;
}
function pw_ok(string $p): bool { return mb_strlen($p) >= 12 && strlen($p) <= 72; }

$acc = acc(); $in = $acc && hash_equals($acc['v'], (string)($_SESSION['v'] ?? '')) && time() - ($_SESSION['seen'] ?? 0) < 7 * 86400;
