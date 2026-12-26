<?php
// Receives a request: checks it, saves it, e-mails the owner, then e-mails the customer a receipt.
declare(strict_types=1);
require __DIR__ . '/lib.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST') out(405, ['ok' => false]);
$origin = $_SERVER['HTTP_ORIGIN'] ?? ''; if ($origin !== '' && parse_url($origin, PHP_URL_HOST) !== strtok($_SERVER['HTTP_HOST'] ?? '', ':')) out(403, ['ok' => false]);
if (!str_starts_with($_SERVER['CONTENT_TYPE'] ?? '', 'application/json')) out(415, ['ok' => false]);
if (empty(cfg()['owner']) || strlen((string)(cfg()['secret'] ?? '')) < 32) out(503, ['ok' => false]);
$raw = (string)file_get_contents('php://input', false, null, 0, 20001); if (strlen($raw) > 20000) out(413, ['ok' => false]);
$in = json_decode($raw, true); if (!is_array($in)) out(400, ['ok' => false]);
$g = fn(string $k, int $m): string => is_string($in[$k] ?? null) ? line($in[$k], $m) : '';
if ($g('web', 50) !== '') out(200, ['ok' => true]);   // hidden field: only robots fill it in

// at most 5 requests an hour from one address. The address is stored only as a scrambled code, and only for that hour.
$who = dirp('limit') . '/' . substr(hash_hmac('sha256', ($_SERVER['REMOTE_ADDR'] ?? '') . date('YmdH'), (string)cfg()['secret']), 0, 24);
foreach (glob(DATA . '/limit/*') ?: [] as $f) if (filemtime($f) < time() - 3600) @unlink($f);
$n = is_file($who) ? (int)file_get_contents($who) : 0; if ($n >= 5) out(429, ['ok' => false]); file_put_contents($who, (string)($n + 1), LOCK_EX);

$pick = fn(string $v, array $ok): string => in_array($v, $ok, true) ? $v : '';
$many = fn(string $k, array $ok): array => array_values(array_intersect($ok, is_array($in[$k] ?? null) ? array_filter($in[$k], 'is_string') : []));
$r = ['id' => date('Ymd') . '-' . bin2hex(random_bytes(6)), 'at' => date('Y-m-d H:i'), 'ts' => time(), 'status' => 'new', 'reminded' => false,
    'lang' => $g('lang', 2) === 'en' ? 'en' : 'nb', 'mode' => $g('mode', 5) === 'visit' ? 'visit' : 'date',
    'day' => preg_match('/^(\d{4})-(\d\d)-(\d\d)$/', $g('day', 10), $m) && checkdate((int)$m[2], (int)$m[3], (int)$m[1]) && $m[0] >= date('Y-m-d') ? $m[0] : '',
    'wait' => ($in['wait'] ?? false) === true,
    'type' => $pick($g('type', 40), ['Bryllup', 'Mehndi / henna', 'Konsert / kultur', 'Firmafest', 'Privat selskap']),
    'guests' => $pick($g('guests', 20), ['Opptil 100', '100–200', '200–500', '500–800', '800–1 100', 'Over 1 100']),
    'hall' => $pick($g('hall', 20), ['Royal Banquet', 'Celebration Hub', 'Lotus']), 'pkg' => $pick($g('pkg', 20), ['Lokale', 'Komplett', 'Signatur', 'Vet ikke ennå']),
    'scene' => $pick($g('scene', 10), ['elfenben', 'krystall', 'roser', 'mehndi', 'mesob']), 'det' => $many('det', ['hjerte', 'marigold', 'krystall', 'frukt', 'tak', 'kake']),
    'visit' => $many('visit', ['Hverdag på dagen', 'Hverdag på kvelden', 'Helg']),
    'name' => $g('name', 100), 'phone' => $g('phone', 30), 'email' => $g('email', 150),
    'msg' => is_string($in['msg'] ?? null) ? trim(mb_substr(preg_replace('/[^\P{C}\n]+/u', '', $in['msg']) ?? '', 0, 3000)) : ''];
if ($r['mode'] === 'visit') { $r['day'] = ''; $r['wait'] = false; $r['pkg'] = ''; } else $r['visit'] = [];   // a viewing request never carries a date chosen earlier
$tel = preg_replace('/[\s().-]/', '', $r['phone']);
if ($r['name'] === '' || ($r['phone'] === '' && $r['email'] === '') || ($r['mode'] === 'date' && $r['day'] === '')) out(422, ['ok' => false]);
if ($r['phone'] !== '' && !preg_match('/^(\d{8}|(\+|00)\d{8,15})$/', $tel)) out(422, ['ok' => false]);
if ($r['email'] !== '' && !filter_var($r['email'], FILTER_VALIDATE_EMAIL)) out(422, ['ok' => false]);

// the summary is written here, from checked values, and always in Norwegian for the owner
$sum = [$r['mode'] === 'visit' ? 'Ønske om visning' : 'Forespørsel', ''];
foreach (['Dato' => $r['day'], 'Venteliste' => $r['wait'] ? 'ja' : '', 'Passer best' => implode(', ', $r['visit']), 'Feiring' => $r['type'], 'Antall gjester' => $r['guests'], 'Sal' => $r['hall'], 'Pakke' => $r['pkg'], 'Scene' => $r['scene'], 'Detaljer' => implode(', ', $r['det'])] as $k => $v) if ($v !== '') $sum[] = "$k: $v";
$safe = implode("\n", $sum);
$r['text'] = $safe . "\n\nNavn: {$r['name']}\nTelefon: {$r['phone']}\nE-post: {$r['email']}\nSpråk: " . ($r['lang'] === 'en' ? 'engelsk' : 'norsk') . ($r['msg'] !== '' ? "\n\n{$r['msg']}" : '');
if (!save($r)) out(500, ['ok' => false]);
if (!owner_mail($r)) { $r['status'] = 'mail_failed'; save($r); out(502, ['ok' => false]); }   // saved; the hourly job tries again, and the page offers WhatsApp
// receipt: fixed text and the date only, so the form cannot be used to send strangers a message
if ($r['email'] !== '') $r['lang'] === 'en'
    ? mail_out($r['email'], 'We have received your request – Get2Gether', "Thank you for contacting Get2Gether.\n\n" . ($r['day'] ? "Date: {$r['day']}\n\n" : '') . "We reply within 24 hours. Your request is not binding.\n\nIn a hurry? Call +47 955 59 665 or message us on WhatsApp: https://wa.me/4798888878\n\nGet2Gether, Økernveien 145, 0580 Oslo\n", (string)cfg()['owner'])
    : mail_out($r['email'], 'Vi har fått forespørselen deres – Get2Gether', "Takk for at dere tok kontakt med Get2Gether.\n\n" . ($r['day'] ? "Dato: " . date('d.m.Y', strtotime($r['day'])) . "\n\n" : '') . "Vi svarer innen 24 timer. Forespørselen er ikke bindende.\n\nHaster det? Ring +47 955 59 665 eller skriv på WhatsApp: https://wa.me/4798888878\n\nGet2Gether, Økernveien 145, 0580 Oslo\n", (string)cfg()['owner']);
out(200, ['ok' => true]);
