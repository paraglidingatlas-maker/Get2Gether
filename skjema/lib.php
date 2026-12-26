<?php
// Get2Gether request form, shared code. Nothing here is reachable as a page.
// Requests, the mail password and the counters live OUTSIDE the web folder: ../g2g-data next to get2gether.no
declare(strict_types=1);
if (count(get_included_files()) === 1) { http_response_code(404); exit; }
date_default_timezone_set('Europe/Oslo');
define('DATA', getenv('G2G_DATA') ?: dirname(__DIR__, 2) . '/g2g-data');

function cfg(): array { static $c = null; if ($c === null) { $f = DATA . '/config.php'; $c = is_file($f) ? require $f : []; if ($c && !str_starts_with((string)($c['smtp_host'] ?? ''), 'tcp://127.')) $c['smtp_host'] = 'ssl://plesk8.lg.dynavee.net:465'; }   // mail moved from Hostinger to ServeTheWorld 26 Dec 2026
    return $c; }
function dirp(string $d): string { $p = DATA . '/' . $d; if (!is_dir($p)) mkdir($p, 0700, true); return $p; }
function out(int $code, array $j): never { http_response_code($code); header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); echo json_encode($j); exit; }
function line(string $s, int $max): string { return trim(mb_substr(preg_replace('/[\p{Cc}\p{Cf}]+/u', ' ', $s) ?? '', 0, $max)); }
function save(array $r): bool { $f = dirp('requests') . '/' . $r['id'] . '.json'; $ok = file_put_contents("$f.tmp", json_encode($r, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX); return $ok !== false && chmod("$f.tmp", 0600) && rename("$f.tmp", $f); }
function load(string $id): ?array { if (!preg_match('/^[0-9]{8}-[a-f0-9]{12}$/', $id)) return null; $f = DATA . "/requests/$id.json"; return is_file($f) ? json_decode((string)file_get_contents($f), true) : null; }
function token(string $id): string { return hash_hmac('sha256', $id, (string)(cfg()['secret'] ?? '')); }

/** Sends one plain-text e-mail through the booking@ mailbox. Returns true only when the mail server accepted it. */
function mail_out(string $to, string $subject, string $body, string $replyTo = ''): bool {
    $c = cfg(); if (empty($c['smtp_user']) || empty($c['smtp_pass'])) return false;
    $s = @stream_socket_client($c['smtp_host'], $no, $err, 12); if (!$s) { error_log("g2g mail: no connection ($no)"); return false; }
    stream_set_timeout($s, 12);
    $read = function () use ($s): int { do { $l = fgets($s, 1024); if ($l === false) return 0; } while (isset($l[3]) && $l[3] === '-'); return (int)$l; };
    $say = function (string $x, int $want) use ($s, $read): bool { fwrite($s, $x . "\r\n"); return $read() === $want; };
    $enc = fn(string $x): string => '=?UTF-8?B?' . base64_encode($x) . '?=';
    $h = ['Date: ' . date('r'), 'From: ' . $enc('Get2Gether') . ' <' . $c['smtp_user'] . '>', "To: <$to>", 'Subject: ' . $enc(line($subject, 150)),
        'Message-ID: <' . bin2hex(random_bytes(12)) . '@get2gether.no>', 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64'];
    if ($replyTo !== '') $h[] = "Reply-To: <$replyTo>";
    $ok = $read() === 220 && $say('EHLO get2gether.no', 250) && $say('AUTH LOGIN', 334) && $say(base64_encode($c['smtp_user']), 334) && $say(base64_encode($c['smtp_pass']), 235)
        && $say('MAIL FROM:<' . $c['smtp_user'] . '>', 250) && $say("RCPT TO:<$to>", 250) && $say('DATA', 354)
        && $say(implode("\r\n", $h) . "\r\n\r\n" . chunk_split(base64_encode($body)) . '.', 250);
    if (!$ok) error_log('g2g mail: the mail server refused'); @fwrite($s, "QUIT\r\n"); fclose($s); return $ok;
}
function owner_mail(array $r, string $head = ''): bool {
    $what = $r['mode'] === 'visit' ? 'Visning' : ($r['day'] ?: 'Forespørsel');
    $link = rtrim((string)(cfg()['site'] ?? 'https://get2gether.no'), '/') . '/skjema/svart.php?id=' . $r['id'] . '&t=' . token($r['id']);
    return mail_out((string)cfg()['owner'], ($head ? 'PÅMINNELSE: ' : '') . "$what – {$r['name']}", ($head ? "$head\n\n" : '') . $r['text'] . "\n\n---\nMottatt " . $r['at'] . "\nHar du svart kunden? Trykk her, så får du ingen påminnelse:\n$link\n", $r['email']);
}
