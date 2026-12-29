<?php
// Reads the booking@ mailbox for the owner page. Uses the mailbox password already stored outside the web folder.
declare(strict_types=1);
if (count(get_included_files()) === 1) { http_response_code(404); exit; }

final class Innboks {
    private $s; private int $n = 0;
    public function __construct() {
        $c = cfg(); if (empty($c['smtp_user']) || empty($c['smtp_pass'])) throw new RuntimeException('no mailbox');
        $host = getenv('G2G_IMAP') ?: 'ssl://plesk8.lg.dynavee.net:993';
        $this->s = @stream_socket_client($host, $no, $e, 10); if (!$this->s) throw new RuntimeException('no connection');
        stream_set_timeout($this->s, 15); fgets($this->s);
        $q = fn(string $x): string => '"' . addcslashes($x, '"\\') . '"';
        $this->cmd('LOGIN ' . $q($c['smtp_user']) . ' ' . $q($c['smtp_pass']));
    }
    public function __destruct() { if ($this->s) { @fwrite($this->s, "Z LOGOUT\r\n"); fclose($this->s); } }
    /** Sends one command. Returns the answers as [line, [literal, ...]]. */
    private function cmd(string $x, ?string $literal = null): array {
        $t = 'A' . ++$this->n; fwrite($this->s, "$t $x\r\n"); $out = []; $row = ''; $lit = [];
        while (true) {
            $l = fgets($this->s); if ($l === false) throw new RuntimeException('the mailbox stopped answering');
            if ($literal !== null && $l[0] === '+') { fwrite($this->s, $literal . "\r\n"); $literal = null; continue; }
            $row .= $l;
            if (preg_match('/\{(\d+)\}\r\n$/', $l, $m)) {
                $b = ''; while (strlen($b) < (int)$m[1]) { $p = fread($this->s, min(65536, (int)$m[1] - strlen($b))); if ($p === false || $p === '') throw new RuntimeException('the mailbox stopped answering'); $b .= $p; }
                $lit[] = $b; continue;
            }
            if (str_starts_with($row, "$t ")) { if (!str_starts_with($row, "$t OK")) throw new RuntimeException('the mailbox said no'); return $out; }
            $out[] = [$row, $lit]; $row = ''; $lit = [];
        }
    }
    /** The real name of the Sent folder: some servers call it Sent, others INBOX.Sent. '' = there is none yet. */
    private function sent(bool $make = false): string {
        $by = '';
        foreach ($this->cmd('LIST "" "*"') as [$l, $lit]) {
            if (!preg_match('/^\* LIST \(([^)]*)\) (?:"[^"]*"|NIL) (.+?)\r\n/s', $l, $m) || stripos($m[1], '\\Noselect') !== false) continue;
            $n = $lit[0] ?? ($m[2][0] === '"' ? stripslashes(substr($m[2], 1, -1)) : $m[2]);
            if (stripos($m[1], '\\Sent') !== false) return $n;
            if ($by === '' && preg_match('/(^|[.\/])Sent( Items| Messages)?$/i', $n)) $by = $n;
        }
        if ($by !== '' || !$make) return $by;
        $pre = ''; try { foreach ($this->cmd('NAMESPACE') as [$l]) if (preg_match('/^\* NAMESPACE \(\("([^"]*)"/', $l, $m)) $pre = $m[1]; } catch (RuntimeException) {}
        $this->cmd('CREATE ' . self::q($pre . 'Sent')); return $pre . 'Sent';
    }
    private static function q(string $x): string { return '"' . addcslashes($x, '"\\') . '"'; }
    private function open(string $box): int { $f = $box === 'Sent' ? $this->sent() : 'INBOX'; if ($f === '') return 0; $n = 0; foreach ($this->cmd('SELECT ' . self::q($f)) as [$l]) if (preg_match('/^\* (\d+) EXISTS/', $l, $m)) $n = (int)$m[1]; return $n; }
    public function list(string $box, int $max = 50): array {
        $n = $this->open($box); if (!$n) return []; $out = [];
        foreach ($this->cmd('FETCH ' . max(1, $n - $max + 1) . ':' . $n . ' (UID FLAGS INTERNALDATE BODY.PEEK[HEADER.FIELDS (FROM TO REPLY-TO SUBJECT)])') as [$l, $lit]) {
            if (!preg_match('/UID (\d+)/', $l, $u)) continue; $h = self::heads($lit[0] ?? '');
            preg_match('/INTERNALDATE "([^"]+)"/', $l, $d);
            $out[] = ['uid' => (int)$u[1], 'seen' => str_contains($l, '\\Seen'), 'ts' => (int)strtotime($d[1] ?? 'now'), 'who' => self::who($h, $box), 'subject' => self::text($h['subject'] ?? '')];
        }
        return array_reverse($out);
    }
    public function unread(): int { $this->open('INBOX'); $n = 0; foreach ($this->cmd('SEARCH UNSEEN') as [$l]) if (preg_match('/^\* SEARCH(.*)/', $l, $m)) $n = count(array_filter(explode(' ', trim($m[1])))); return $n; }
    public function read(string $box, int $uid): ?array {
        $m = $this->raw($box, $uid); if ($m === null) return null; if ($box !== 'Sent') $this->cmd("UID STORE $uid +FLAGS (\\Seen)");
        [$h, $body] = self::split($m); $p = ['plain' => '', 'html' => '', 'files' => []]; self::walk($h, $body, $p);
        $r = self::addr($h['reply-to'] ?? '') ?: self::addr($h['from'] ?? '');
        return ['uid' => $uid, 'who' => self::who($h, $box), 'reply' => $box === 'Sent' ? '' : ($r[1] ?? ''), 'subject' => self::text($h['subject'] ?? ''), 'mid' => trim($h['message-id'] ?? ''), 'ts' => (int)strtotime($h['date'] ?? '') ?: null,
            'text' => mb_substr(trim($p['plain'] !== '' ? $p['plain'] : self::plain($p['html'])), 0, 60000), 'files' => array_map(fn($f) => ['name' => $f[0], 'size' => strlen($f[1])], $p['files'])];
    }
    public function file(string $box, int $uid, int $i): ?array { $m = $this->raw($box, $uid); if ($m === null) return null; [$h, $b] = self::split($m); $p = ['plain' => '', 'html' => '', 'files' => []]; self::walk($h, $b, $p); return $p['files'][$i] ?? null; }
    public function keep(string $raw): void { $this->cmd('APPEND ' . self::q($this->sent(true)) . ' (\\Seen) {' . strlen($raw) . '}', $raw); }   // a copy of what was sent
    private function raw(string $box, int $uid): ?string { if (!$this->open($box)) return null; foreach ($this->cmd("UID FETCH $uid (BODY.PEEK[]<0.26000000>)") as [, $lit]) if ($lit) return $lit[0]; return null; }

    // ---- taking a message apart
    private static function split(string $m): array { $p = preg_split('/\r?\n\r?\n/', $m, 2); return [self::heads($p[0]), $p[1] ?? '']; }
    private static function heads(string $h): array { $o = []; foreach (preg_split('/\r?\n(?![ \t])/', $h) as $l) if (preg_match('/^([\w-]+):\s*(.*)$/s', $l, $m)) $o[strtolower($m[1])] ??= preg_replace('/\r?\n[ \t]+/', ' ', $m[2]); return $o; }
    private static function utf(string $s, string $cs): string { $r = @mb_check_encoding($s, 'UTF-8') && preg_match('/^(utf-?8|us-ascii|)$/i', $cs) ? $s : @iconv($cs ?: 'ISO-8859-1', 'UTF-8//IGNORE', $s); return $r === false ? mb_convert_encoding($s, 'UTF-8', 'ISO-8859-1') : $r; }
    private static function text(string $s): string { $d = !str_contains($s, '=?') ? $s : @iconv_mime_decode($s, ICONV_MIME_DECODE_CONTINUE_ON_ERROR, 'UTF-8'); return line(self::utf($d === false ? $s : $d, ''), 300); }
    private static function addr(string $s): ?array { if (!preg_match('/<?([^\s<>,"]+@[^\s<>,"]+)>?/', $s, $m) || !filter_var($m[1], FILTER_VALIDATE_EMAIL)) return null; $n = trim(self::text(trim(explode('<', $s)[0])), " \"'"); return [$n !== '' ? $n : $m[1], $m[1]]; }
    private static function who(array $h, string $box): string { $a = self::addr($h[$box === 'Sent' ? 'to' : 'from'] ?? ''); return $a[0] ?? '?'; }
    private static function par(string $h, string $k): string {
        if (preg_match_all('/;\s*' . $k . '\*(\d+)\*?=\s*(?:"([^"]*)"|([^;\s]+))/i', $h, $m)) return implode('', array_map(fn($a, $b) => $a . $b, $m[2], $m[3]));   // long names come in pieces
        return preg_match('/;\s*' . $k . '\*?=\s*(?:"([^"]*)"|([^;\s]+))/i', $h, $m) ? ($m[1] !== '' ? $m[1] : $m[2] ?? '') : ''; }
    private static function walk(array $h, string $b, array &$p, int $deep = 0): void {
        $ct = $h['content-type'] ?? 'text/plain'; $cd = $h['content-disposition'] ?? '';
        if ($deep < 8 && preg_match('/^multipart\//i', $ct) && ($x = self::par($ct, 'boundary')) !== '') { foreach (array_slice(explode("--$x", "\n$b"), 1) as $q) { if (str_starts_with($q, '--')) break; [$h2, $b2] = self::split(ltrim($q, "\r\n")); self::walk($h2, $b2, $p, $deep + 1); } return; }
        $e = strtolower(trim($h['content-transfer-encoding'] ?? '')); $b = $e === 'base64' ? (string)base64_decode($b) : ($e === 'quoted-printable' ? quoted_printable_decode($b) : $b);
        $name = self::par($cd, 'filename') ?: self::par($ct, 'name'); if (preg_match("/^[\\w-]*''(.*)$/", $name, $m)) $name = rawurldecode($m[1]);
        if ($name === '' && !preg_match('/^attachment/i', $cd) && preg_match('/^text\/(plain|html)/i', $ct, $t)) { $k = strtolower($t[1]); $p[$k] .= self::utf($b, self::par($ct, 'charset')) . "\n"; return; }
        if (count($p['files']) < 30) $p['files'][] = [self::text($name) ?: 'vedlegg', $b];
    }
    /** HTML e-mail is shown as plain text: no pictures, no tracking, no code. */
    private static function plain(string $h): string { $h = preg_replace(['/<(style|script|head|title)\b.*?<\/\1>/is', '/\s+/', '/<br\s*\/?>/i', '/<\/(p|div|tr|h\d|li|table)>/i'], ['', ' ', "\n", "\n"], $h) ?? ''; return preg_replace("/\n\s*\n\s*(\n\s*)+/", "\n\n", html_entity_decode(strip_tags($h), ENT_QUOTES | ENT_HTML5, 'UTF-8')) ?? ''; }
}
