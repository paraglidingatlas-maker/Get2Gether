/* Get2Gether, owner page. Plain script. Data comes from api.php, which checks the login on every call.
   One rule for the whole page: everything (a booking, a date, an e-mail, a new booking) opens in the panel on the right, and the list behind it never moves.
   Asks for news every 15 seconds while the page is open. T(norwegian, english). Everything from customers goes through e(). */
(function () {
'use strict';
var app = document.getElementById('app'), csrf = app.dataset.csrf, LANG = app.dataset.lang;
var $ = function (s, r) { return (r || document).querySelector(s); };
function T(no, en) { return LANG === 'en' ? en : no; }
function e(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
var RB = 'Royal Banquet', CH = 'Celebration Hub', HALLS = [RB, CH], SHORT = {}; SHORT[RB] = 'Royal'; SHORT[CH] = 'Hub';   // Lotus is added here when it opens
var L = [], hits = {}, today = '', now = 0, sig = '', known = null, fresh = {};
var VIEWS = ['gjore', 'kalender', 'bookinger', 'epost', 'mer'];
var U = { view: VIEWS.indexOf(location.hash.slice(1)) > -1 ? location.hash.slice(1) : 'gjore', cal: '', y: 0, m: 0, f: 'neste', h: '', q: '', per: 'month' };
var M = { box: 'INBOX', list: null, unread: 0, err: '' };
var P = null, back = [], typed = false, busy = false, tell = '', from = null;   // P = what the panel shows

/* ---------- words and dates ---------- */
function ST(s) { return { 'new': T('Venter på svar', 'Waiting for answer'), answered: T('Besvart', 'Answered'), booked: T('Reservert', 'Reserved'), confirmed: T('Bekreftet', 'Confirmed'), closed: T('Avslått', 'Declined') }[s] || s; }
var TY = { 'Bryllup': 'Wedding', 'Mehndi / henna': 'Mehndi / henna', 'Konsert / kultur': 'Concert / culture', 'Firmafest': 'Company or club', 'Privat selskap': 'Family party' };
var GU = ['Opptil 100', '100–200', '200–400', '400–800', '800–1 100', 'Over 1 100'];
var MON = { nb: 'januar februar mars april mai juni juli august september oktober november desember'.split(' '), en: 'January February March April May June July August September October November December'.split(' ') };
var WD = { nb: 'søndag mandag tirsdag onsdag torsdag fredag lørdag'.split(' '), en: 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ') };
function D(k) { var p = k.split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }
function key(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function wd(k, n) { var w = WD[LANG][D(k).getDay()]; return n ? w.slice(0, n) : w; }
function dm(k) { var d = D(k); return d.getDate() + T('. ', ' ') + MON[LANG][d.getMonth()]; }
function nice(k) { return wd(k) + ' ' + dm(k) + ' ' + k.slice(0, 4); }
function big(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function hrs(r) { return Math.max(0, Math.floor((now - r.ts) / 3600)); }
function ago(r) { var h = hrs(r); return h < 1 ? T('Kom nettopp', 'Just arrived') : T('Ventet ', 'Waited ') + (h < 48 ? h + (h === 1 ? T(' time', ' hour') : T(' timer', ' hours')) : Math.floor(h / 24) + T(' dager', ' days')); }
function type(t) { return T(t, TY[t] || t); }
function name(r) { return r.name || (r.src === 'old' ? T('Booking fra den gamle nettsiden', 'Booking from the old website') : T('Uten navn', 'No name')); }
function by(id) { return L.filter(function (r) { return r.id === id; })[0]; }
function tel(p) { var d = String(p || '').replace(/[^\d+]/g, '').replace(/^(\+47|0047)(?=\d{8}$)/, ''); return /^\d{8}$/.test(d) ? d.replace(/(\d{3})(\d{2})(\d{3})/, '$1 $2 $3') : String(p || ''); }

/* ---------- what is true about a booking ---------- */
function isVisit(r) { return r.mode === 'visit' && r.status !== 'confirmed' && r.status !== 'booked'; }
function live(r) { return (r.status === 'confirmed' || r.status === 'booked') && r.day >= today; }
function noContact(r) { return !r.phone && !r.email; }
function check(r) { var m = String(r.note || '').match(/\(Sjekk: ([\s\S]*?)\)(?=\s*(\n|$))/); return m ? m[1] : ''; }
function hold(day, hall, not) {   // who has this hall on this date?
  var x = L.filter(function (r) { return r.day === day && r.hall === hall && r.id !== not && (r.status === 'confirmed' || r.status === 'booked'); }); return x.filter(function (r) { return r.status === 'confirmed'; })[0] || x[0];
}
function small(r, h) { return h === CH && ['400–800', '800–1 100', 'Over 1 100'].indexOf(r.guests) > -1; }
function lists() {
  var up = L.filter(live).sort(function (a, b) { return a.day < b.day ? -1 : a.day > b.day ? 1 : a.hall === RB ? -1 : 1; });
  return { wait: L.filter(function (r) { return r.status === 'new'; }).sort(function (a, b) { return a.ts - b.ts; }), talk: L.filter(function (r) { return r.status === 'answered' && (isVisit(r) || !r.day || r.day >= today); }), res: up.filter(function (r) { return r.status === 'booked'; }),
    neste: up, kontakt: up.filter(noContact), sjekk: up.filter(function (r) { return check(r) || r.guess; }), sal: up.filter(function (r) { return r.nohall; }),
    for: L.filter(function (r) { return (r.status === 'confirmed' || r.status === 'booked') && r.day && r.day < today; }).sort(function (a, b) { return a.day < b.day ? 1 : -1; }), nei: L.filter(function (r) { return r.status === 'closed'; }) };
}

/* ---------- talking to the server ---------- */
function api(a, body, q) {
  return fetch('api.php?a=' + a + (q || ''), body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Csrf': csrf }, body: JSON.stringify(body) } : { cache: 'no-store' })
    .then(function (r) { if (r.status === 401) { location.reload(); throw 0; } return r.text(); })
    .then(function (t) {
      // Now and then the web host puts its own "One moment, please" page in front of the answer. It passes by itself, but only when opened as a page.
      if (/One moment|being verified/i.test(t.slice(0, 20000))) return { ok: false, wall: true, say: T('Ikke lagret. Webhotellet vil sjekke nettleseren først. Se meldingen øverst.', 'Not saved. The web host wants to check the browser first. See the message at the top.') };
      return JSON.parse(t);
    })
    .catch(function (x) { if (x === 0) throw 0; return { ok: false, say: T('Ingen kontakt med serveren. Prøv igjen.', 'No contact with the server. Try again.') }; })
    .then(function (j) { if (j.wall) wall(!body); return j; });
}
/** Passes the host's check: by itself when nothing is being written, otherwise with a link, so that no text is lost. */
function wall(may) {
  var last = 0; try { last = +sessionStorage.getItem('sjekk') || 0; } catch (e) { last = Date.now(); }
  if (may && !typed && !busy && Date.now() - last > 120000) { try { sessionStorage.setItem('sjekk', Date.now()); } catch (e) {} location.href = 'api.php?a=igjen' + location.hash; return; }
  var o = $('#off'); if (o.dataset.w) return; o.hidden = false; o.dataset.w = '1';
  o.innerHTML = T('Webhotellet vil sjekke nettleseren.', 'The web host wants to check the browser.') + ' <a href="api.php?a=igjen" target="_blank" rel="noopener">' + T('Trykk her', 'Tap here') + '</a>' + T(', vent til siden åpner seg, og kom tilbake hit. Det dere har skrevet, blir stående.', ', wait for the page to open, and come back here. What you have written stays.');
}
function load() {
  return api('data').then(function (j) {
    if (j.wall) return; var o = $('#off'); delete o.dataset.w; o.hidden = !!j.ok; o.textContent = T('Ingen kontakt med serveren akkurat nå. Siden prøver igjen av seg selv.', 'No contact with the server right now. The page tries again by itself.'); if (!j.ok) return;
    var s = JSON.stringify([j.list, j.hits, j.today, Math.floor(j.now / 3600)]); now = j.now; if (s === sig) return; sig = s; L = j.list; hits = j.hits; today = j.today;
    if (!U.y) { U.y = D(today).getFullYear(); U.m = D(today).getMonth(); }
    var ids = {}; L.forEach(function (r) { ids[r.id] = 1; });
    if (known) { var n = L.filter(function (r) { return !known[r.id] && (r.src || 'web') === 'web'; }); n.forEach(function (r) { fresh[r.id] = 1; }); if (n.length) toast(n.length === 1 ? T('Ny forespørsel fra ', 'New request from ') + n[0].name : n.length + T(' nye forespørsler', ' new requests')); }
    known = ids; draw();
  });
}
function unread() { api('unread').then(function (j) { if (j.ok && j.n !== M.unread) { M.unread = j.n; nav(); if (M.box === 'INBOX' && M.list) mail(); } }); }
function mail() { var bx = M.box; M.err = ''; return api('mail', null, '&box=' + bx).then(function (j) { if (bx !== M.box) return; if (j.ok) { M.list = j.list; if (bx === 'INBOX') M.unread = j.list.filter(function (m) { return !m.seen; }).length; } else { M.err = j.say; } nav(); if (U.view === 'epost') main(); }); }
function change(a, body, msg, undo) {
  if (busy) return Promise.resolve(null); busy = true;
  return api(a, body).then(function (j) { busy = false; toast(j.ok ? msg : j.say || T('Det gikk ikke. Prøv igjen.', 'That did not work. Try again.'), j.ok ? undo : null, !j.ok); if (!j.ok) return null; typed = false; return load().then(function () { draw(); return j; }); }, function (x) { busy = false; throw x; });
}
/** Saves some fields of one booking. Can be undone, except for free text. */
function put(r, o, msg, noUndo) {
  var was = { id: r.id }; Object.keys(o).forEach(function (k) { was[k] = r[k] || ''; }); if ('status' in o) { was.day = r.day; was.hall = r.hall; if (was.status === 'mail_failed') was.status = 'new'; } o.id = r.id;
  return change('save', o, msg, noUndo ? null : function () { change('save', was, T('Angret.', 'Undone.')); });
}
var tt_;
function toast(t, undo, bad) {
  var b = $('#toast'); b.className = 'on' + (bad ? ' bad' : ''); b.innerHTML = '<span>' + e(t) + '</span>' + (undo ? '<button data-a="undo">' + T('Angre', 'Undo') + '</button>' : ''); b._u = undo;
  clearTimeout(tt_); tt_ = setTimeout(function () { b.className = ''; }, undo || bad ? 9000 : 5000);
}

/* ---------- pieces ---------- */
function opt(list, sel, lab, empty) { return (empty ? '<option value="">' + T('Velg', 'Choose') + '</option>' : '') + list.map(function (v) { return '<option value="' + e(v) + '"' + (String(v) === String(sel) ? ' selected' : '') + '>' + e(lab ? lab(v) : v) + '</option>'; }).join(''); }
function btn(a, v, t, c) { return '<button type="button" data-a="' + a + '" data-v="' + e(v) + '"' + (c ? ' class="' + c + '"' : '') + '>' + t + '</button>'; }
function seg(a, cur, list) { return '<div class="seg" role="group">' + list.map(function (x) { return '<button type="button" data-a="' + a + '" data-v="' + e(x[0]) + '" aria-pressed="' + (cur === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>'; }
function flags(r) {
  var f = ''; if (r.status === 'closed') return '';
  if (live(r) && noContact(r)) f += '<span class="flag">' + T('Mangler telefon og e-post', 'No phone or email') + '</span>'; if (live(r) && (check(r) || r.guess)) f += '<span class="flag">' + T('Må sjekkes', 'Needs a check') + '</span>'; return f;
}
/** One booking in a list. The date first, because that is what the owner looks for. */
function row(r, noHall) {
  var on = P && P.k === 'b' && P.id === r.id, fl = flags(r), d = r.day && D(r.day);
  return '<li><button type="button" class="row s-' + e(r.status) + (fl ? ' mangler' : '') + '" data-a="open" data-v="' + e(r.id) + '" aria-current="' + !!on + '"><span class="dato">' + (d ? '<i>' + wd(r.day, 3) + '</i><b>' + d.getDate() + '</b>' : '<b>–</b>') + '</span><span class="hvem"><b>' + e(name(r)) + '</b><span>' +
    e([noHall ? '' : r.hall || T('Sal ikke valgt', 'No hall chosen'), r.type && type(r.type), r.status !== 'confirmed' && ST(r.status)].filter(Boolean).join(', ')) + '</span></span>' + (fl ? '<span class="flags">' + fl + '</span>' : '') + '</button>' +
    (U.f === 'sal' && U.view === 'bookinger' ? '<div class="valg2">' + HALLS.map(function (h) { var o = hold(r.day, h, r.id); return '<button type="button" data-a="sethall" data-v="' + e(r.id) + '" data-h="' + h + '"' + (o && o.status === 'confirmed' ? ' disabled' : '') + '>' + h + (o ? ' (' + T('opptatt', 'taken') + ')' : '') + '</button>'; }).join('') + '</div>' : '') + '</li>';
}
function months(list) {   // a list under one heading for each month
  var h = '', cur = ''; list.forEach(function (r) { var k = (r.day || '').slice(0, 7); if (k !== cur || !h) { h += (h ? '</ul>' : '') + '<h2 class="mnd" id="m-' + k + '">' + (k ? big(MON[LANG][+k.slice(5) - 1]) + ' ' + k.slice(0, 4) : T('Uten dato', 'No date')) + '</h2><ul class="liste">'; cur = k; } h += row(r); }); return h + (h ? '</ul>' : '');
}
function freeLine(r) {   // the first thing to know before answering
  if (isVisit(r) || !r.day) return ''; return '<span class="ledige">' + HALLS.map(function (h) { var o = hold(r.day, h, r.id), c = o ? o.status === 'confirmed' ? 'c' : 'b' : 'f'; return '<span class="' + c + '">' + h + ': ' + (o ? o.status === 'confirmed' ? T('opptatt', 'taken') : T('reservert', 'reserved') : small(r, h) ? T('ledig, men for liten', 'free, but too small') : T('ledig', 'free')) + '</span>'; }).join('') + '</span>';
}
function ask(r) {
  var on = P && P.k === 'b' && P.id === r.id;
  return '<li><button type="button" class="sporsmal' + (fresh[r.id] ? ' ny' : '') + '" data-a="open" data-v="' + e(r.id) + '" aria-current="' + !!on + '"><span class="over"><b>' + e(name(r)) + '</b><span class="tid' + (r.status === 'new' && hrs(r) >= 20 ? ' sen' : '') + '">' + (r.status === 'new' ? ago(r) : ST(r.status)) + '</span></span>' +
    '<span class="vil">' + (isVisit(r) ? T('Vil komme på visning', 'Wants a viewing') : r.day ? T('Vil booke ', 'Wants to book ') + nice(r.day) : T('Ingen dato', 'No date')) + '</span>' + ([r.type && type(r.type), r.guests && r.guests + T(' gjester', ' guests'), r.hall].filter(Boolean).length ? '<span class="mer">' + e([r.type && type(r.type), r.guests && r.guests + T(' gjester', ' guests'), r.hall].filter(Boolean).join(', ')) + '</span>' : '') + freeLine(r) + '</button></li>';
}

/* ---------- the five pages ---------- */
function gjore() {
  var x = lists(), fix = [['kontakt', x.kontakt.length, T('mangler telefon og e-post', 'have no phone or email')], ['sjekk', x.sjekk.length, T('må sjekkes', 'need a check')], ['sal', x.sal.length, T('er lagt i Royal Banquet uten at salen er bekreftet', 'are in Royal Banquet, but the hall is not certain')]].filter(function (f) { return f[1]; });
  return '<h1>' + T('Å gjøre', 'To do') + '</h1><div class="to"><section><h2>' + (x.wait.length ? T('Svar kundene', 'Answer the customers') + ' <span class="n">' + x.wait.length + '</span>' : T('Alle har fått svar', 'Everyone has an answer')) + '</h2>' +
    (x.wait.length ? '<ul class="sp">' + x.wait.map(ask).join('') + '</ul>' : '<p class="none">' + T('Nye forespørsler kommer hit av seg selv.', 'New requests appear here by themselves.') + '</p>') +
    (x.talk.length ? '<h2>' + T('Besvart, venter på kunden', 'Answered, waiting for the customer') + '</h2><ul class="sp">' + x.talk.map(ask).join('') + '</ul>' : '') + '</section><section>' +
    (fix.length ? '<h2>' + T('Rett opp', 'Fix') + '</h2><ul class="fiks">' + fix.map(function (f) { return '<li>' + btn('fix', f[0], '<b>' + f[1] + '</b><span>' + (f[1] === 1 ? T('booking ', 'booking ') : T('bookinger ', 'bookings ')) + f[2] + '</span>') + '</li>'; }).join('') + '</ul>' : '') +
    (x.res.length ? '<h2>' + T('Reservert, ikke bekreftet', 'Reserved, not confirmed') + '</h2><ul class="liste">' + x.res.map(function (r) { return row(r); }).join('') + '</ul>' : '') +
    '<h2>' + T('Neste arrangementer', 'Next events') + '</h2>' + (x.neste.length ? '<div class="kort">' + months(x.neste.slice(0, 5)) + '</div>' + btn('fix', 'neste', T('Se alle ', 'See all ') + x.neste.length, 'line') : '<p class="none">' + T('Ingen bookinger ennå.', 'No bookings yet.') + '</p>') + '</section></div>';
}
function strip(k, h) { var o = hold(k, h); return o ? '<span class="' + (o.status === 'confirmed' ? 'c' : 'b') + (live(o) && noContact(o) ? ' m' : '') + '"><em>' + e(name(o)) + '</em></span>' : '<span class="f"><em>' + (U.cal ? T('Ledig', 'Free') : SHORT[h]) + '</em></span>'; }
function kalender() {
  var hs = U.cal ? [U.cal] : HALLS, f = new Date(U.y, U.m, 1), lead = (f.getDay() + 6) % 7, len = new Date(U.y, U.m + 1, 0).getDate(), t = D(today), y0 = t.getFullYear(), ys = [y0, y0 + 1, y0 + 2, y0 + 3], first = U.y === y0 && U.m === t.getMonth(), mk = U.y + '-' + String(U.m + 1).padStart(2, '0');
  var h = '<h1>' + T('Kalender', 'Calendar') + '</h1>' + seg('cal', U.cal, [['', T('Begge saler', 'Both halls')], [RB, RB], [CH, CH]]) + '<div class="calh">' + '<button type="button" data-a="step" data-v="-1" aria-label="' + T('Forrige måned', 'Previous month') + '"' + (first ? ' disabled' : '') + '>‹</button><select id="cm" aria-label="' + T('Måned', 'Month') + '">' + opt(Object.keys(MON.nb), U.m, function (i) { return big(MON[LANG][i]); }) + '</select><select id="cy" aria-label="' + T('År', 'Year') + '">' + opt(ys, U.y) + '</select><button type="button" data-a="step" data-v="1" aria-label="' + T('Neste måned', 'Next month') + '">›</button>' + (first ? '' : btn('idag', '', T('I dag', 'Today'), 'line')) + '</div>';
  h += '<div class="cal' + (U.cal ? ' en' : '') + '"><div class="dow" aria-hidden="true">' + [1, 2, 3, 4, 5, 6, 0].map(function (i) { return '<span>' + WD[LANG][i].slice(0, 3) + '</span>'; }).join('') + '</div><div class="days">' + '<i></i>'.repeat(lead);
  for (var n = 1; n <= len; n++) {
    var k = key(new Date(U.y, U.m, n)), q = L.filter(function (r) { return r.day === k && (r.status === 'new' || r.status === 'answered') && !isVisit(r) && (!U.cal || !r.hall || r.hall === U.cal); }).length;
    h += '<button type="button" data-a="day" data-v="' + k + '" class="' + (k < today ? 'past' : '') + (k === today ? ' now' : '') + '" aria-current="' + !!(P && P.k === 'day' && P.d === k) + '" aria-label="' + e(nice(k) + '. ' + hs.map(function (x) { var o = hold(k, x); return x + ': ' + (o ? ST(o.status) + ', ' + name(o) : T('ledig', 'free')); }).join('. ') + (q ? '. ' + q + T(' venter på svar', ' waiting') : '')) + '"><b>' + n + '</b>' + (q ? '<u title="' + T('Forespørsler', 'Requests') + '">' + q + '</u>' : '') + '<span class="st" aria-hidden="true">' + hs.map(function (x) { return strip(k, x); }).join('') + '</span></button>';
  }
  h += '</div></div><p class="key"><span><i class="f"></i>' + T('Ledig', 'Free') + '</span><span><i class="b"></i>' + T('Reservert, fortsatt åpen på nettsiden', 'Reserved, still open on the website') + '</span><span><i class="c"></i>' + T('Bekreftet, stengt på nettsiden', 'Confirmed, closed on the website') + '</span><span><i class="q"></i>' + T('Venter på svar', 'Waiting for an answer') + '</span></p>' + (U.cal ? '' : '<p class="none">' + T('Øverst: Royal Banquet. Nederst: Celebration Hub. Lotus kommer når salen åpner.', 'Top: Royal Banquet. Bottom: Celebration Hub. Lotus appears when the hall opens.') + '</p>');
  var ag = L.filter(function (r) { return (r.status === 'confirmed' || r.status === 'booked') && (r.day || '').slice(0, 7) === mk && (!U.cal || r.hall === U.cal); }).sort(function (a, b) { return a.day < b.day ? -1 : 1; });
  return h + '<section class="agenda"><h2>' + big(MON[LANG][U.m]) + ': ' + ag.length + (ag.length === 1 ? T(' booking', ' booking') : T(' bookinger', ' bookings')) + '</h2>' + (ag.length ? '<ul class="liste">' + ag.map(function (r) { return row(r, !!U.cal); }).join('') + '</ul>' : '') + '</section>';
}
function find() {
  var x = lists(), q = U.q.trim().toLowerCase().replace(/\./g, ''), l = q ? L.slice().sort(function (a, b) { return (a.day || '9') < (b.day || '9') ? -1 : 1; }) : x[U.f] || x.neste; if (U.h) l = l.filter(function (r) { return r.hall === U.h; });
  if (q) { var dig = q.replace(/\D/g, ''); l = l.filter(function (r) { return [name(r), r.email, r.hall, r.type, r.note, r.day, r.day && nice(r.day)].join(' ').toLowerCase().replace(/\./g, '').indexOf(q) > -1 || dig.length > 2 && /^[\d\s+]+$/.test(q) && String(r.phone).replace(/\D/g, '').indexOf(dig) > -1; }); } return l;
}
function res() {
  var l = find(), t = U.q ? '' : { sal: T('Trykk på riktig sal, så er den bekreftet.', 'Press the right hall, and it is confirmed.'), kontakt: T('Trykk på en booking og skriv inn nummeret.', 'Press a booking and type in the number.'), sjekk: T('Trykk på en booking for å se hva som må sjekkes.', 'Press a booking to see what to check.') }[U.f];
  return (t && l.length ? '<p class="hjelp">' + t + '</p>' : '') + (l.length ? months(l) : '<p class="none stor">' + (U.q ? T('Ingen treff på «', 'Nothing found for “') + e(U.q) + T('».', '”.') : U.f === 'neste' ? T('Ingen bookinger.', 'No bookings.') : T('Ingenting her. Alt er i orden.', 'Nothing here. All is in order.')) + '</p>');
}
function bookinger() {
  var x = lists(), F = [['neste', T('Kommende', 'Upcoming')], ['kontakt', T('Mangler kontakt', 'No contact details')], ['sjekk', T('Må sjekkes', 'Needs a check')], ['sal', T('Usikker sal', 'Hall not certain')], ['for', T('Tidligere', 'Past')], ['nei', T('Avslått', 'Declined')]].filter(function (f) { return f[0] === 'neste' || f[0] === U.f || x[f[0]].length; });
  return '<h1>' + T('Bookinger', 'Bookings') + '</h1><div class="verk"><label class="sok"><span class="vh">' + T('Søk', 'Search') + '</span><input type="search" id="q" value="' + e(U.q) + '" placeholder="' + T('Søk etter navn, telefon eller dato', 'Search by name, phone or date') + '"></label><label class="hs"><span class="vh">' + T('Sal', 'Hall') + '</span><select id="fh"><option value="">' + T('Begge saler', 'Both halls') + '</option>' + opt(HALLS, U.h) + '</select></label></div>' +
    '<div class="filter" role="group" aria-label="' + T('Vis', 'Show') + '">' + F.map(function (f) { return '<button type="button" data-a="f" data-v="' + f[0] + '" aria-pressed="' + (U.f === f[0] && !U.q) + '" class="' + (/kontakt|sjekk|sal/.test(f[0]) ? 'obs' : '') + '">' + f[1] + ' <b>' + x[f[0]].length + '</b></button>'; }).join('') + '</div><div id="res">' + res() + '</div>';
}
function mine(m) { var q = String(m.subject).match(/^(?:(\d{4}-\d\d-\d\d)|Visning|Ønske om visning|Forespørsel) – (.+)$/); return q && L.filter(function (r) { return r.name === q[2] && (q[1] ? r.day === q[1] : r.mode === 'visit'); })[0]; }   // the page's own notice about a request
function epost() {
  var h = '<h1>' + T('E-post', 'Email') + '</h1><div class="verk">' + seg('box', M.box, [['INBOX', T('Innboks', 'Inbox') + (M.unread ? ' (' + M.unread + ')' : '')], ['Sent', T('Sendt', 'Sent')]]) + btn('write', '', T('Skriv ny e-post', 'Write a new email'), 'go') + '</div>';
  return h + (M.err ? '<p class="warn">' + e(M.err) + '</p>' + btn('mail', '', T('Prøv igjen', 'Try again'), 'line') : !M.list ? '<p class="none">' + T('Henter e-post …', 'Loading email …') + '</p>' : !M.list.length ? '<p class="none stor">' + (M.box === 'Sent' ? T('Ingen sendte e-poster ennå.', 'No sent emails yet.') : T('Innboksen er tom.', 'The inbox is empty.')) + '</p>' : '<ul class="post">' + M.list.map(function (m) {
    var d = new Date(m.ts * 1000), k = key(d), r = M.box === 'INBOX' && mine(m);
    return '<li><button type="button" data-a="read" data-v="' + m.uid + '" class="' + (m.seen || M.box === 'Sent' ? '' : 'un') + '" aria-current="' + !!(P && P.k === 'mail' && P.uid === m.uid) + '"><b>' + e(r ? r.name : m.who) + '</b><time>' + (k === today ? String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : dm(k)) + '</time><span>' + e(r ? (r.mode === 'visit' ? T('Forespørsel om visning', 'Viewing request') : T('Forespørsel om ', 'Request for ') + nice(r.day)) : m.subject || T('(uten emne)', '(no subject)')) + '</span></button></li>'; }).join('') + '</ul>');
}
function mer() {
  var t = D(today), fra = { month: new Date(t.getFullYear(), t.getMonth(), 1), year: new Date(t.getFullYear(), 0, 1), all: new Date(0) }[U.per], per = L.filter(function (r) { return r.src !== 'old' && r.ts * 1000 >= fra; }), cnt = function (s) { return per.filter(function (r) { return r.status === s; }).length; }, w = { view: 0, wa: 0, call: 0 };
  Object.keys(hits).forEach(function (d) { if (D(d) >= fra) Object.keys(w).forEach(function (k) { w[k] += +hits[d][k] || 0; }); });
  return '<h1>' + T('Mer', 'More') + '</h1><section><h2>' + T('Tall fra nettsiden', 'Website numbers') + '</h2>' + seg('per', U.per, [['month', T('Denne måneden', 'This month')], ['year', T('I år', 'This year')], ['all', T('Alt', 'All')]]) + '<dl class="tall">' + [[w.view, T('besøk', 'visits')], [per.length, T('forespørsler', 'requests')], [cnt('confirmed'), T('ble bekreftet', 'were confirmed')], [w.wa, T('trykket på WhatsApp', 'pressed WhatsApp')], [w.call, T('trykket på et telefonnummer', 'pressed a phone number')]].map(function (x) { return '<div><dt>' + x[1] + '</dt><dd>' + x[0] + '</dd></div>'; }).join('') + '</dl></section>' +
    '<section><h2>' + T('Språk', 'Language') + '</h2>' + seg('lang', LANG, [['nb', 'Norsk'], ['en', 'English']]) + '</section><section><h2>' + T('Passord', 'Password') + '</h2><details><summary>' + T('Bytt passord', 'Change password') + '</summary><form data-f="password"><label>' + T('Gammelt passord', 'Old password') + '<input type="password" name="old" required autocomplete="current-password"></label><label>' + T('Nytt passord (minst 12 tegn)', 'New password (at least 12 characters)') + '<input type="password" name="p" required minlength="12" autocomplete="new-password"></label><button class="go">' + T('Bytt passord', 'Change password') + '</button></form></details></section>' +
    '<section><form method="post" action="./"><input type="hidden" name="csrf" value="' + e(csrf) + '"><input type="hidden" name="a" value="logout"><button class="line">' + T('Logg ut', 'Log out') + '</button></form></section>';
}

/* ---------- the panel ---------- */
function fields(r, few) {
  return '<label>' + T('Navn', 'Name') + '<input name="name" maxlength="100" value="' + e(r.name) + '"' + (few ? ' required' : '') + '></label><div class="to2"><label>' + T('Dato', 'Date') + '<input type="date" name="day" value="' + e(r.day) + '"' + (few ? ' required' : '') + '></label><label>' + T('Sal', 'Hall') + '<select name="hall"' + (few ? ' required' : '') + '>' + opt(HALLS, r.hall, null, true) + '</select></label></div><div class="to2"><label>' + T('Telefon', 'Phone') + '<input name="phone" type="tel" maxlength="30" value="' + e(r.phone) + '"></label><label>' + T('E-post', 'Email') + '<input name="email" type="email" maxlength="150" value="' + e(r.email) + '"></label></div><div class="to2"><label>' + T('Feiring', 'Celebration') + '<select name="type">' + opt(Object.keys(TY), r.type, type, true) + '</select></label><label>' + T('Gjester', 'Guests') + '<select name="guests">' + opt(GU, r.guests, null, true) + '</select></label></div>';
}
function halls(r, act, cur) {   // choose a hall, and see at once if it is free
  return '<div class="saler">' + HALLS.map(function (h) { var o = hold(r.day, h, r.id), c = o && o.status === 'confirmed'; return '<button type="button" data-a="' + act + '" data-v="' + e(r.id) + '" data-h="' + h + '" aria-pressed="' + (cur === h) + '"' + (c ? ' disabled' : '') + '><b>' + h + '</b><span class="' + (c ? 'c' : o ? 'b' : 'f') + '">' + (c ? T('Opptatt: ', 'Taken: ') + e(name(o)) : o ? T('Reservert: ', 'Reserved: ') + e(name(o)) : act === 'sethall' && h === r.hall ? T('Står her nå', 'Is here now') : small(r, h) ? T('Ledig, men for liten', 'Free, but too small') : T('Ledig', 'Free')) + '</span></button>'; }).join('') + '</div>';
}
function contact(r) {
  var d = String(r.phone || '').replace(/[^\d+]/g, ''), wa = d.replace(/^00/, '').replace(/^\+/, ''); if (wa.length === 8) wa = '47' + wa;
  return (d ? '<a class="btn" href="tel:' + e(d) + '">' + T('Ring ', 'Call ') + e(tel(r.phone)) + '</a><a class="btn" target="_blank" rel="noopener" href="https://wa.me/' + e(wa) + '">WhatsApp</a>' : '') + (r.email ? btn('write', r.id, T('Skriv e-post', 'Write an email')) : '');
}
function booking(r) {
  var s = r.status === 'mail_failed' ? 'new' : r.status, v = isVisit(r), c = check(r), h = '<div class="hode"><span class="pill p-' + e(s) + '">' + ST(s) + '</span><h2 id="ph" tabindex="-1">' + e(name(r)) + '</h2><p class="nar">' + (v ? T('Vil komme på visning', 'Wants a viewing') : r.day ? big(nice(r.day)) : T('Ingen dato', 'No date')) + (r.hall ? '<br>' + e(r.hall) : '') + '</p></div>';
  if (tell === r.id && s === 'confirmed' && !noContact(r)) h += '<div class="boks bra"><h3>' + T('Si fra til kunden', 'Tell the customer') + '</h3><p>' + T('Datoen er stengt på nettsiden. Kunden får ikke beskjed av seg selv.', 'The date is closed on the website. The customer is not told automatically.') + '</p></div>';
  if (noContact(r) && s !== 'closed') h += '<form class="boks obs" data-f="contact" data-id="' + e(r.id) + '"><h3>' + T('Mangler telefon og e-post', 'No phone or email') + '</h3><div class="to2"><label>' + T('Telefon', 'Phone') + '<input name="phone" type="tel" maxlength="30" autocomplete="off"></label><label>' + T('E-post', 'Email') + '<input name="email" type="email" maxlength="150" autocomplete="off"></label></div><button>' + T('Lagre', 'Save') + '</button></form>';
  else h += '<div class="kontakt">' + contact(r) + '</div>' + (r.email ? '<p class="adr">' + e(r.email) + '</p>' : '');
  if (r.guess) h += '<div class="boks obs"><h3>' + T('Er dette riktig nummer?', 'Is this the right number?') + '</h3><p>' + T('Nummeret er hentet fra notatet i den gamle bookingen.', 'The number was taken from the note in the old booking.') + '</p>' + btn('guess', r.id, T('Ja, det stemmer', 'Yes, it is right')) + '</div>';
  if (c && s !== 'closed') h += '<div class="boks obs"><h3>' + T('Må sjekkes', 'Needs a check') + '</h3><p>' + e(big(c)) + '</p>' + btn('checked', r.id, T('Ferdig sjekket', 'Checked')) + '</div>';
  if (r.nohall && live(r)) h += '<div class="boks obs"><h3>' + T('Hvilken sal?', 'Which hall?') + '</h3><p>' + T('Den gamle nettsiden sa ikke hvilken sal det gjelder.', 'The old website did not say which hall.') + '</p>' + halls(r, 'sethall', '') + '</div>';
  if (s === 'new' || s === 'answered' || s === 'booked') {
    h += '<section class="svar"><h3>' + T('Hva er avtalt?', 'What is agreed?') + '</h3>';
    if (v) h += (s === 'new' ? btn('status', r.id, T('Jeg har svart kunden', 'I have answered'), 'go').replace('data-v', 'data-s="answered" data-v') : '') + btn('edit', '', T('Kunden vil booke en dato', 'The customer wants to book a date'), 'line');
    else if (!r.day) h += '<p>' + T('Velg en dato først.', 'Choose a date first.') + '</p>' + btn('edit', '', T('Velg dato', 'Choose a date'), 'go');
    else {
      var pick = P.hall || r.hall, free = HALLS.filter(function (x) { return !hold(r.day, x, r.id) && !small(r, x); }); if (!pick && free.length === 1) pick = P.hall = free[0]; var o = pick && hold(r.day, pick, r.id), full = o && o.status === 'confirmed'; if (full) { pick = free.length === 1 ? free[0] : ''; P.hall = pick; }
      h += halls(r, 'pick', pick) + (HALLS.every(function (x) { var q = hold(r.day, x, r.id); return q && q.status === 'confirmed'; }) ? '<p class="warn">' + T('Begge saler er opptatt denne dagen.', 'Both halls are taken on this date.') + '</p>' : '<div class="valg"><button type="button" class="go" data-a="status" data-s="confirmed" data-v="' + e(r.id) + '"' + (pick ? '' : ' disabled') + '>' + T('Bekreft booking', 'Confirm booking') + '</button><span>' + (pick ? T('Stenger datoen på nettsiden.', 'Closes the date on the website.') : T('Velg sal først.', 'Choose a hall first.')) + '</span></div>' +
        (s === 'booked' ? '' : '<div class="valg"><button type="button" class="line" data-a="status" data-s="booked" data-v="' + e(r.id) + '"' + (pick ? '' : ' disabled') + '>' + T('Reserver', 'Reserve') + '</button><span>' + T('Holder av datoen. Andre kan fortsatt spørre.', 'Holds the date. Others can still ask.') + '</span></div>')) + (s === 'new' ? '<div class="valg"><button type="button" class="line" data-a="status" data-s="answered" data-v="' + e(r.id) + '">' + T('Jeg har svart', 'I have answered') + '</button><span>' + T('Ingenting er avtalt ennå.', 'Nothing is agreed yet.') + '</span></div>' : '');
      if (r.guests === 'Over 1 100') h += '<p class="warn">' + T('Så mange gjester trenger begge salene. Legg også inn en booking i den andre salen.', 'This many guests need both halls. Add a booking in the other hall too.') + '</p>';
    }
    h += '</section>';
  }
  var note = String(r.note || '').replace(/\n?\(Sjekk: [\s\S]*?\)(?=\s*(\n|$))/, '').trim();
  var f = [[T('Melding', 'Message'), r.msg], [T('Feiring', 'Celebration'), r.type && type(r.type)], [T('Gjester', 'Guests'), r.guests], [T('Pakke', 'Package'), r.pkg], [T('Scene', 'Stage'), { elfenben: 'Elfenben og gull', krystall: 'Krystallhagen', roser: 'Røde roser', mehndi: 'Mehndi-huske', mesob: 'Mesob' }[r.scene]], [T('Passer best', 'Suits best'), (r.visit || []).join(', ')], [T('Venteliste', 'Waiting list'), r.wait && T('Ja', 'Yes')], [T('Språk', 'Language'), r.src || r.lang !== 'en' ? '' : T('Engelsk', 'English')], [T('Kom inn', 'Received'), r.src === 'old' ? T('Fra den gamle nettsiden', 'From the old website') : r.at && dm(r.at.slice(0, 10)) + (r.at.length > 11 ? T(' kl. ', ' at ') + r.at.slice(11) : '')]].filter(function (x) { return x[1]; });
  h += '<dl class="fakta">' + f.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + e(x[1]) + '</dd></div>'; }).join('') + '</dl><form data-f="note" data-id="' + e(r.id) + '"><label>' + T('Notat (bare dere ser det)', 'Note (only you see it)') + '<textarea name="note" rows="' + Math.min(9, Math.max(3, note.split('\n').length + Math.floor(note.length / 48))) + '" maxlength="5000">' + e(note) + '</textarea></label><button class="line">' + T('Lagre notat', 'Save note') + '</button></form>';
  if (P.edit) h += '<form class="boks" data-f="edit" data-id="' + e(r.id) + '" id="endre"><h3>' + T('Endre', 'Edit') + '</h3>' + fields(r) + '<div class="par"><button class="go">' + T('Lagre endringer', 'Save changes') + '</button>' + btn('edit', '', T('Avbryt', 'Cancel'), 'line') + '</div></form>';
  h += '<div class="bunn">' + (P.edit ? '' : btn('edit', '', T('Endre dato, sal eller navn', 'Change date, hall or name'), 'line'));
  if (P.sure) h += '<div class="boks fare"><p>' + (P.sure === 'del' ? T('Slette for godt? Dette kan ikke angres.', 'Delete for good? This cannot be undone.') : T('Avlyse? Datoen blir ledig på nettsiden med en gang.', 'Cancel it? The date opens on the website at once.')) + '</p><div class="par">' + (P.sure === 'del' ? btn('del', r.id, T('Ja, slett', 'Yes, delete'), 'red') : '<button type="button" class="red" data-a="status" data-s="closed" data-v="' + e(r.id) + '">' + T('Ja, avlys', 'Yes, cancel it') + '</button>') + btn('sure', '', T('Nei', 'No'), 'line') + '</div></div>';
  else h += s === 'confirmed' || s === 'booked' ? btn('sure', 'avlys', T('Avlys bookingen', 'Cancel the booking'), 'txt') : (s === 'closed' ? btn('status', r.id, T('Åpne igjen', 'Open again'), 'line').replace('data-v', 'data-s="new" data-v') : btn('status', r.id, T('Avslå', 'Decline'), 'txt').replace('data-v', 'data-s="closed" data-v')) + btn('sure', 'del', T('Slett', 'Delete'), 'txt');
  return h + '</div>';
}
function dayPanel(k) {
  var q = L.filter(function (r) { return r.day === k && (r.status === 'new' || r.status === 'answered') && !isVisit(r); });
  return '<div class="hode"><h2 id="ph" tabindex="-1">' + big(nice(k)) + '</h2></div>' + HALLS.map(function (h) { var o = L.filter(function (r) { return r.day === k && r.hall === h && (r.status === 'confirmed' || r.status === 'booked'); }); return '<section class="dsal"><h3>' + h + '</h3>' + (o.length ? '<ul class="liste">' + o.map(function (r) { return row(r, true); }).join('') + '</ul>' : '<p class="ledig">' + T('Ledig', 'Free') + '</p>') + (k >= today && !o.some(function (r) { return r.status === 'confirmed'; }) ? '<button type="button" class="line" data-a="ny" data-v="' + k + '" data-h="' + h + '">' + T('Legg inn booking', 'Add a booking') + '</button>' : '') + '</section>'; }).join('') +
    (q.length ? '<section class="dsal"><h3>' + T('Spør om denne dagen', 'Asking about this date') + '</h3><ul class="sp">' + q.map(ask).join('') + '</ul></section>' : '');
}
function newPanel() {
  return '<div class="hode"><h2 id="ph" tabindex="-1">' + T('Ny booking', 'New booking') + '</h2></div><form data-f="add">' + fields(P.r, true) + '<p id="sjekk" class="svarlinje" role="status"></p><label>' + T('Notat', 'Note') + '<textarea name="note" rows="3" maxlength="5000">' + e(P.r.note) + '</textarea></label><fieldset><legend>' + T('Er den avtalt?', 'Is it agreed?') + '</legend><label class="radio"><input type="radio" name="status" value="confirmed" checked><span><b>' + T('Bekreftet', 'Confirmed') + '</b>' + T('Stenger datoen på nettsiden.', 'Closes the date on the website.') + '</span></label><label class="radio"><input type="radio" name="status" value="booked"><span><b>' + T('Reservert', 'Reserved') + '</b>' + T('Holder av datoen. Andre kan fortsatt spørre.', 'Holds the date. Others can still ask.') + '</span></label><label class="radio"><input type="radio" name="status" value="new"><span><b>' + T('Venter på svar', 'Waiting for an answer') + '</b>' + T('Kunden har spurt. Legges i «Å gjøre».', 'The customer has asked. Goes to “To do”.') + '</span></label></fieldset><label id="spurt" hidden>' + T('Når spurte kunden?', 'When did the customer ask?') + '<input type="date" name="asked" max="' + today + '" value="' + today + '"></label><button class="go">' + T('Lagre booking', 'Save booking') + '</button></form>';
}
function mailPanel() {
  var o = P.one, r = o && P.box === 'INBOX' && mine(o); if (!o) return '<p class="none">' + T('Åpner …', 'Opening …') + '</p>';
  return '<div class="hode"><h2 id="ph" tabindex="-1">' + e(o.subject || T('(uten emne)', '(no subject)')) + '</h2><p class="nar">' + e(o.who) + (o.reply ? '<br>' + e(o.reply) : '') + '</p></div><div class="par">' + (r ? btn('open', r.id, T('Åpne forespørselen', 'Open the request'), 'go') : o.reply ? btn('reply', '', T('Svar', 'Reply'), 'go') : '') + '</div><div class="brev">' + e(o.text || T('(ingen tekst)', '(no text)')) + '</div>' + (o.files.length ? '<h3>' + T('Vedlegg', 'Attachments') + '</h3><p class="par">' + o.files.map(function (f, i) { return '<a class="btn line" href="api.php?a=file&amp;box=' + P.box + '&amp;uid=' + o.uid + '&amp;i=' + i + '">' + e(f.name) + ' (' + Math.max(1, Math.round(f.size / 1024)) + ' kB)</a>'; }).join('') + '</p>' : '');
}
function drafts(r) {   // ready-made answers in the customer's language. The owner reads and changes them before sending.
  var en = r.lang === 'en', keep = LANG; LANG = en ? 'en' : 'nb'; var n = r.name.split(' ')[0], hi = (en ? 'Hi ' : 'Hei ') + n + ',\n\n', bye = en ? '\n\nKind regards\nGet2Gether' : '\n\nVennlig hilsen\nGet2Gether', d = r.day ? nice(r.day) : '', fr = r.day ? HALLS.filter(function (h) { return !hold(r.day, h, r.id) && !small(r, h); }) : [], a = []; LANG = keep;
  if (r.status === 'confirmed') a.push(['ok', T('Bekreft bookingen', 'Confirm the booking'), en ? 'We confirm that ' + r.hall + ' is booked for you on ' + d + '.\n\nSee you there!' : 'Vi bekrefter at ' + r.hall + ' er booket til dere ' + d + '.\n\nVi gleder oss til å se dere!']);
  else { if (d && fr.length) a.push(['ledig', T('Datoen er ledig', 'The date is free'), en ? 'Thank you for your request. ' + fr.join(' and ') + (fr.length > 1 ? ' are' : ' is') + ' free on ' + d + '.\n\nWould you like to come and see the venue? Tell us which day and time suits you.' : 'Takk for forespørselen. ' + fr.join(' og ') + ' er ledig ' + d + '.\n\nVil dere komme og se lokalet? Skriv gjerne hvilken dag og tid som passer.']); if (d) a.push(['full', T('Datoen er opptatt', 'The date is taken'), en ? 'Thank you for your request. Unfortunately we are fully booked on ' + d + '.\n\nIs there another date that suits you?' : 'Takk for forespørselen. Vi er dessverre fullbooket ' + d + '.\n\nHar dere en annen dato som passer?']);
    a.push(['visning', T('Avtal visning', 'Arrange a viewing'), en ? 'Thank you for contacting us. You are welcome to come and see the venue.\n\nWhich day and time suits you?' : 'Takk for at dere tok kontakt. Dere er velkommen på visning.\n\nHvilken dag og tid passer for dere?']); }
  a.forEach(function (x) { x[2] = hi + x[2] + bye; }); a.empty = hi + bye; a.subj = (en ? 'Your request to Get2Gether' : 'Forespørselen deres til Get2Gether') + (d ? ', ' + d : ''); return a;
}
function writePanel() {
  var r = P.id && by(P.id), a = r ? drafts(r) : [];
  return '<div class="hode"><h2 id="ph" tabindex="-1">' + (P.mid ? T('Svar', 'Reply') : r ? T('E-post til ', 'Email to ') + e(r.name) : T('Ny e-post', 'New email')) + '</h2></div>' + (a.length ? '<p class="small">' + T('Velg et ferdig svar, og endre det som du vil:', 'Choose a ready answer and change it as you like:') + '</p><div class="par ferdig">' + a.map(function (x, i) { return btn('tpl', i, x[1], 'line'); }).join('') + '</div>' : '') +
    '<form data-f="send"><label>' + T('Til', 'To') + '<input name="to" type="email" required value="' + e(P.to) + '"></label><label>' + T('Emne', 'Subject') + '<input name="subject" maxlength="150" value="' + e(P.subject) + '"></label><label>' + T('Melding', 'Message') + '<textarea name="text" rows="11" required>' + e(P.text) + '</textarea></label><button class="go"' + (busy ? ' disabled' : '') + '>' + (busy ? T('Sender …', 'Sending …') : T('Send e-post', 'Send email')) + '</button></form>';
}
function panel() {
  var el = $('#panel'), y = el.scrollTop; document.body.classList.toggle('apen', !!P); if (!P) { el.innerHTML = ''; el.hidden = true; return; }
  var r = P.k === 'b' && by(P.id); if (P.k === 'b' && !r) { P = back.pop() || null; return panel(); }
  el.hidden = false; el.innerHTML = '<div class="ptop">' + (back.length ? btn('pback', '', '‹ ' + T('Tilbake', 'Back'), 'txt') : '<span></span>') + '<button type="button" class="lukk" data-a="close">' + T('Lukk', 'Close') + '<i aria-hidden="true">×</i></button></div><div class="pin">' + (P.k === 'b' ? booking(r) : P.k === 'day' ? dayPanel(P.d) : P.k === 'new' ? newPanel() : P.k === 'mail' ? mailPanel() : writePanel()) + '</div>'; el.scrollTop = y;
}

/* ---------- drawing ---------- */
var IC = { gjore: '<path d="M4 6.5l1.8 1.8L9 5M4 13.5l1.8 1.8L9 12M4 20.5l1.8 1.8L9 19M12.5 7H21M12.5 14H21M12.5 21H21"/>', kalender: '<path d="M3.5 6h17v15h-17zM3.5 10.5h17M8 3v5M16 3v5"/>', bookinger: '<path d="M4 6h16M4 12h16M4 18h16"/>', epost: '<path d="M3 6h18v13H3zM3 7l9 7 9-7"/>', mer: '<path d="M5 12h.01M12 12h.01M19 12h.01"/>' };
function nav() {
  var w = L.filter(function (r) { return r.status === 'new'; }).length; document.title = (w ? '(' + w + ') ' : '') + 'Get2Gether';
  $('#nav').innerHTML = [['gjore', T('Å gjøre', 'To do'), w], ['kalender', T('Kalender', 'Calendar'), 0], ['bookinger', T('Bookinger', 'Bookings'), 0], ['epost', T('E-post', 'Email'), M.unread], ['mer', T('Mer', 'More'), 0]].map(function (x) { return '<button type="button" data-a="view" data-v="' + x[0] + '"' + (U.view === x[0] ? ' aria-current="page"' : '') + '><svg viewBox="0 0 24 26" aria-hidden="true" class="' + (x[0] === 'mer' ? 'pr' : '') + '">' + IC[x[0]] + '</svg><span>' + x[1] + '</span>' + (x[2] ? '<b class="n">' + x[2] + '</b>' : '') + '</button>'; }).join('');
  $('#ny').innerHTML = '+ ' + T('Ny booking', 'New booking');
}
function main() { var a = document.activeElement, id = a && a.id && a.closest('#main') && a.id, s = id && a.selectionStart; $('#main').className = 'v-' + U.view; $('#main').innerHTML = { gjore: gjore, kalender: kalender, bookinger: bookinger, epost: epost, mer: mer }[U.view](); if (id && $('#' + id)) { $('#' + id).focus({ preventScroll: true }); try { $('#' + id).setSelectionRange(s, s); } catch (x) {} } }
function draw() { nav(); if (!(U.view === 'mer' && $('#main details[open]'))) main(); if (!typed) panel(); }
function mark() { document.querySelectorAll('#main [aria-current=true]').forEach(function (b) { b.setAttribute('aria-current', 'false'); }); if (!P) return; var v = P.k === 'b' ? P.id : P.k === 'day' ? P.d : P.k === 'mail' ? String(P.uid) : ''; document.querySelectorAll('#main [data-a=open],#main [data-a=day],#main [data-a=read]').forEach(function (b) { if (b.dataset.v === v) b.setAttribute('aria-current', 'true'); }); }
function leave() { return !typed || confirm(T('Du har skrevet noe som ikke er lagret. Vil du forlate det?', 'You have written something that is not saved. Leave it?')); }
/** Shows something in the panel. deep = came from inside the panel, so "Back" leads there. */
function show(p, deep) {
  if (!leave()) return false; typed = false; var had = !!P; if (deep && P) back.push(P); else back = []; P = p; if (!had) { from = document.activeElement && document.activeElement.dataset ? { a: document.activeElement.dataset.a, v: document.activeElement.dataset.v } : null; history.pushState({ v: U.view, p: 1 }, ''); }
  panel(); $('#panel').scrollTop = 0; mark(); var h = $('#ph'); if (h) h.focus({ preventScroll: true }); return true;
}
function shut(viaBack) {
  if (!P) return true; if (!leave()) { if (viaBack) history.pushState({ v: U.view, p: 1 }, ''); return false; } typed = false; P = null; back = []; tell = ''; panel(); mark(); if (!viaBack && history.state && history.state.p) history.back();
  if (from) { var f = from; from = null; [].some.call(document.querySelectorAll('#main [data-a="' + f.a + '"]'), function (b) { if (b.dataset.v === f.v) { b.focus({ preventScroll: true }); return true; } }); } return true;
}
function go(v) { if (U.view === v && !P) { scrollTo(0, 0); return; } if (P) { if (!leave()) return; typed = false; P = null; back = []; from = null; panel(); } U.view = v; history.replaceState({ v: v }, '', '#' + v); nav(); main(); scrollTo(0, 0); if (v === 'epost') mail(); }
addEventListener('popstate', function () { if (P) shut(true); });
function blank(d, h) { return { name: '', phone: '', email: '', type: '', guests: '', note: '', day: d || '', hall: h || '' }; }

document.addEventListener('click', function (ev) {
  var b = ev.target.closest('[data-a]'); if (!b || b.disabled) return; var a = b.dataset.a, v = b.dataset.v, r = v && by(v), inP = !!b.closest('#panel');
  if (a === 'undo') { var u = $('#toast')._u; $('#toast').className = ''; if (u) u(); }
  else if (a === 'view') go(v);
  else if (a === 'open') { if (r) delete fresh[r.id]; show({ k: 'b', id: v }, inP); }
  else if (a === 'day') show({ k: 'day', d: v }, inP);
  else if (a === 'ny') show({ k: 'new', r: blank(v, b.dataset.h) }, inP) && fits();
  else if (a === 'close') shut();
  else if (a === 'pback') { if (!leave()) return; typed = false; P = back.pop(); panel(); mark(); $('#panel').scrollTop = 0; if ($('#ph')) $('#ph').focus({ preventScroll: true }); }
  else if (a === 'fix') { U.f = v; U.q = U.h = ''; go('bookinger'); }
  else if (a === 'f') { U.f = v; U.q = ''; main(); }
  else if (a === 'cal') { U.cal = v; main(); }
  else if (a === 'step') { var d = new Date(U.y, U.m + +v, 1); U.y = d.getFullYear(); U.m = d.getMonth(); main(); var s = $('[data-a=step][data-v="' + v + '"]'); if (s) s.focus({ preventScroll: true }); }
  else if (a === 'idag') { U.y = D(today).getFullYear(); U.m = D(today).getMonth(); main(); }
  else if (a === 'per') { U.per = v; main(); }
  else if (a === 'lang') { LANG = v; document.documentElement.lang = v; api('lang', { lang: v }); draw(); }
  else if (a === 'mail') { M.list = null; M.err = ''; main(); mail(); }
  else if (a === 'box') { M.box = v; M.list = null; M.err = ''; if (P) shut(); main(); mail(); }
  else if (a === 'read') { if (!show({ k: 'mail', uid: +v, box: M.box, one: null }, false)) return; var p = P; api('read', null, '&box=' + M.box + '&uid=' + v).then(function (j) { if (P !== p) return; if (!j.ok) { shut(); toast(j.say || T('Fant ikke e-posten.', 'The email was not found.'), null, true); return; } p.one = j.mail; (M.list || []).forEach(function (m) { if (m.uid === +v && !m.seen) { m.seen = true; if (M.box === 'INBOX') M.unread = Math.max(0, M.unread - 1); } }); nav(); main(); panel(); if ($('#ph')) $('#ph').focus({ preventScroll: true }); }); }
  else if (a === 'reply') { var o = P.one; show({ k: 'write', id: '', to: o.reply, subject: /^(re|sv):/i.test(o.subject) ? o.subject : T('SV: ', 'Re: ') + o.subject, mid: o.mid, text: '' }, true) && $('[name=text]').focus(); }
  else if (a === 'write') { var t = r && drafts(r); show({ k: 'write', id: r ? r.id : '', to: r ? r.email : '', subject: r ? t.subj : '', mid: '', text: r ? r.status === 'confirmed' ? t[0][2] : t.empty : '' }, inP); }
  else if (a === 'tpl') { $('[name=text]').value = drafts(by(P.id))[+v][2]; P.text = $('[name=text]').value; typed = true; $('[name=text]').focus(); }
  else if (a === 'pick') { P.hall = b.dataset.h; panel(); var z = $('#panel [data-a=pick][aria-pressed=true]'); if (z) z.focus({ preventScroll: true }); }
  else if (a === 'sethall') put(r, { hall: b.dataset.h }, name(r) + ': ' + b.dataset.h + '.', true);
  else if (a === 'guess') put(r, { phone: r.phone }, T('Nummeret er godkjent.', 'The number is approved.'), true);
  else if (a === 'checked') put(r, { note: String(r.note).replace(/\n?\(Sjekk: [\s\S]*?\)(?=\s*(\n|$))/, '').trim() }, T('Ferdig sjekket.', 'Checked.'));
  else if (a === 'status') {
    var s2 = b.dataset.s, c = { status: s2 }, hall = P && P.hall || r.hall; if (s2 === 'confirmed' || s2 === 'booked') c.hall = hall;
    put(r, c, { confirmed: T('Bekreftet. Datoen er stengt på nettsiden.', 'Confirmed. The date is closed on the website.'), booked: T('Reservert.', 'Reserved.'), answered: T('Merket som besvart.', 'Marked as answered.'), closed: r.status === 'confirmed' || r.status === 'booked' ? T('Avlyst. Datoen er ledig igjen.', 'Cancelled. The date is free again.') : T('Avslått. Husk å si fra til kunden.', 'Declined. Remember to tell the customer.'), 'new': T('Åpnet igjen.', 'Opened again.') }[s2]).then(function (j) { if (j && P && P.id === r.id) { P.hall = P.sure = ''; tell = s2 === 'confirmed' ? r.id : ''; panel(); $('#panel').scrollTop = 0; } });
  }
  else if (a === 'edit') { if (P.edit && !leave()) return; typed = false; P.edit = !P.edit; panel(); if (P.edit) { $('#endre').scrollIntoView({ block: 'start' }); $('#endre input').focus({ preventScroll: true }); } }
  else if (a === 'sure') { P.sure = v; panel(); var y = $('.fare'); if (y) y.scrollIntoView({ block: 'nearest' }); }
  else if (a === 'del') change('delete', { id: v }, T('Slettet.', 'Deleted.')).then(function (j) { if (j && P && P.id === v) shut(); });
});
function fits() {   // new booking: is the hall free on that date?
  var f = $('[data-f=add]'), o = $('#sjekk'); if (!f || !o) return; var d = f.day.value, h = f.hall.value, x = d && h && hold(d, h); o.className = 'svarlinje ' + (!d || !h ? '' : x ? x.status === 'confirmed' ? 'c' : 'b' : 'f'); o.textContent = !d || !h ? '' : x ? h + (x.status === 'confirmed' ? T(' er opptatt: ', ' is taken: ') : T(' er reservert: ', ' is reserved: ')) + name(x) : h + T(' er ledig.', ' is free.');
}
document.addEventListener('input', function (ev) {
  var t = ev.target; if (t.id === 'q') { U.q = t.value; $('#res').innerHTML = res(); document.querySelectorAll('.filter button').forEach(function (b) { b.setAttribute('aria-pressed', !U.q && b.dataset.v === U.f); }); return; }
  if (t.closest('#panel form')) { typed = true; if (P.k === 'write') P[t.name] = t.value; if (P.k === 'new') { P.r[t.name] = t.value; fits(); } }
});
document.addEventListener('change', function (ev) { var t = ev.target; if (t.id === 'cm') { U.m = +t.value; main(); } if (t.id === 'cy') { U.y = +t.value; main(); } if (t.name === 'status' && t.closest('[data-f=add]')) { var w = t.value === 'new'; $('#spurt').hidden = !w; t.form.hall.required = !w; } if (t.id === 'fh') { U.h = t.value; $('#res').innerHTML = res(); } });
document.addEventListener('keydown', function (ev) { if (ev.key === 'Escape' && P) shut(); });
document.addEventListener('submit', function (ev) {
  var f = ev.target, k = f.dataset.f; if (!k) return; ev.preventDefault(); if (busy) return; var o = {}, r = f.dataset.id && by(f.dataset.id); new FormData(f).forEach(function (v, n) { o[n] = v; });
  if (k === 'contact') { if (!o.phone.trim() && !o.email.trim()) { f.phone.focus(); return; } put(r, o, T('Lagret.', 'Saved.'), true); }
  if (k === 'note') { var c = check(r); put(r, { note: o.note.trim() + (c ? '\n(Sjekk: ' + c + ')' : '') }, T('Notatet er lagret.', 'The note is saved.'), true); }
  if (k === 'edit') { var ch = {}; Object.keys(o).forEach(function (n) { if (o[n] !== String(r[n] || '')) ch[n] = o[n]; }); if (!Object.keys(ch).length) { typed = false; P.edit = false; panel(); return; } put(r, ch, T('Endringene er lagret.', 'The changes are saved.')).then(function (j) { if (j && P) { P.edit = false; P.hall = ''; panel(); $('#panel').scrollTop = 0; } }); }
  if (k === 'add' && o.status !== 'new') delete o.asked; if (k === 'add') change('add', o, T('Bookingen er lagret.', 'The booking is saved.')).then(function (j) { if (!j) return; back = []; P = { k: 'b', id: j.id }; panel(); $('#panel').scrollTop = 0; mark(); });
  if (k === 'send') { busy = true; o.mid = P.mid; o.id = P.id; panel(); api('send', o).then(function (j) { busy = false; if (!j.ok) { panel(); toast(j.say, null, true); return; } typed = false; toast(T('E-posten er sendt.', 'The email is sent.')); P = back.pop() || null; if (!P) { P = { k: 'write' }; shut(); } else { panel(); mark(); } load(); if (M.box === 'Sent') mail(); }); }
  if (k === 'password') api('password', o).then(function (j) { if (j.ok) { csrf = j.csrf; f.reset(); f.closest('details').open = false; main(); } toast(j.ok ? T('Passordet er byttet.', 'The password is changed.') : j.say, null, !j.ok); });
});

app.innerHTML = '<header><img src="../assets/logo-champagne.png" width="132" height="43" alt="Get2Gether"><nav id="nav" aria-label="' + T('Meny', 'Menu') + '"></nav><button type="button" id="ny" data-a="ny" data-v="" class="gull"></button></header><p id="off" class="warn" role="status" hidden></p><main id="main"><p class="none">' + T('Henter …', 'Loading …') + '</p></main><div id="panel" role="dialog" aria-labelledby="ph" hidden></div><div id="toast" role="status"></div>';
history.replaceState({ v: U.view }, '');
load().then(function () { if (!sig) $('#main').innerHTML = '<p class="warn">' + T('Siden fikk ikke hentet bookingene. Den prøver igjen av seg selv.', 'The page could not load the bookings. It tries again by itself.') + '</p>'; unread(); if (U.view === 'epost') mail(); });
setInterval(function () { if (!document.hidden && !busy) load(); }, 30000); setInterval(function () { if (!document.hidden) unread(); }, 60000);
document.addEventListener('visibilitychange', function () { if (!document.hidden) { load(); unread(); } });
})();
