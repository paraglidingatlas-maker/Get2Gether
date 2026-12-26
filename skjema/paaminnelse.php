<?php
// Hourly job (Plesk > Scheduled Tasks). Reminds the owner once after 20 hours, retries failed e-mails, deletes old requests.
declare(strict_types=1);
require __DIR__ . '/lib.php';
if (PHP_SAPI !== 'cli' && !hash_equals((string)(cfg()['cron_key'] ?? random_bytes(8)), (string)($_GET['k'] ?? ''))) { http_response_code(404); exit; }
foreach (glob(DATA . '/limit/*') ?: [] as $f) if (filemtime($f) < time() - 3600) @unlink($f);
$n = [0, 0, 0];
foreach (glob(DATA . '/requests/*.json') ?: [] as $f) {
    $r = json_decode((string)file_get_contents($f), true); if (!is_array($r)) continue;
    $keep = in_array($r['status'], ['booked', 'confirmed'], true) ? strtotime(($r['day'] ?: date('Y-m-d', $r['ts'])) . ' +3 years') : $r['ts'] + 365 * 86400;   // privacy page: booked = event + 3 years
    if ($keep < time()) { unlink($f); $n[2]++; continue; }   // privacy page: 12 months without a booking
    if ($r['status'] === 'mail_failed') { if (owner_mail($r)) { $r['status'] = 'new'; save($r); $n[0]++; } continue; }
    if ($r['status'] === 'new' && !$r['reminded'] && $r['ts'] < time() - 20 * 3600 && owner_mail($r, 'Denne forespørselen er snart 24 timer gammel og ikke merket som besvart.')) { $r['reminded'] = true; save($r); $n[1]++; }
}
echo "sent again: $n[0], reminders: $n[1], deleted: $n[2]\n";
