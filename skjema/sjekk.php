<?php
// Temporary: shows in plain words whether the mailbox sign-in works. Sends no e-mail, never shows the password. Remove when the form works.
declare(strict_types=1);
require __DIR__ . '/lib.php';
if (!hash_equals('30f340759d1f34c68c1031f3b93e2b2247ab6312d56136d0ca2a45edaaee0d94', hash('sha256', (string)($_GET['k'] ?? '')))) { http_response_code(404); exit; }
header('Cache-Control: no-store'); header('X-Robots-Tag: noindex'); header('Referrer-Policy: no-referrer');
function show(bool $ok, string $head, string $text): never {
    echo '<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mailbox check</title><style>body{font:20px/1.5 system-ui,sans-serif;background:#0E0B0A;color:#F6F1E8;padding:40px 22px;max-width:620px;margin:auto}h1{color:' . ($ok ? '#8FD19E' : '#F2A48F') . '}a{color:#E2CDA6}</style><h1>' . $head . '</h1><p>' . $text . '</p><p><a href="">Check again</a></p><p><small>Checked ' . date('H:i:s') . '</small></p></html>'; exit;
}
// at most 12 tries an hour, so the mailbox is not locked by too many wrong passwords
$f = dirp('limit') . '/sjekk-' . date('YmdH'); $n = is_file($f) ? (int)file_get_contents($f) : 0;
if ($n >= 12) show(false, 'Please wait an hour', 'Too many checks in a short time.'); file_put_contents($f, (string)($n + 1), LOCK_EX);
$c = cfg(); $p = (string)($c['smtp_pass'] ?? ''); $raw = (string)@file_get_contents(DATA . '/password.txt');
if (trim($raw) === '' || $p === '') show(false, 'No password in the file', 'The file password.txt is empty or missing.');
$hint = '';
if (preg_match('/\R\s*\S/', trim($raw))) $hint = ' The file has more than one line. It must hold only the password.';
elseif (preg_match('/[^\x21-\x7E]/', trim($raw))) $hint = ' The file has a space or an unusual character in it. Check that it holds only the password.';
$age = ' The file was last changed ' . date('j M \a\t H:i', (int)@filemtime(DATA . '/password.txt')) . '.';
$s = @stream_socket_client($c['smtp_host'], $no, $err, 10); if (!$s) show(false, 'No contact with the mail server', 'Try again in a few minutes.');
stream_set_timeout($s, 10);
$read = function () use ($s): int { do { $l = fgets($s, 1024); if ($l === false) return 0; } while (isset($l[3]) && $l[3] === '-'); return (int)$l; };
$say = function (string $x) use ($s, $read): int { fwrite($s, $x . "\r\n"); return $read(); };
$read(); $say('EHLO get2gether.no'); $say('AUTH LOGIN'); $say(base64_encode($c['smtp_user'])); $r = $say(base64_encode($p)); @fwrite($s, "QUIT\r\n");
if ($r === 235) show(true, 'The password works', 'Go back to the chat and write "done".' . $age);
if ($r === 535) show(false, 'Wrong password', 'The mail server does not accept this password for ' . $c['smtp_user'] . '.' . $hint . $age);
show(false, 'The mail server gave another answer', "Code $r. Tell Claude this number." . $hint);
