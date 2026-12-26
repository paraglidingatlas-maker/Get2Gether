<?php
// Owner page: log in, see requests and booked dates. Customer data stays in ../g2g-data, outside the web folder. No scripts on the page.
declare(strict_types=1);
require dirname(__DIR__) . '/skjema/lib.php';
const SETUP = '02c2425441316a994f442430857a3b1bdbff740ac1c2b21e6bcfd4c70c9431ac';   // hash of the one-time set-up link; it only works while no password exists
header("Content-Security-Policy: default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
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
$post = $_SERVER['REQUEST_METHOD'] === 'POST'; $act = $post ? (string)($_POST['a'] ?? '') : ''; $err = '';
if ($post && !hash_equals($_SESSION['csrf'], (string)($_POST['csrf'] ?? ''))) go();
$setup = !$acc && hash_equals(SETUP, hash('sha256', (string)($_REQUEST['start'] ?? '')));
// "Forgot password": a link by e-mail to the venue's own mailbox, valid once and for 30 minutes. Only a scrambled copy is stored.
$rf = DATA . '/eier-reset.json'; $rj = is_file($rf) ? json_decode((string)file_get_contents($rf), true) : null; $key = is_string($_REQUEST['reset'] ?? null) ? $_REQUEST['reset'] : '';
$reset = $acc && $key !== '' && is_array($rj) && $rj['until'] > time() && hash_equals($rj['hash'], hash('sha256', $key)); $sent = false;
if ($act === 'forgot' && $acc) {
    $lf = dirp('limit') . '/glemt-' . date('YmdH'); $n = is_file($lf) ? (int)file_get_contents($lf) : 0;
    if ($n >= 3) $err = tt('Det er allerede sendt flere e-poster. Sjekk innboksen, eller vent en time.', 'Several emails have already been sent. Check the inbox, or wait an hour.');
    else {
        file_put_contents($lf, (string)($n + 1), LOCK_EX); $k = bin2hex(random_bytes(24)); file_put_contents($rf, json_encode(['hash' => hash('sha256', $k), 'until' => time() + 1800]), LOCK_EX); chmod($rf, 0600);
        $u = rtrim((string)(cfg()['site'] ?? 'https://get2gether.no'), '/') . "/eier/?reset=$k" . ($en ? '&lang=en' : '');
        $sent = mail_out((string)cfg()['owner'], tt('Nytt passord til eiersiden', 'New password for the owner page'), tt("Noen har bedt om nytt passord til eiersiden.\n\nVelg nytt passord her (gjelder i 30 minutter):\n$u\n\nVar det ikke dere? Da kan dere se bort fra denne e-posten. Det gamle passordet gjelder fortsatt.\n", "Someone asked for a new password for the owner page.\n\nChoose a new password here (valid for 30 minutes):\n$u\n\nWasn't it you? Then ignore this email. The old password still works.\n"));
        if (!$sent) { @unlink($rf); $err = tt('E-posten kunne ikke sendes. Prøv igjen senere.', 'The email could not be sent. Try again later.'); }
    }
}
if (!$reset && $key !== '' && $act === '') $err = tt('Lenken er brukt eller for gammel. Be om en ny.', 'The link is used or too old. Ask for a new one.');

if ($act === 'setup' && ($setup || $reset)) {
    $p = (string)($_POST['p'] ?? '');
    if (!pw_ok($p)) $err = tt('Passordet må ha minst 12 tegn.', 'The password needs at least 12 characters.');
    elseif ($p !== (string)($_POST['p2'] ?? '')) $err = tt('De to passordene er ikke like.', 'The two passwords are not the same.');
    else { setpw($p); @unlink($rf); signin(); go(); }
}
if ($act === 'login' && $acc) {
    if (!tries()) $err = tt('For mange forsøk. Vent en time.', 'Too many tries. Wait an hour.');
    elseif (password_verify((string)($_POST['p'] ?? ''), $acc['hash'])) { signin(); go(); }
    else { tries(true); $err = tt('Feil passord.', 'Wrong password.'); }
}

$ST = ['new' => tt('Venter på svar', 'Waiting for an answer'), 'answered' => tt('Besvart', 'Answered'), 'booked' => tt('Booket / reservert', 'Booked / reserved'), 'confirmed' => tt('Bekreftet', 'Confirmed'), 'closed' => tt('Ikke noe av', 'Not going ahead')];
$TYPES = ['Bryllup' => 'Wedding', 'Mehndi / henna' => 'Mehndi / henna', 'Konsert / kultur' => 'Concert / culture', 'Firmafest' => 'Company party', 'Privat selskap' => 'Private party'];
$GUESTS = ['Opptil 100', '100–200', '200–500', '500–800', '800–1 100', 'Over 1 100']; $HALLS = ['Royal Banquet', 'Celebration Hub', 'Lotus'];
$SRC = ['web' => tt('Nettsiden', 'Website'), 'phone' => tt('Telefon', 'Phone'), 'whatsapp' => 'WhatsApp', 'other' => tt('Annet', 'Other')];
$st = fn(array $r): string => isset($ST[$r['status']]) ? $r['status'] : 'new';   // mail_failed counts as waiting
function isday(string $d): bool { return (bool)preg_match('/^(\d{4})-(\d\d)-(\d\d)$/', $d, $m) && checkdate((int)$m[2], (int)$m[3], (int)$m[1]); }

if ($in && $post) {
    $_SESSION['seen'] = time(); $back = '?p=' . rawurlencode((string)($_POST['back'] ?? 'month'));
    $g = fn(string $k, int $m): string => line(is_string($_POST[$k] ?? null) ? $_POST[$k] : '', $m);
    if ($act === 'logout') { $_SESSION = []; session_destroy(); go(); }
    if ($act === 'password') {
        if (!tries() || !password_verify((string)($_POST['old'] ?? ''), $acc['hash'])) { tries(true); $_SESSION['msg'] = tt('Det gamle passordet var feil. Ingenting er endret.', 'The old password was wrong. Nothing was changed.'); }
        elseif (!pw_ok((string)($_POST['p'] ?? ''))) $_SESSION['msg'] = tt('Det nye passordet må ha minst 12 tegn.', 'The new password needs at least 12 characters.');
        else { setpw((string)$_POST['p']); signin(); $_SESSION['msg'] = tt('Passordet er endret.', 'The password is changed.'); }
        go();
    }
    if (in_array($act, ['save', 'delete'], true) && ($r = load((string)($_POST['id'] ?? '')))) {
        if ($act === 'delete') { if (($_POST['sure'] ?? '') === '1') { unlink(DATA . "/requests/{$r['id']}.json"); $_SESSION['msg'] = tt('Slettet.', 'Deleted.'); } }
        else {
            $new = (string)($_POST['status'] ?? ''); if (isset($ST[$new]) && $new !== $st($r)) $r['status'] = $new;
            $r['note'] = trim(mb_substr(preg_replace('/[^\P{C}\n]+/u', '', (string)($_POST['note'] ?? '')) ?? '', 0, 3000));
            $_SESSION['msg'] = save($r) ? tt('Lagret.', 'Saved.') : tt('Kunne ikke lagre. Prøv igjen.', 'Could not save. Try again.');
        }
        go($back);
    }
    if ($act === 'add') {
        $day = $g('day', 10); $name = $g('name', 100);
        if ($name === '' || ($day !== '' && !isday($day))) { $_SESSION['msg'] = tt('Skriv inn et navn.', 'Enter a name.'); go($back); }
        $one = fn(string $k, array $ok): string => in_array($g($k, 40), $ok, true) ? $g($k, 40) : '';
        $r = ['id' => date('Ymd') . '-' . bin2hex(random_bytes(6)), 'at' => date('Y-m-d H:i'), 'ts' => time(), 'status' => isset($ST[$g('status', 10)]) ? $g('status', 10) : 'new', 'reminded' => true, 'lang' => 'nb', 'mode' => 'date',
            'src' => $one('src', array_keys($SRC)) ?: 'other', 'day' => $day, 'wait' => false, 'type' => $one('type', array_keys($TYPES)), 'guests' => $one('guests', $GUESTS), 'hall' => $one('hall', $HALLS), 'pkg' => '', 'scene' => '', 'det' => [], 'visit' => [],
            'name' => $name, 'phone' => $g('phone', 30), 'email' => filter_var($g('email', 150), FILTER_VALIDATE_EMAIL) ?: '', 'msg' => '', 'note' => $g('note', 1000), 'text' => "Lagt inn for hånd\n\nNavn: $name"];
        $_SESSION['msg'] = save($r) ? tt('Lagt til.', 'Added.') : tt('Kunne ikke lagre. Prøv igjen.', 'Could not save. Try again.'); go($back);
    }
    go();
}

$MON = $en ? ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] : ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'];
$WD = $en ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] : ['man', 'tir', 'ons', 'tor', 'fre', 'lør', 'søn'];
$nice = function (string $d) use ($MON, $WD, $en): string { $t = strtotime($d); return $WD[(int)date('N', $t) - 1] . ' ' . date('j', $t) . ($en ? ' ' : '. ') . $MON[(int)date('n', $t) - 1] . ' ' . date('Y', $t); };
$ago = function (int $ts): string { $h = intdiv(time() - $ts, 3600); return $h < 1 ? tt('under en time', 'under an hour') : ($h < 48 ? "$h " . ($h === 1 ? tt('time', 'hour') : tt('timer', 'hours')) : intdiv($h, 24) . ' ' . tt('dager', 'days')); };
?><!DOCTYPE html><html lang="<?= $en ? 'en' : 'nb' ?>"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title><?= tt('Eierside', 'Owner page') ?> – Get2Gether</title>
<meta name="theme-color" content="#0E0B0A"><link rel="icon" href="ikon-180.png"><link rel="apple-touch-icon" href="ikon-180.png"><link rel="manifest" href="app.webmanifest"><link rel="stylesheet" href="eier.css?v=3"></head><body>
<?php $langs = '<nav class="lang" aria-label="Språk / Language"><a href="?lang=nb' . ($setup ? '&amp;start=' . e($_REQUEST['start']) : '') . '"' . ($en ? '' : ' aria-current="true"') . '>NO</a><a href="?lang=en' . ($setup ? '&amp;start=' . e($_REQUEST['start']) : '') . '"' . ($en ? ' aria-current="true"' : '') . '>EN</a></nav>';
if (!$in || $reset): $choose = $setup || $reset; ?>
<main class="door"><?= $langs ?><img src="../assets/logo-champagne.png" width="220" height="72" alt="Get2Gether">
<?php if ($choose): ?><h1><?= tt('Velg passord', 'Choose a password') ?></h1><p><?= tt('Minst 12 tegn. Tre–fire tilfeldige ord fungerer fint.', 'At least 12 characters. Three or four random words work well.') ?></p>
<?php elseif ($acc): ?><h1><?= tt('Logg inn', 'Log in') ?></h1><?php else: ?><h1><?= tt('Ikke klar ennå', 'Not ready yet') ?></h1><p><?= tt('Åpne lenken du har fått for å velge passord.', 'Open the link you were given to choose a password.') ?></p><?php endif;
if ($err) echo '<p class="err" role="alert">' . e($err) . '</p>';
if ($choose || $acc): ?><form method="post" action="./"><?= $csrf ?><input type="hidden" name="a" value="<?= $choose ? 'setup' : 'login' ?>"><?php if ($reset): ?><input type="hidden" name="reset" value="<?= e($key) ?>"><?php elseif ($setup): ?><input type="hidden" name="start" value="<?= e($_REQUEST['start']) ?>"><?php endif; ?><input class="vh" type="text" name="u" value="eier" autocomplete="username" tabindex="-1" aria-hidden="true" readonly>
<label><?= tt('Passord', 'Password') ?><input type="password" name="p" required autofocus autocomplete="<?= $choose ? 'new-password' : 'current-password' ?>"></label>
<?php if ($choose): ?><label><?= tt('Passord en gang til', 'Password once more') ?><input type="password" name="p2" required autocomplete="new-password"></label><?php endif; ?>
<button><?= $choose ? tt('Lagre og logg inn', 'Save and log in') : tt('Logg inn', 'Log in') ?></button></form><?php endif; if ($sent): echo '<p class="good" role="status">' . tt('Vi har sendt en lenke til booking@get2gether.no. Den gjelder i 30 minutter.', 'We have sent a link to booking@get2gether.no. It is valid for 30 minutes.') . '</p>'; elseif ($acc && !$choose): ?><form method="post" action="./"><?= $csrf ?><input type="hidden" name="a" value="forgot"><button class="plain"><?= tt('Glemt passord?', 'Forgot password?') ?></button></form><?php endif; ?></main></body></html>
<?php exit; endif;

// ---- data
$_SESSION['seen'] = time();
$all = []; foreach (glob(DATA . '/requests/*.json') ?: [] as $f) { $r = json_decode((string)file_get_contents($f), true); if (is_array($r) && isset($r['id'], $r['ts'])) $all[] = $r; }
usort($all, fn($a, $b) => $b['ts'] <=> $a['ts']);
$waiting = array_reverse(array_filter($all, fn($r) => $st($r) === 'new'));   // longest wait first
$p = in_array($_GET['p'] ?? '', ['week', 'month', 'year', 'all'], true) ? $_GET['p'] : 'month';
$from = ['week' => strtotime('monday this week'), 'month' => strtotime(date('Y-m-01')), 'year' => strtotime(date('Y-01-01')), 'all' => 0][$p];
$per = array_values(array_filter($all, fn($r) => $r['ts'] >= $from));
$PN = ['week' => tt('Denne uken', 'This week'), 'month' => tt('Denne måneden', 'This month'), 'year' => tt('I år', 'This year'), 'all' => tt('Alt', 'All')];
$av = json_decode((string)@file_get_contents(dirname(__DIR__) . '/assets/availability.json'), true)['dates'] ?? null; $today = date('Y-m-d');
$booked = []; foreach ($av ?? [] as $d => $c) if ($d >= $today) $booked[$d] = (int)$c; 
$res = []; foreach ($all as $r) if (($d = $r['day'] ?? '') >= $today) { if ($st($r) === 'confirmed') $booked[$d] ??= 100; elseif ($st($r) === 'booked') $res[$d] = true; }   // confirmed = red, booked or reserved = blue
ksort($booked); $res = array_diff_key($res, $booked);
$ask = []; foreach ($all as $r) if (($r['day'] ?? '') >= $today && in_array($st($r), ['new', 'answered'], true)) $ask[$r['day']] = ($ask[$r['day']] ?? 0) + 1;
$sat = []; for ($t = strtotime('saturday', strtotime('today')); $t < strtotime('+6 months'); $t = strtotime('+7 days', $t)) if (!isset($booked[date('Y-m-d', $t)]) && !isset($res[date('Y-m-d', $t)])) $sat[] = date('Y-m-d', $t);
$hits = ['view' => 0, 'sent' => 0, 'wa' => 0, 'call' => 0]; $counted = false;
foreach (glob(DATA . '/teller/*.json') ?: [] as $f) foreach (json_decode((string)file_get_contents($f), true) ?: [] as $d => $c) { $counted = true; if (strtotime((string)$d) >= $from) foreach ($hits as $k => $_) $hits[$k] += (int)($c[$k] ?? 0); }
$opt = function (array $o, string $sel = '', bool $empty = true) { $h = $empty ? '<option value="">–</option>' : ''; foreach ($o as $v => $l) $h .= '<option value="' . e($v) . '"' . ((string)$v === $sel ? ' selected' : '') . '>' . e($l) . '</option>'; return $h; };
$tyl = $en ? $TYPES : array_combine(array_keys($TYPES), array_keys($TYPES));

$card = function (array $r) use ($st, $ST, $SRC, $tyl, $nice, $ago, $csrf, $p, $opt): void {
    $s = $st($r); $tel = preg_replace('/[^\d+]/', '', (string)($r['phone'] ?? '')); $wa = ltrim(preg_replace('/^00/', '', $tel), '+'); if (strlen($wa) === 8) $wa = "47$wa";
    $late = $s === 'new' && time() - $r['ts'] > 20 * 3600; $what = ($r['mode'] ?? '') === 'visit' ? tt('Visning', 'Viewing') : ($r['day'] ? $nice($r['day']) : tt('Ingen dato', 'No date')); ?>
<details class="req s-<?= $s ?>"><summary><span class="who"><b><?= e($r['name']) ?></b><span><?= e($what) ?><?= $r['type'] ? ' · ' . e($tyl[$r['type']] ?? $r['type']) : '' ?><?= $r['guests'] ? ' · ' . e($r['guests']) . ' ' . tt('gjester', 'guests') : '' ?></span></span>
<span class="tag<?= $late ? ' late' : '' ?>"><?= $s === 'new' ? tt('Ventet ', 'Waited ') . $ago($r['ts']) : e($ST[$s]) ?></span></summary><div class="in">
<p class="acts"><?php if ($tel): ?><a class="btn" href="tel:<?= e($tel) ?>"><?= tt('Ring', 'Call') ?></a><a class="btn" href="https://wa.me/<?= e($wa) ?>" target="_blank" rel="noopener">WhatsApp</a><?php endif; if ($r['email']): ?><a class="btn" href="mailto:<?= e($r['email']) ?>"><?= tt('E-post', 'Email') ?></a><?php endif; ?></p>
<dl><?php foreach ([tt('Mottatt', 'Received') => $r['at'] . ' · ' . ($SRC[$r['src'] ?? 'web'] ?? ''), tt('Telefon', 'Phone') => $r['phone'], tt('E-post', 'Email') => $r['email'], tt('Sal', 'Hall') => ['Mahal' => 'Royal Banquet', 'Nordlys' => 'Celebration Hub'][$r['hall']] ?? $r['hall'], tt('Pakke', 'Package') => $r['pkg'], tt('Scene', 'Stage') => ['elfenben' => 'Elfenben og gull', 'krystall' => 'Krystallhagen', 'roser' => 'Røde roser', 'mehndi' => 'Mehndi-huske', 'mesob' => 'Mesob'][$r['scene']] ?? '', tt('Detaljer', 'Details') => implode(', ', $r['det'] ?? []), tt('Visning passer', 'Viewing suits') => implode(', ', $r['visit'] ?? []), tt('Venteliste', 'Waiting list') => $r['wait'] ? tt('ja', 'yes') : '', tt('Språk', 'Language') => $r['lang'] === 'en' ? tt('engelsk', 'English') : tt('norsk', 'Norwegian'), tt('Melding', 'Message') => $r['msg']] as $k => $v) if ((string)$v !== '') echo '<div><dt>' . e($k) . '</dt><dd>' . nl2br(e($v)) . '</dd></div>'; ?></dl>
<form method="post" action="./"><?= $csrf ?><input type="hidden" name="a" value="save"><input type="hidden" name="id" value="<?= e($r['id']) ?>"><input type="hidden" name="back" value="<?= $p ?>">
<label><?= tt('Status', 'Status') ?><select name="status"><?= $opt($ST, $s, false) ?></select></label><label><?= tt('Notat (bare for dere)', 'Note (only for you)') ?><textarea name="note" rows="3"><?= e($r['note'] ?? '') ?></textarea></label><button><?= tt('Lagre', 'Save') ?></button></form>
<details class="del"><summary><?= tt('Slett', 'Delete') ?></summary><form method="post" action="./"><?= $csrf ?><input type="hidden" name="a" value="delete"><input type="hidden" name="id" value="<?= e($r['id']) ?>"><input type="hidden" name="back" value="<?= $p ?>"><label class="chk"><input type="checkbox" name="sure" value="1" required> <?= tt('Ja, slett for godt', 'Yes, delete for good') ?></label><button class="danger"><?= tt('Slett', 'Delete') ?></button></form></details></div></details>
<?php };
$next = array_key_first($booked); ?>
<header><img src="../assets/logo-champagne.png" width="132" height="43" alt="Get2Gether"><nav class="jump"><a href="#sporsmal"><?= tt('Forespørsler', 'Requests') ?></a><a href="#kalender"><?= tt('Kalender', 'Calendar') ?></a><a href="#nettsiden"><?= tt('Nettsiden', 'Website') ?></a></nav><?= $langs ?></header>
<main><h1 class="vh"><?= tt('Eierside', 'Owner page') ?></h1>
<?php if (!empty($_SESSION['msg'])) { echo '<p class="msg" role="status">' . e($_SESSION['msg']) . '</p>'; unset($_SESSION['msg']); } ?>
<section class="tiles"><a href="#venter" class="<?= $waiting ? 'hot' : '' ?>"><b><?= count($waiting) ?></b><?= tt('venter på svar', 'waiting for an answer') ?></a>
<a href="#sporsmal"><b><?= count($per) ?></b><?= tt('forespørsler', 'requests') ?> · <?= mb_strtolower($PN[$p]) ?></a>
<a href="#kalender"><b><?= $av === null ? '?' : count($booked) ?></b><?= tt('bekreftede datoer framover', 'confirmed dates ahead') ?></a>
<a href="#ledig"><b><?= $av === null ? '?' : count($sat) ?></b><?= tt('ledige lørdager neste 6 md.', 'free Saturdays, next 6 months') ?></a></section>

<section id="venter"><h2><?= tt('Venter på svar', 'Waiting for an answer') ?></h2><?php if (!$waiting) echo '<p class="none">' . tt('Ingen venter. Alt er besvart.', 'Nobody is waiting. Everything is answered.') . '</p>'; foreach ($waiting as $r) $card($r); ?></section>

<section id="sporsmal"><h2><?= tt('Forespørsler', 'Requests') ?></h2><nav class="per"><?php foreach ($PN as $k => $l) echo '<a href="?p=' . $k . '#sporsmal"' . ($k === $p ? ' aria-current="true"' : '') . '>' . $l . '</a>'; ?></nav>
<?php if ($per): $cnt = array_count_values(array_map($st, $per)); $ty = array_count_values(array_filter(array_column($per, 'type'))); arsort($ty); ?>
<div class="sum"><ul><?php foreach ($ST as $k => $l) echo '<li><b>' . ($cnt[$k] ?? 0) . '</b> ' . $l . '</li>'; ?></ul><?php if ($ty): ?><ul class="bars"><?php foreach ($ty as $k => $n) echo '<li><span>' . e($tyl[$k] ?? $k) . '</span><meter min="0" max="' . max($ty) . '" value="' . $n . '"></meter><b>' . $n . '</b></li>'; ?></ul><?php endif; ?></div>
<?php $rest = array_filter($per, fn($r) => $st($r) !== 'new'); foreach ($rest as $r) $card($r); echo $rest ? '' : '<p class="none">' . tt('De som venter, står øverst.', 'Those waiting are listed above.') . '</p>'; else: echo '<p class="none">' . tt('Ingen forespørsler i denne perioden.', 'No requests in this period.') . '</p>'; endif; ?>
<details class="add"><summary><?= tt('Legg til en forespørsel fra telefon eller WhatsApp', 'Add a request from phone or WhatsApp') ?></summary><form method="post" action="./" class="grid"><?= $csrf ?><input type="hidden" name="a" value="add"><input type="hidden" name="back" value="<?= $p ?>">
<label><?= tt('Navn', 'Name') ?><input name="name" required maxlength="100"></label><label><?= tt('Telefon', 'Phone') ?><input name="phone" type="tel" maxlength="30"></label><label><?= tt('E-post', 'Email') ?><input name="email" type="email" maxlength="150"></label><label><?= tt('Dato', 'Date') ?><input name="day" type="date"></label>
<label><?= tt('Feiring', 'Celebration') ?><select name="type"><?= $opt($tyl) ?></select></label><label><?= tt('Gjester', 'Guests') ?><select name="guests"><?= $opt(array_combine($GUESTS, $GUESTS)) ?></select></label><label><?= tt('Sal', 'Hall') ?><select name="hall"><?= $opt(array_combine($HALLS, $HALLS)) ?></select></label><label><?= tt('Kom fra', 'Came from') ?><select name="src"><?= $opt(array_diff_key($SRC, ['web' => 1]), 'phone', false) ?></select></label>
<label>Status<select name="status"><?= $opt($ST, 'new', false) ?></select></label><label class="wide"><?= tt('Notat', 'Note') ?><input name="note" maxlength="1000"></label><button><?= tt('Legg til', 'Add') ?></button></form></details></section>

<section id="kalender"><h2><?= tt('Kalender', 'Calendar') ?></h2><?php if ($av === null): ?><p class="none"><?= tt('Kalenderen kunne ikke leses nå.', 'The calendar could not be read now.') ?></p><?php else: ?>
<p class="key"><span class="k red"></span><?= tt('Bekreftet', 'Confirmed') ?> <span class="k blue"></span><?= tt('Booket / reservert', 'Booked / reserved') ?> <span class="k ask"></span><?= tt('Forespørsel', 'Request') ?></p>
<p class="small"><?= tt('En dato er farget når minst én sal er tatt. Andre saler kan være ledige. Status du setter her, endrer ikke kalenderen på nettsiden.', 'A date is coloured when at least one hall is taken. Other halls may be free. A status you set here does not change the website’s calendar.') ?></p>
<?php $month = function (int $o) use ($MON, $WD, $booked, $res, $ask, $today): void { $f = strtotime(date('Y-m-01') . " +$o months"); echo '<table><caption>' . $MON[(int)date('n', $f) - 1] . ' ' . date('Y', $f) . '</caption><thead><tr>'; foreach ($WD as $w) echo '<th scope="col">' . $w . '</th>'; echo '</tr></thead><tbody><tr>' . str_repeat('<td></td>', $c = (int)date('N', $f) - 1);
    for ($i = 1; $i <= (int)date('t', $f); $i++, $c++) { if ($c === 7) { echo '</tr><tr>'; $c = 0; } $d = date('Y-m-', $f) . sprintf('%02d', $i); $k = ($d < $today ? 'past ' : '') . (isset($booked[$d]) ? 'red ' : (isset($res[$d]) ? 'blue ' : '')) . (isset($ask[$d]) ? 'ask ' : '') . ($d === $today ? 'now' : '');
        $say = (isset($booked[$d]) ? ', ' . tt('bekreftet', 'confirmed') : (isset($res[$d]) ? ', ' . tt('booket eller reservert', 'booked or reserved') : '')) . (isset($ask[$d]) ? ', ' . tt('forespørsel', 'request') : ''); echo '<td class="' . trim($k) . '"><span>' . $i . '</span>' . ($say ? '<span class="vh">' . $say . '</span>' : '') . '</td>'; } echo str_repeat('<td></td>', 7 - $c) . '</tr></tbody></table>'; }; ?>
<div class="cal"><?php for ($o = 0; $o < 6; $o++) $month($o); ?></div><details class="more"><summary><?= tt('Vis 12 måneder til', 'Show 12 more months') ?></summary><div class="cal"><?php for ($o = 6; $o < 18; $o++) $month($o); ?></div></details>
<h3 id="ledig"><?= tt('Ledige lørdager', 'Free Saturdays') ?></h3><p class="small"><?= tt('Ingen booking i noen sal, neste 6 måneder.', 'No booking in any hall, next 6 months.') ?></p><ul class="sat"><?php foreach ($sat as $d) echo '<li' . (isset($ask[$d]) ? ' class="ask"' : '') . '>' . date('j', strtotime($d)) . ($en ? ' ' : '. ') . mb_substr($MON[(int)date('n', strtotime($d)) - 1], 0, 3) . '</li>'; ?></ul><?php endif; ?></section>

<section id="nettsiden"><h2><?= tt('Nettsiden', 'Website') ?></h2><?php if (!$counted): ?><p class="none"><?= tt('Tellingen starter når bookingskjemaet slås på.', 'Counting starts when the booking form is switched on.') ?></p><?php else: ?><p class="small"><?= $PN[$p] ?></p><ul class="web"><li><b><?= $hits['view'] ?></b><?= tt('besøk', 'visits') ?></li><li><b><?= $hits['sent'] ?></b><?= tt('sendte skjemaet', 'sent the form') ?></li><li><b><?= $hits['wa'] ?></b><?= tt('trykket WhatsApp', 'pressed WhatsApp') ?></li><li><b><?= $hits['call'] ?></b><?= tt('trykket ring', 'pressed call') ?></li></ul><?php endif; ?></section>
<footer><details><summary><?= tt('Bytt passord', 'Change password') ?></summary><form method="post" action="./"><?= $csrf ?><input type="hidden" name="a" value="password"><input class="vh" type="text" name="u" value="eier" autocomplete="username" tabindex="-1" aria-hidden="true" readonly><label><?= tt('Gammelt passord', 'Old password') ?><input type="password" name="old" required autocomplete="current-password"></label><label><?= tt('Nytt passord (minst 12 tegn)', 'New password (at least 12 characters)') ?><input type="password" name="p" required minlength="12" autocomplete="new-password"></label><button><?= tt('Bytt', 'Change') ?></button></form></details>
<form method="post" action="./"><?= $csrf ?><input type="hidden" name="a" value="logout"><button class="plain"><?= tt('Logg ut', 'Log out') ?></button></form></footer></main></body></html>
