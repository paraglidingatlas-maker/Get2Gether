<?php
// The owner's "I have answered" link. Opening it changes nothing; pressing the button does (mail programs open links by themselves).
declare(strict_types=1);
require __DIR__ . '/lib.php';
header('Cache-Control: no-store'); header('X-Robots-Tag: noindex'); header('Referrer-Policy: no-referrer');
$id = (string)($_REQUEST['id'] ?? ''); $t = (string)($_REQUEST['t'] ?? ''); $r = load($id);
if (!$r || strlen((string)(cfg()['secret'] ?? '')) < 32 || !hash_equals(token($id), $t)) { http_response_code(404); exit('Fant ikke forespørselen.'); }
if ($_SERVER['REQUEST_METHOD'] === 'POST' && in_array($r['status'], ['new', 'mail_failed'], true)) { $r['status'] = 'answered'; save($r); }
$e = fn(string $s): string => htmlspecialchars($s, ENT_QUOTES, 'UTF-8');
?><!DOCTYPE html><html lang="nb"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Forespørsel</title>
<style>body{font:18px/1.5 system-ui,sans-serif;background:#0E0B0A;color:#F6F1E8;padding:32px 22px;max-width:560px;margin:auto}button{font:inherit;min-height:56px;width:100%;border:0;background:#E2CDA6;color:#0E0B0A}</style>
<h1><?= $e($r['name']) ?></h1><p><?= $e($r['day'] ?: 'Visning') ?></p>
<?php if (!in_array($r['status'], ['new', 'mail_failed'], true)): ?><p>Takk. Forespørselen er merket som besvart.</p><?php else: ?>
<form method="post"><input type="hidden" name="id" value="<?= $e($id) ?>"><input type="hidden" name="t" value="<?= $e($t) ?>"><button>Jeg har svart kunden</button></form><?php endif; ?></html>
