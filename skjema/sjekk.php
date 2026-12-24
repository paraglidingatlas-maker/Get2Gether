<?php
// Temporary: checks the mailbox sign-in without sending anything. Only answers with the right key. Remove when the form works.
declare(strict_types=1);
require __DIR__ . '/lib.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST' || !hash_equals('961bade61f45fc0f2f94659960f850dc6210113dbc3cc30f6fe0164a436fcc67', hash('sha256', (string)($_POST['k'] ?? '')))) { http_response_code(404); exit; }
$c = cfg(); $p = (string)($c['smtp_pass'] ?? '');
$r = ['password_file' => is_file(DATA . '/password.txt'), 'password_filled_in' => $p !== '', 'several_lines' => str_contains($p, "\n"), 'space_inside' => str_contains($p, ' ')];
if ($p === '') out(200, $r + ['stopped_at' => 'password missing']);
$s = @stream_socket_client($c['smtp_host'], $no, $err, 10);
if (!$s) out(200, $r + ['stopped_at' => 'connect', 'error' => $no]);
stream_set_timeout($s, 10);
$read = function () use ($s): int { do { $l = fgets($s, 1024); if ($l === false) return 0; } while (isset($l[3]) && $l[3] === '-'); return (int)$l; };
$say = function (string $x) use ($s, $read): int { fwrite($s, $x . "\r\n"); return $read(); };
$r['greeting'] = $read(); $r['hello'] = $say('EHLO get2gether.no'); $r['login'] = $say('AUTH LOGIN'); $r['user'] = $say(base64_encode($c['smtp_user'])); $r['password'] = $say(base64_encode($p));
@fwrite($s, "QUIT\r\n"); out(200, $r);
