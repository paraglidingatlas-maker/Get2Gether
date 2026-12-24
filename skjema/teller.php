<?php
// Counts per day, nothing about who: no cookie, no address, no id. Result: g2g-data/teller/2027-01.json
declare(strict_types=1);
require __DIR__ . '/lib.php';
$e = (string)($_GET['e'] ?? ''); http_response_code(204);
if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !in_array($e, ['view', 'sent', 'wa', 'call'], true) || !is_dir(DATA)) exit;
$h = fopen(dirp('teller') . '/' . date('Y-m') . '.json', 'c+'); if (!$h || !flock($h, LOCK_EX)) exit;
$j = json_decode((string)stream_get_contents($h), true) ?: []; $d = date('Y-m-d'); $j[$d][$e] = ($j[$d][$e] ?? 0) + 1;
ftruncate($h, 0); rewind($h); fwrite($h, json_encode($j, JSON_PRETTY_PRINT)); fclose($h);
