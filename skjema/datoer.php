<?php
// Booked dates for the visitors' calendars, one list for each hall. halls = confirmed (closed), reserved = still open. Never names.
declare(strict_types=1);
require __DIR__ . '/lib.php';
if (!is_dir(DATA)) out(503, ['ok' => false]);
import_old(); if (!is_file(DATA . '/gamle-importert')) out(503, ['ok' => false]);   // better "we'll check the date" than a wrong free date
out(200, ['halls' => hall_dates('confirmed'), 'reserved' => hall_dates('booked')]);
