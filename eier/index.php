<?php
// Owner page: log in here. After that eier.js shows bookings, calendars and e-mail, with data from api.php.
// Customer data stays in ../g2g-data, outside the web folder.
declare(strict_types=1);
header("Content-Security-Policy: default-src 'none'; script-src 'self'; connect-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; manifest-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
require __DIR__ . '/felles.php';
const SETUP = '02c2425441316a994f442430857a3b1bdbff740ac1c2b21e6bcfd4c70c9431ac';   // hash of the one-time set-up link; it only works while no password exists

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

if ($in && $post) {
    if ($act === 'logout') { $_SESSION = []; session_destroy(); }
    go();
}
?><!DOCTYPE html><html lang="<?= $en ? 'en' : 'nb' ?>"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title><?= tt('Eierside', 'Owner page') ?> – Get2Gether</title>
<meta name="theme-color" content="#0E0B0A"><link rel="icon" href="ikon-180.png"><link rel="apple-touch-icon" href="ikon-180.png"><link rel="manifest" href="app.webmanifest"><link rel="stylesheet" href="eier.css?v=6"></head><body>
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
$_SESSION['seen'] = time(); ?>
<div id="app" data-csrf="<?= $_SESSION['csrf'] ?>" data-lang="<?= $en ? 'en' : 'nb' ?>"><p class="load"><?= tt('Henter …', 'Loading …') ?></p></div>
<noscript><p class="err">Slå på JavaScript / Turn on JavaScript</p></noscript><script src="excel.js?v=1"></script><script src="eier.js?v=2"></script></body></html>
