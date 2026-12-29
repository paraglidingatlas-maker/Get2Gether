<?php
// Data for the owner page. Every call needs the owner's login; every change also needs the page's own code (csrf).
declare(strict_types=1);
header("Content-Security-Policy: default-src 'none'; frame-ancestors 'none'");
require __DIR__ . '/felles.php';
if (!$in) out(401, ['ok' => false]);
$a = (string)($_GET['a'] ?? ''); $post = $_SERVER['REQUEST_METHOD'] === 'POST'; $b = [];
if ($post) {
    if (!hash_equals($_SESSION['csrf'], (string)($_SERVER['HTTP_X_CSRF'] ?? ''))) out(403, ['ok' => false]);
    $b = json_decode((string)file_get_contents('php://input', false, null, 0, 200000), true); if (!is_array($b)) out(400, ['ok' => false]);
    $_SESSION['seen'] = time();
}
$say = fn(string $no, string $en_): array => ['ok' => false, 'say' => tt($no, $en_)];
$g = fn(string $k, int $m): string => line(is_string($b[$k] ?? null) ? $b[$k] : '', $m);
$long = fn(string $k, int $m): string => trim(mb_substr(preg_replace('/[^\P{C}\n\t]+/u', '', is_string($b[$k] ?? null) ? str_replace("\r", '', $b[$k]) : '') ?? '', 0, $m));
$isday = fn(string $d): bool => preg_match('/^(\d{4})-(\d\d)-(\d\d)$/', $d, $m) && checkdate((int)$m[2], (int)$m[3], (int)$m[1]);
$STATUS = ['new', 'answered', 'booked', 'confirmed', 'closed'];

if ($post && $a === 'lang') { $_SESSION['lang'] = $g('lang', 2) === 'en' ? 'en' : 'nb'; out(200, ['ok' => true]); }
if ($post && $a === 'password') {
    if (!tries() || !password_verify((string)($b['old'] ?? ''), $acc['hash'])) { tries(true); out(422, $say('Det gamle passordet var feil. Ingenting er endret.', 'The old password was wrong. Nothing was changed.')); }
    if (!pw_ok((string)($b['p'] ?? ''))) out(422, $say('Det nye passordet må ha minst 12 tegn.', 'The new password needs at least 12 characters.'));
    setpw((string)$b['p']); signin(); out(200, ['ok' => true, 'csrf' => $_SESSION['csrf']]);
}
session_write_close();   // a slow mailbox must not hold up the calendar

if (!$post && $a === 'data') {
    import_old(); $hits = [];
    foreach (glob(DATA . '/teller/*.json') ?: [] as $f) $hits += json_decode((string)file_get_contents($f), true) ?: [];
    out(200, ['ok' => true, 'today' => date('Y-m-d'), 'now' => time(), 'hits' => (object)$hits, 'list' => array_map(function (array $r): array {
        unset($r['text'], $r['reminded']); if ($r['status'] === 'mail_failed') $r['status'] = 'new';
        $r['hall'] = ['Mahal' => 'Royal Banquet', 'Nordlys' => 'Celebration Hub'][$r['hall'] ?? ''] ?? ($r['hall'] ?? ''); return $r; }, all_requests())]);
}
if ($post && in_array($a, ['save', 'add', 'delete'], true)) {
    [$code, $res] = locked(function () use ($a, $b, $g, $long, $isday, $say, $STATUS): array {
        if ($a === 'add') $r = ['id' => date('Ymd') . '-' . bin2hex(random_bytes(6)), 'at' => date('Y-m-d H:i'), 'ts' => time(), 'status' => 'new', 'reminded' => true, 'lang' => 'nb', 'mode' => 'date', 'src' => 'phone', 'day' => '', 'wait' => false, 'type' => '', 'guests' => '', 'hall' => '', 'pkg' => '', 'scene' => '', 'det' => [], 'visit' => [], 'name' => '', 'phone' => '', 'email' => '', 'msg' => '', 'note' => '', 'text' => 'Lagt inn for hånd'];
        else { $r = load($g('id', 40)); if (!$r) return [404, $say('Denne finnes ikke lenger.', 'This one no longer exists.')]; }
        if ($a === 'delete') return [unlink(DATA . "/requests/{$r['id']}.json") ? 200 : 500, ['ok' => true]];
        foreach (['name' => 100, 'phone' => 30, 'type' => 40, 'guests' => 20] as $k => $m) if (isset($b[$k])) $r[$k] = $g($k, $m);
        if (isset($b['email'])) { $r['email'] = $g('email', 150); if ($r['email'] !== '' && !filter_var($r['email'], FILTER_VALIDATE_EMAIL)) return [422, $say('Sjekk e-postadressen.', 'Check the email address.')]; }
        if (isset($b['phone']) || isset($b['email'])) unset($r['guess']);
        if (isset($b['note'])) $r['note'] = $long('note', 6000);
        if (isset($b['hall'])) { if ($g('hall', 20) !== '' && !in_array($g('hall', 20), HALLS, true)) return [422, $say('Denne salen kan ikke bookes ennå.', 'This hall cannot be booked yet.')]; $r['hall'] = $g('hall', 20); unset($r['nohall']); }
        if (isset($b['day'])) { if ($g('day', 10) !== '' && !$isday($g('day', 10))) return [422, $say('Sjekk datoen.', 'Check the date.')]; $r['day'] = $g('day', 10); }
        if (isset($b['status']) && in_array($b['status'], $STATUS, true)) $r['status'] = $b['status'];
        if ($a === 'add' && $r['name'] === '') return [422, $say('Skriv inn et navn.', 'Enter a name.')];
        if (in_array($r['status'], ['booked', 'confirmed'], true)) {
            if ($r['day'] === '' || !in_array($r['hall'], HALLS, true)) return [422, $say('Velg dato og sal først.', 'Choose a date and a hall first.')];
            if (isset($b['status']) || isset($b['day']) || isset($b['hall'])) foreach (all_requests() as $o) if ($o['id'] !== $r['id'] && $o['status'] === 'confirmed' && $o['day'] === $r['day'] && $o['hall'] === $r['hall'])
                return [409, $say("{$r['hall']} er allerede bekreftet denne dagen" . ($o['name'] !== '' ? " for {$o['name']}" : '') . '. Ingenting er endret.', "{$r['hall']} is already confirmed on this date" . ($o['name'] !== '' ? " for {$o['name']}" : '') . '. Nothing was changed.')];
            $r['mode'] = 'date';
        }
        return save($r) ? [200, ['ok' => true, 'id' => $r['id']]] : [500, $say('Kunne ikke lagre. Prøv igjen.', 'Could not save. Try again.')];
    });
    out($code, $res);
}

// ---- details for the bookings that came from the old website with only a date. Rows come from excel.js. dry = only say what would happen.
if ($post && $a === 'import') {
    $rows = is_array($b['rows'] ?? null) ? array_slice($b['rows'], 0, 400) : []; $dry = ($b['dry'] ?? true) !== false;
    [$code, $res] = locked(function () use ($rows, $dry, $isday): array {
        $t = fn($x, int $m): string => line(is_string($x) ? $x : '', $m); $old = []; foreach (all_requests() as $r) if (($r['src'] ?? '') === 'old') $old[$r['id']] = $r;
        $R = ['filled' => 0, 'already' => 0, 'made' => [], 'double' => [], 'gone' => [], 'nocontact' => 0]; $used = []; $jobs = []; $touch = [];
        foreach ($rows as $x) {
            if (!is_array($x) || !$isday($d = $t($x['day'] ?? '', 10))) continue;
            $m = $t($x['email'] ?? '', 150); $n = ['day' => $d, 'no' => $t($x['no'] ?? '', 10), 'name' => $t($x['name'] ?? '', 100), 'phone' => $t($x['phone'] ?? '', 30), 'email' => filter_var($m, FILTER_VALIDATE_EMAIL) ? $m : '', 'guess' => ($x['guess'] ?? false) === true, 'maybe' => $t($x['maybe'] ?? '', 400),
                'note' => trim(mb_substr(preg_replace('/[^\P{C}\n\t]+/u', '', is_string($x['note'] ?? null) ? $x['note'] : '') ?? '', 0, 2000))];
            $hs = array_values(array_intersect(HALLS, is_array($x['halls'] ?? null) ? $x['halls'] : [])); $n['stated'] = (bool)$hs; if ($n['name'] === '' && $n['phone'] === '' && $n['email'] === '') continue;
            foreach ($hs ?: [HALLS[0]] as $h) $jobs[] = $n + ['hall' => $h];
        }
        $fill = function (string $id, array $n) use (&$old, &$touch): void {
            $r = $old[$id]; foreach (['name', 'phone', 'email'] as $k) if (($r[$k] ?? '') === '') $r[$k] = $n[$k];
            $note = trim($n['note'] . ($n['maybe'] !== '' ? "\nKanskje samme person / maybe the same person: {$n['maybe']}" : '')); if ($note !== '' && !str_contains($r['note'] ?? '', $note)) $r['note'] = trim(($r['note'] ?? '') . "\n" . $note);
            if ($n['guess']) $r['guess'] = true; if (!$n['stated']) $r['nohall'] = true; $r['old_no'][] = $n['no']; $old[$id] = $r; $touch[$id] = 1;
        };
        $left = []; $was = $old; $same = array_count_values(array_map(fn($n) => $n['day'] . '/' . $n['no'], $jobs));
        foreach ($jobs as $n) {   // first the booking with the same date and hall
            foreach ($was as $id => $r) if ($n['no'] !== '' && $r['day'] === $n['day'] && in_array($n['no'], $r['old_no'] ?? [], true) && ($r['hall'] === $n['hall'] || $same[$n['day'] . '/' . $n['no']] === 1)) { $R['already']++; $used[$id] = 1; continue 2; }
            foreach ($old as $id => $r) if (!isset($used[$id]) && $r['day'] === $n['day'] && $r['hall'] === $n['hall'] && $r['name'] === '') { $used[$id] = 1; $fill($id, $n); $R['filled']++; continue 2; }
            $left[] = $n;
        }
        foreach ($left as $n) {
            foreach ($old as $id => $r) if (!isset($used[$id]) && $r['day'] === $n['day'] && $r['name'] === '') { $used[$id] = 1; $fill($id, $n); $R['filled']++; continue 2; }   // the owners have moved it to the other hall
            if ($n['hall'] === HALLS[1] && $n['day'] >= date('Y-m-d') && !array_filter(all_requests(), fn($r) => $r['day'] === $n['day'] && $r['hall'] === HALLS[1] && $r['status'] === 'confirmed')) {   // the old public calendar left these out, because the big hall was free
                $id = date('Ymd') . '-' . substr(md5("old {$n['day']} {$n['hall']} {$n['no']}"), 0, 12);
                $old[$id] = ['id' => $id, 'at' => date('Y-m-d H:i'), 'ts' => time(), 'status' => 'confirmed', 'reminded' => true, 'lang' => 'nb', 'mode' => 'date', 'src' => 'old', 'day' => $n['day'], 'wait' => false, 'type' => '', 'guests' => '', 'hall' => $n['hall'], 'pkg' => '', 'scene' => '', 'det' => [], 'visit' => [], 'name' => '', 'phone' => '', 'email' => '', 'msg' => '', 'note' => '', 'text' => 'Fra den gamle nettsiden'];
                $used[$id] = 1; $fill($id, $n); $R['made'][] = $n['day']; continue;
            }
            foreach ($old as $id => $r) if ($r['day'] === $n['day'] && isset($used[$id])) {   // two bookings on one date: nothing is lost, both are shown
                $r['note'] = trim(($r['note'] ?? '') . "\nOBS: to bookinger denne datoen / two bookings on this date. Nr. 2: " . implode(', ', array_filter([$n['name'], $n['phone'], $n['email'], $n['maybe']])) . ($n['note'] !== '' ? "\n" . $n['note'] : '')); $r['old_no'][] = $n['no']; $r['two'] = true;
                $old[$id] = $r; $touch[$id] = 1; $R['double'][] = $n['day']; continue 2;
            }
            $R['gone'][] = $n['day'];
        }
        foreach ($old as $r) if ($r['day'] >= date('Y-m-d') && $r['status'] === 'confirmed' && $r['name'] !== '' && $r['phone'] === '' && $r['email'] === '') $R['nocontact']++;
        $R['empty'] = array_values(array_map(fn($r) => $r['day'], array_filter($old, fn($r) => $r['day'] >= date('Y-m-d') && $r['name'] === '' && $r['status'] !== 'closed'))); sort($R['empty']);
        if (!$dry) foreach (array_keys($touch) as $id) { $old[$id]['note'] = mb_substr($old[$id]['note'], 0, 6000); if (!save($old[$id])) return [500, ['ok' => false, 'say' => tt('Noe ble ikke lagret. Prøv igjen, ingenting blir lagt inn to ganger.', 'Something was not saved. Try again, nothing is added twice.')]]; }
        return [200, ['ok' => true, 'r' => $R]];
    });
    out($code, $res);
}

// ---- e-mail: one login for everything, so the mailbox password is never asked for
$box = ($_GET['box'] ?? $b['box'] ?? '') === 'Sent' ? 'Sent' : 'INBOX';
if (in_array($a, ['mail', 'unread', 'read', 'file', 'send'], true)) try {
    require dirname(__DIR__) . '/skjema/innboks.php';
    if ($a === 'send' && $post) {
        $to = $g('to', 150); $text = $long('text', 20000);
        if (!filter_var($to, FILTER_VALIDATE_EMAIL)) out(422, $say('Sjekk e-postadressen.', 'Check the email address.'));
        if ($text === '') out(422, $say('Skriv en melding først.', 'Write a message first.'));
        $raw = null; if (!mail_out($to, $g('subject', 150) ?: 'Get2Gether', $text, '', $g('mid', 300), $raw)) out(502, $say('E-posten ble ikke sendt. Prøv igjen.', 'The email was not sent. Try again.'));
        try { (new Innboks())->keep((string)$raw); } catch (Throwable) {}   // it is sent, even if the copy fails
        if ($r = load($g('id', 40))) locked(function () use ($r): void { $r = load($r['id']); if ($r && in_array($r['status'], ['new', 'mail_failed'], true)) { $r['status'] = 'answered'; save($r); } });
        out(200, ['ok' => true]);
    }
    $m = new Innboks(); $uid = (int)($_GET['uid'] ?? 0);
    if ($a === 'mail') out(200, ['ok' => true, 'list' => $m->list($box)]);
    if ($a === 'unread') out(200, ['ok' => true, 'n' => $m->unread()]);
    if ($a === 'read') { $x = $m->read($box, $uid); out($x ? 200 : 404, ['ok' => (bool)$x, 'mail' => $x]); }
    if ($a === 'file') { $f = $m->file($box, $uid, (int)($_GET['i'] ?? 0)); if (!$f) out(404, ['ok' => false]);
        header('Content-Type: application/octet-stream'); header("Content-Disposition: attachment; filename*=UTF-8''" . rawurlencode(basename(str_replace('\\', '/', $f[0])))); echo $f[1]; exit; }
} catch (Throwable $e) { error_log('g2g inbox: ' . $e->getMessage()); out(502, $say('Innboksen svarer ikke akkurat nå. Prøv igjen om litt.', 'The inbox is not answering right now. Try again shortly.')); }
out(404, ['ok' => false]);
