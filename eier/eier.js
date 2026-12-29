/* Get2Gether, owner page. Plain script. Data comes from api.php, which checks the login on every call.
   Asks for news every 15 seconds while the page is open. T(norwegian, english). Everything from customers goes through e(). */
(function () {
'use strict';
var app = document.getElementById('app'), csrf = app.dataset.csrf, LANG = app.dataset.lang;
var $ = function (s, r) { return (r || document).querySelector(s); };
function T(no, en) { return LANG === 'en' ? en : no; }
function e(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
var RB = 'Royal Banquet', CH = 'Celebration Hub', HALLS = [RB, CH];   // Lotus is added here when it opens
var L = [], hits = {}, today = '', now = 0, sig = '', known = null, fresh = {};
var U = { view: 'bookinger', hall: RB, y: 0, m: 0, day: '', open: {}, sure: '', add: null, edit: '', per: 'month', q: '', allUp: false, note: null, imp: null };
var M = { box: 'INBOX', list: null, one: null, uid: 0, unread: 0, err: '', busy: false, draft: null };

function ST(s) { return { 'new': T('Venter på svar', 'Waiting for answer'), answered: T('Besvart', 'Answered'), booked: T('Reservert', 'Reserved'), confirmed: T('Bekreftet', 'Confirmed'), closed: T('Avslått', 'Declined') }[s] || s; }
var TY = { 'Bryllup': 'Wedding', 'Mehndi / henna': 'Mehndi / henna', 'Konsert / kultur': 'Concert / culture', 'Firmafest': 'Company or club', 'Privat selskap': 'Family party' };
var GU = ['Opptil 100', '100–200', '200–400', '400–800', '800–1 100', 'Over 1 100'];
var MON = { nb: 'januar februar mars april mai juni juli august september oktober november desember'.split(' '), en: 'January February March April May June July August September October November December'.split(' ') };
var WD = { nb: 'søndag mandag tirsdag onsdag torsdag fredag lørdag'.split(' '), en: 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ') };
function D(k) { var p = k.split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }
function key(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function nice(k) { var d = D(k); return WD[LANG][d.getDay()].slice(0, 3) + ' ' + d.getDate() + T('. ', ' ') + MON[LANG][d.getMonth()] + ' ' + d.getFullYear(); }
function ago(ts) { var h = Math.floor((now - ts) / 3600); return h < 1 ? T('nettopp', 'just now') : h < 48 ? h + T(h === 1 ? ' time' : ' timer', h === 1 ? ' hour' : ' hours') : Math.floor(h / 24) + T(' dager', ' days'); }
function type(t) { return T(t, TY[t] || t); }
function name(r) { return r.name || (r.src === 'old' ? T('Booking fra den gamle nettsiden', 'Booking from the old website') : T('Uten navn', 'No name')); }
function by(id) { return L.filter(function (r) { return r.id === id; })[0]; }
function on(day, hall) { return L.filter(function (r) { return r.day === day && r.hall === hall && r.status !== 'closed'; }); }
function clash(r) { return r.day && L.filter(function (o) { return o.id !== r.id && o.status === 'confirmed' && o.day === r.day && o.hall === r.hall; })[0]; }

/* ---------- talking to the server ---------- */
function api(a, body, q) {
  return fetch('api.php?a=' + a + (q || ''), body ? { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Csrf': csrf }, body: JSON.stringify(body) } : { cache: 'no-store' })
    .then(function (r) { if (r.status === 401) { location.reload(); throw 0; } return r.json(); })
    .catch(function (x) { if (x === 0) throw 0; return { ok: false, say: T('Ingen kontakt med serveren. Prøv igjen.', 'No contact with the server. Try again.') }; });
}
function load() {
  return api('data').then(function (j) {
    $('#live').className = j.ok ? 'live' : 'live off'; $('#live').textContent = j.ok ? T('Oppdateres av seg selv', 'Updates by itself') : T('Ingen kontakt akkurat nå', 'No contact right now');
    if (!j.ok) return;
    var s = JSON.stringify([j.list, j.hits, j.today, Math.floor(j.now / 3600)]); now = j.now; if (s === sig) return; sig = s; L = j.list; hits = j.hits; today = j.today;
    if (!U.y) { U.y = D(today).getFullYear(); U.m = D(today).getMonth(); }
    var ids = {}; L.forEach(function (r) { ids[r.id] = 1; });
    if (known) { var n = L.filter(function (r) { return !known[r.id] && (r.src || 'web') === 'web'; }); n.forEach(function (r) { fresh[r.id] = 1; }); if (n.length) toast(n.length === 1 ? T('Ny forespørsel fra ', 'New request from ') + n[0].name : n.length + T(' nye forespørsler', ' new requests')); }
    known = ids; draw(true);
  });
}
function unread() { api('unread').then(function (j) { if (j.ok && j.n !== M.unread) { M.unread = j.n; nav(); if (M.box === 'INBOX' && M.list && !M.uid) mail(); } }); }
function change(a, body, msg, undo) {
  return api(a, body).then(function (j) { toast(j.ok ? msg : j.say || T('Det gikk ikke. Prøv igjen.', 'That did not work. Try again.'), j.ok ? undo : null, !j.ok); return j.ok ? load().then(function () { return j; }) : null; });
}
var tt_;
function toast(t, undo, bad) {
  var b = $('#toast'); b.className = 'on' + (bad ? ' bad' : ''); b.innerHTML = '<span>' + e(t) + '</span>' + (undo ? '<button data-a="undo">' + T('Angre', 'Undo') + '</button>' : ''); b._u = undo;
  clearTimeout(tt_); tt_ = setTimeout(function () { b.className = ''; }, undo || bad ? 9000 : 5000);
}

/* ---------- pieces ---------- */
function opt(list, sel, lab, empty) { return (empty ? '<option value="">–</option>' : '') + list.map(function (v) { return '<option value="' + e(v) + '"' + (v === sel ? ' selected' : '') + '>' + e(lab ? lab(v) : v) + '</option>'; }).join(''); }
function btn(a, id, t, c) { return '<button data-a="' + a + '" data-id="' + e(id) + '"' + (c ? ' class="' + c + '"' : '') + '>' + t + '</button>'; }
function reach(r) {
  var tel = String(r.phone || '').replace(/[^\d+]/g, ''), wa = tel.replace(/^00/, '').replace(/^\+/, ''); if (wa.length === 8) wa = '47' + wa;
  return (r.email ? '<button class="line" data-a="write" data-id="' + e(r.id) + '">' + T('Skriv e-post', 'Write email') + '</button>' : '') + (tel ? '<a class="btn line" href="tel:' + e(tel) + '">' + T('Ring', 'Call') + '</a><a class="btn line" target="_blank" rel="noopener" href="https://wa.me/' + e(wa) + '">WhatsApp</a>' : '');
}
function card(r) {
  var op = !!U.open[r.id], s = r.status, view = r.mode === 'visit' && s !== 'confirmed' && s !== 'booked', c = !view && s !== 'confirmed' && s !== 'closed' && clash(r), late = s === 'new' && now - r.ts > 72000;
  var h = '<article class="kort s-' + e(s) + (fresh[r.id] ? ' ny' : '') + '" id="k-' + e(r.id) + '"><button class="top" data-a="open" data-id="' + e(r.id) + '" aria-expanded="' + op + '"><span class="who"><b>' + e(name(r)) + '</b><span>' +
    [view ? T('Ønsker visning', 'Wants a viewing') : r.day ? nice(r.day) : T('Ingen dato', 'No date'), !view && (r.hall || T('Sal ikke valgt', 'No hall chosen')), r.type && type(r.type), r.guests && r.guests + T(' gjester', ' guests')].filter(Boolean).map(e).join(' · ') + '</span></span>' +
    '<span class="tag' + (late ? ' late' : '') + '">' + (fresh[r.id] ? T('Ny', 'New') : s === 'new' ? T('Ventet ', 'Waited ') + ago(r.ts) : ST(s)) + '</span></button>';
  if (c) h += '<p class="warn">' + e(r.hall) + T(' er allerede bekreftet denne dagen', ' is already confirmed on this date') + (c.name ? ': ' + e(c.name) : '') + '.</p>';
  else if (!view && r.guests === 'Over 1 100' && s !== 'closed') h += '<p class="warn">' + T('Så mange gjester trenger begge salene. Legg også inn en booking i den andre salen.', 'This many guests need both halls. Add a booking in the other hall too.') + '</p>';
  if (r.two && s !== 'closed') h += '<p class="warn">' + T('To bookinger på samme dato i den gamle kalenderen. Se notatet.', 'Two bookings on the same date in the old calendar. See the note.') + '</p>';
  if (op && r.nohall) h += '<p class="tips">' + T('Den gamle nettsiden sa ikke hvilken sal. Velg riktig sal og lagre.', 'The old website did not say which hall. Choose the right one and save.') + '</p>';
  if (op && r.guess) h += '<p class="tips">' + T('Kontaktinfoen er funnet et annet sted i den gamle listen. Sjekk at den stemmer.', 'The contact details were found elsewhere in the old list. Check that they are right.') + '</p>';
  if (U.sure === r.id) h += '<div class="sure"><p>' + T('Avlyse denne bookingen? Datoen blir ledig på nettsiden med en gang.', 'Cancel this booking? The date opens on the website at once.') + '</p>' + btn('cancel2', r.id, T('Ja, avlys', 'Yes, cancel it'), 'red') + btn('no', r.id, T('Nei', 'No'), 'line') + '</div>';
  else if (s === 'new' || s === 'answered' || s === 'booked') h += '<div class="acts">' + (view ? (s === 'new' ? btn('answered', r.id, T('Merk som besvart', 'Mark as answered'), 'go') : '') : c ? '' : btn('confirm', r.id, T('Bekreft', 'Confirm'), 'go')) + btn('decline', r.id, T('Avslå', 'Decline'), 'line') + (view || s === 'booked' || c ? '' : btn('reserve', r.id, T('Reserver', 'Reserve'), 'line')) + '</div>';
  if (op) {
    h += '<div class="in"><div class="acts">' + reach(r) + '</div><dl>' + [[T('Telefon', 'Phone'), r.phone], [T('E-post', 'Email'), r.email], [T('Melding', 'Message'), r.msg], [T('Pakke', 'Package'), r.pkg], [T('Scene', 'Stage'), { elfenben: 'Elfenben og gull', krystall: 'Krystallhagen', roser: 'Røde roser', mehndi: 'Mehndi-huske', mesob: 'Mesob' }[r.scene]], [T('Passer best', 'Suits best'), (r.visit || []).join(', ')], [T('Venteliste', 'Waiting list'), r.wait && T('ja', 'yes')], [T('Språk', 'Language'), r.src === 'old' ? '' : r.lang === 'en' ? T('engelsk', 'English') : T('norsk', 'Norwegian')], [T('Mottatt', 'Received'), r.src === 'old' ? T('fra den gamle nettsiden', 'from the old website') : r.at]].filter(function (x) { return x[1]; }).map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + e(x[1]).replace(/\n/g, '<br>') + '</dd></div>'; }).join('') + '</dl>' +
      '<form data-f="edit" data-id="' + e(r.id) + '" class="grid">' + fields(r) + '<button>' + T('Lagre endringer', 'Save changes') + '</button></form><div class="acts end">' +
      (s === 'confirmed' ? btn('cancel', r.id, T('Avlys bookingen', 'Cancel the booking'), 'txt') : '') + (s === 'answered' || s === 'closed' ? btn('reopen', r.id, T('Sett tilbake til venter', 'Move back to waiting'), 'txt') : '') + (U.edit === r.id ? btn('del2', r.id, T('Ja, slett for godt', 'Yes, delete for good'), 'red') : btn('del', r.id, T('Slett', 'Delete'), 'txt')) + '</div></div>';
  }
  return h + '</article>';
}
function fields(r) {
  var id = r.id || 'x';
  return '<label class="w2">' + T('Navn', 'Name') + '<input name="name" id="n-' + e(id) + '" maxlength="100" value="' + e(r.name) + '"' + (r.id ? '' : ' required') + '></label><label>' + T('Sal', 'Hall') + '<select name="hall">' + opt(HALLS, r.hall, null, true) + '</select></label><label>' + T('Dato', 'Date') + '<input type="date" name="day" value="' + e(r.day) + '"></label>' +
    '<label>' + T('Telefon', 'Phone') + '<input name="phone" type="tel" maxlength="30" value="' + e(r.phone) + '"></label><label>' + T('E-post', 'Email') + '<input name="email" type="email" maxlength="150" value="' + e(r.email) + '"></label><label>' + T('Feiring', 'Celebration') + '<select name="type">' + opt(Object.keys(TY), r.type, type, true) + '</select></label><label>' + T('Gjester', 'Guests') + '<select name="guests">' + opt(GU, r.guests, null, true) + '</select></label>' +
    '<label class="w4">' + T('Notat (bare for dere)', 'Note (only for you)') + '<textarea name="note" rows="' + (String(r.note || '').length > 90 ? 6 : 2) + '" maxlength="6000">' + e(r.note) + '</textarea></label>';
}

/* ---------- the three views ---------- */
function calendar() {
  var h = '<div class="haller" role="group" aria-label="' + T('Velg sal', 'Choose a hall') + '">' + HALLS.concat('Lotus').map(function (x) { return '<button data-a="hall" data-v="' + x + '" aria-pressed="' + (U.hall === x) + '"><b>' + x + '</b><span>' + (x === 'Lotus' ? T('Kommer snart', 'Coming soon') : L.filter(function (r) { return r.hall === x && r.status === 'confirmed' && r.day >= today; }).length + T(' bekreftet', ' confirmed')) + '</span></button>'; }).join('') + '</div>';
  if (U.hall === 'Lotus') return h + '<div class="snart"><h3>' + T('Lotus kommer snart.', 'Lotus is coming soon.') + '</h3><p>' + T('Besøkende ser det samme, og kan ikke sende forespørsel for Lotus ennå. Si fra når salen er klar, så åpnes kalenderen.', 'Visitors see the same, and cannot send a request for Lotus yet. Say when the hall is ready, and its calendar opens.') + '</p></div>';
  var f = new Date(U.y, U.m, 1), lead = (f.getDay() + 6) % 7, len = new Date(U.y, U.m + 1, 0).getDate(), t = D(today);
  h += '<div class="cal-h"><button data-a="prev" aria-label="' + T('Forrige måned', 'Previous month') + '"' + (U.y === t.getFullYear() && U.m === t.getMonth() ? ' disabled' : '') + '>‹</button><b aria-live="polite">' + MON[LANG][U.m] + ' ' + U.y + '</b><button data-a="next" aria-label="' + T('Neste måned', 'Next month') + '">›</button></div><div class="dow" aria-hidden="true">' + T('ma ti on to fr lø sø', 'Mo Tu We Th Fr Sa Su').split(' ').map(function (x) { return '<span>' + x + '</span>'; }).join('') + '</div><div class="days">' + '<i></i>'.repeat(lead);
  for (var n = 1; n <= len; n++) {
    var k = key(new Date(U.y, U.m, n)), rs = on(k, U.hall), c = rs.some(function (r) { return r.status === 'confirmed'; }), b = !c && rs.some(function (r) { return r.status === 'booked'; }), q = rs.filter(function (r) { return r.status === 'new' || r.status === 'answered'; }).length;
    h += '<button data-a="day" data-v="' + k + '" class="' + (c ? 'c ' : b ? 'b ' : '') + (k < today ? 'past ' : '') + (k === today ? 'now' : '') + '" aria-pressed="' + (U.day === k) + '" aria-label="' + nice(k) + (c ? ', ' + ST('confirmed') : b ? ', ' + ST('booked') : k < today ? '' : T(', ledig', ', available')) + (q ? ', ' + q + T(' forespørsel', ' request') : '') + '">' + n + (q ? '<u>' + q + '</u>' : '') + '</button>';
  }
  h += '</div><p class="key"><span><i class="f"></i>' + T('Ledig', 'Available') + '</span><span><i class="c"></i>' + T('Bekreftet: stengt på nettsiden', 'Confirmed: closed on the website') + '</span><span><i class="b"></i>' + T('Reservert: fortsatt åpen', 'Reserved: still open') + '</span><span><i class="q"></i>' + T('Forespørsler', 'Requests') + '</span></p>';
  if (U.day) {
    var d = on(U.day, U.hall);
    h += '<div class="dag" id="dag"><h3>' + nice(U.day) + '</h3>' + (d.length ? d.map(card).join('') : '<p class="none">' + e(U.hall) + T(' er ledig denne dagen.', ' is free on this date.') + '</p>') + (U.add ? '' : '<button class="line" data-a="add">' + T('Legg inn en booking her', 'Add a booking here') + '</button>') + '</div>';
  }
  if (U.add) h += addForm();
  var up = L.filter(function (r) { return r.hall === U.hall && r.status === 'confirmed' && r.day >= today; }).sort(function (a, b) { return a.day < b.day ? -1 : 1; });
  if (!U.day && !U.add) h += '<button class="line" data-a="add">' + T('Legg inn en booking', 'Add a booking') + '</button>';
  h += '<div class="next"><h3>' + T('Neste i ', 'Next in ') + U.hall + '</h3>' + (up.length ? '<ul>' + (U.allUp ? up : up.slice(0, 6)).map(function (r) { return '<li><button data-a="goto" data-v="' + r.day + '" data-id="' + e(r.id) + '"><b>' + nice(r.day) + '</b><span>' + e(name(r)) + '</span></button></li>'; }).join('') + '</ul>' + (up.length > 6 ? '<button class="txt" data-a="allUp">' + (U.allUp ? T('Vis færre', 'Show fewer') : T('Vis alle ', 'Show all ') + up.length) + '</button>' : '') : '<p class="none">' + T('Ingen bekreftede bookinger.', 'No confirmed bookings.') + '</p>') + '</div>';
  return h;
}
function addForm() { return '<form data-f="add" class="grid box" id="add"><h3 class="w4">' + T('Ny booking', 'New booking') + '</h3>' + fields(U.add) + '<label class="w2">' + T('Status', 'Status') + '<select name="status">' + opt(['confirmed', 'booked', 'new'], 'confirmed', ST) + '</select></label><div class="acts w4"><button class="go">' + T('Lagre', 'Save') + '</button><button type="button" class="line" data-a="addX">' + T('Avbryt', 'Cancel') + '</button></div></form>'; }
/* the old bookings: fill in names and contact details from the Excel file */
function old() {
  var no = L.filter(function (r) { return r.src === 'old' && !r.name && r.day >= today && r.status !== 'closed'; }), mc = L.filter(function (r) { return r.name && r.status === 'confirmed' && r.day >= today && !r.phone && !r.email; }).sort(function (a, b) { return a.day < b.day ? -1 : 1; }), I = U.imp, h = '';
  var ds = function (a) { return a.slice(0, 8).map(nice).map(e).join(', ') + (a.length > 8 ? T(' og ', ' and ') + (a.length - 8) + T(' til', ' more') : ''); };
  if (I && I.r) {
    var r = I.r, p = [[r.filled, T(' booking(er) får navn og kontaktinfo.', ' booking(s) get a name and contact details.')], [r.already, T(' er fylt inn fra før.', ' filled in already.')], [r.nocontact, T(' mangler fortsatt telefon og e-post.', ' still without phone or email.')]].filter(function (x) { return x[0]; }).map(function (x) { return '<li>' + x[0] + x[1] + '</li>'; }).join('');
    if (r.made.length) p += '<li>' + T('Nye i Celebration Hub, som stenges på nettsiden: ', 'New in Celebration Hub, closed on the website: ') + ds(r.made) + '</li>';
    if (r.double.length) p += '<li>' + T('To bookinger på samme dato, begge vises: ', 'Two bookings on the same date, both shown: ') + ds(r.double) + '</li>';
    if (r.gone.length) p += '<li>' + T('Finnes ikke i kalenderen og legges ikke inn: ', 'Not in the calendar and not added: ') + ds(r.gone) + '</li>';
    if (r.empty.length) p += '<li>' + T('Ikke funnet i filen: ', 'Not found in the file: ') + ds(r.empty) + '</li>';
    return '<div class="box hent"><h3>' + T('Dette skjer', 'This will happen') + '</h3><ul>' + p + '</ul><div class="acts">' + (r.filled || r.made.length || r.double.length ? btn('impGo', '', T('Fyll inn', 'Fill in'), 'go') : '') + btn('impX', '', T('Avbryt', 'Cancel'), 'line') + '</div></div>';
  }
  if (no.length) h += '<div class="box hent"><h3>' + no.length + T(' gamle bookinger mangler detaljer', ' old bookings have no details') + '</h3><p>' + T('Velg Excel-filen «Get2Gether customers.xlsx», så fylles navn, telefon, e-post og notater inn. Dere ser resultatet før noe lagres.', 'Choose the Excel file “Get2Gether customers.xlsx” to fill in names, phone numbers, emails and notes. You see the result before anything is saved.') + '</p><label class="btn">' + (I && I.busy ? T('Leser …', 'Reading …') : T('Velg fil', 'Choose file')) + '<input type="file" class="vh" id="xl" accept=".xlsx"' + (I && I.busy ? ' disabled' : '') + '></label>' + (I && I.err ? '<p class="warn" role="alert">' + e(I.err) + '</p>' : '') + (location.hash === '#lim' ? '<form data-f="lim"><label>Lim inn linjer<textarea name="t" rows="8"></textarea></label><button>Les linjene</button></form>' : '') + '</div>';
  if (mc.length) h += '<details class="box hent"' + (U.mc ? ' open' : '') + '><summary data-a="mc">' + mc.length + T(mc.length === 1 ? ' booking mangler telefon og e-post' : ' bookinger mangler telefon og e-post', mc.length === 1 ? ' booking has no phone or email' : ' bookings have no phone or email') + '</summary><ul>' + mc.map(function (r) { return '<li><button class="txt" data-a="goto" data-v="' + r.day + '" data-id="' + e(r.id) + '" data-h="' + e(r.hall) + '">' + e(name(r)) + ', ' + nice(r.day) + '</button></li>'; }).join('') + '</ul></details>';
  return h;
}
function imp(dry) { return api('import', { rows: U.imp.rows, dry: dry }); }
document.addEventListener('change', function (ev) {
  if (ev.target.id !== 'xl' || !ev.target.files[0]) return; var f = ev.target.files[0], first = L.filter(function (r) { return r.src === 'old'; }).map(function (r) { return r.day; }).sort()[0] || today; U.imp = { busy: true };
  window.readOldBookings(f, first).then(function (rows) { if (!rows.length) throw new Error('sheet'); U.imp.rows = rows; return imp(true); }).then(function (j) { U.imp = j.ok ? { rows: U.imp.rows, r: j.r } : { err: j.say || T('Det gikk ikke. Prøv igjen.', 'That did not work. Try again.') }; }).catch(function (x) {
    U.imp = { err: x.message === 'password' ? T('Filen har passord. Åpne den i Excel, lagre en kopi uten passord, og velg kopien.', 'The file has a password. Open it in Excel, save a copy without one, and choose the copy.') : T('Dette ser ikke ut som riktig fil. Velg «Get2Gether customers.xlsx».', 'This does not look like the right file. Choose “Get2Gether customers.xlsx”.') }; }).then(function () { draw(); });
  draw();
});
function bookinger() {
  var w = L.filter(function (r) { return r.status === 'new'; }).sort(function (a, b) { return (fresh[b.id] || 0) - (fresh[a.id] || 0) || a.ts - b.ts; }), f = L.filter(function (r) { return r.status === 'answered' && (r.mode === 'visit' || !r.day || r.day >= today) || r.status === 'booked' && r.day >= today; });
  return old() + '<div class="to"><section><h2>' + T('Venter på svar', 'Waiting for an answer') + (w.length ? ' <span class="n">' + w.length + '</span>' : '') + '</h2>' + (w.length ? w.map(card).join('') : '<p class="none">' + T('Ingen venter. Nye forespørsler dukker opp her av seg selv.', 'Nobody is waiting. New requests appear here by themselves.') + '</p>') +
    (f.length ? '<h2 class="sub">' + T('Under arbeid', 'In progress') + '</h2>' + f.map(card).join('') : '') + '</section><section id="kal"><h2>' + T('Kalender', 'Calendar') + '</h2>' + calendar() + '</section></div>';
}
function epost() {
  var h = '<section class="mail' + (M.uid || M.draft ? ' lest' : '') + '"><div class="ml"><h2>' + T('E-post', 'Email') + '</h2><p class="small">booking@get2gether.no</p><div class="seg">' + [['INBOX', T('Innboks', 'Inbox') + (M.unread ? ' (' + M.unread + ')' : '')], ['Sent', T('Sendt', 'Sent')]].map(function (x) { return '<button data-a="box" data-v="' + x[0] + '" aria-pressed="' + (M.box === x[0]) + '">' + x[1] + '</button>'; }).join('') + '<button data-a="write">' + T('Skriv ny', 'Write new') + '</button></div>';
  h += M.err ? '<p class="warn">' + e(M.err) + '</p><button class="line" data-a="mail">' + T('Prøv igjen', 'Try again') + '</button>' : !M.list ? '<p class="load">' + T('Henter e-post …', 'Loading email …') + '</p>' : !M.list.length ? '<p class="none">' + T('Ingen e-post her.', 'No email here.') + '</p>' :
    '<ul>' + M.list.map(function (m) { var d = new Date(m.ts * 1000), k = key(d); return '<li><button data-a="read" data-v="' + m.uid + '" class="' + (m.seen || M.box === 'Sent' ? '' : 'un') + '" aria-current="' + (M.uid === m.uid) + '"><b>' + e(m.who) + '</b><time>' + (k === today ? String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') : d.getDate() + T('. ', ' ') + MON[LANG][d.getMonth()].slice(0, 3)) + '</time><span>' + e(m.subject || T('(uten emne)', '(no subject)')) + '</span></button></li>'; }).join('') + '</ul>';
  h += '</div><div class="mr">';
  if (M.draft) h += '<button class="txt back" data-a="mailX">‹ ' + T('Tilbake', 'Back') + '</button><form data-f="send" class="box"><h3>' + (M.draft.mid ? T('Svar', 'Reply') : T('Ny e-post', 'New email')) + '</h3><label>' + T('Til', 'To') + '<input name="to" type="email" required value="' + e(M.draft.to) + '"></label><label>' + T('Emne', 'Subject') + '<input name="subject" maxlength="150" value="' + e(M.draft.subject) + '"></label><label>' + T('Melding', 'Message') + '<textarea name="text" rows="10" required>' + e(M.draft.text) + '</textarea></label><button class="go"' + (M.busy ? ' disabled' : '') + '>' + (M.busy ? T('Sender …', 'Sending …') : 'Send') + '</button></form>';
  else if (M.uid) { var o = M.one; h += '<button class="txt back" data-a="mailX">‹ ' + T('Tilbake', 'Back') + '</button>' + (!o ? '<p class="load">' + T('Åpner …', 'Opening …') + '</p>' : '<h3>' + e(o.subject || T('(uten emne)', '(no subject)')) + '</h3><p class="small">' + e(o.who) + (o.reply ? ' · ' + e(o.reply) : '') + '</p><div class="txt-b">' + e(o.text || T('(ingen tekst)', '(no text)')) + '</div>' + (o.files.length ? '<p class="files">' + o.files.map(function (f, i) { return '<a class="btn line" href="api.php?a=file&amp;box=' + M.box + '&amp;uid=' + o.uid + '&amp;i=' + i + '">' + e(f.name) + ' (' + Math.max(1, Math.round(f.size / 1024)) + ' kB)</a>'; }).join('') + '</p>' : '') + (o.reply ? '<button class="go" data-a="reply">' + T('Svar', 'Reply') + '</button>' : '')); }
  else h += '<p class="none mid">' + T('Velg en e-post for å lese den.', 'Choose an email to read it.') + '</p>';
  return h + '</div></section>';
}
function oversikt() {
  var t = D(today), from = { month: new Date(t.getFullYear(), t.getMonth(), 1), year: new Date(t.getFullYear(), 0, 1), all: new Date(0) }[U.per], P = [['month', T('Denne måneden', 'This month')], ['year', T('I år', 'This year')], ['all', T('Alt', 'All')]];
  var per = L.filter(function (r) { return r.src !== 'old' && r.ts * 1000 >= from; }), cnt = function (s) { return per.filter(function (r) { return r.status === s; }).length; }, w = { view: 0, wa: 0, call: 0 };
  Object.keys(hits).forEach(function (d) { if (D(d) >= from) Object.keys(w).forEach(function (k) { w[k] += +hits[d][k] || 0; }); });
  var q = U.q.trim().toLowerCase(), res = q ? L.filter(function (r) { return [name(r), r.phone, r.email, r.day, r.hall, r.type, r.note, r.day && nice(r.day)].join(' ').toLowerCase().indexOf(q) > -1; }) : per;
  return '<section><h2>' + T('Oversikt', 'Overview') + '</h2><div class="seg">' + P.map(function (x) { return '<button data-a="per" data-v="' + x[0] + '" aria-pressed="' + (U.per === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div><ul class="tall">' +
    [[per.length, T('forespørsler', 'requests')], [cnt('confirmed'), T('bekreftet', 'confirmed')], [cnt('closed'), T('avslått', 'declined')], [w.view, T('besøk på nettsiden', 'website visits')], [w.wa, T('trykket WhatsApp', 'pressed WhatsApp')], [w.call, T('trykket ring', 'pressed call')]].map(function (x) { return '<li><b>' + x[0] + '</b>' + x[1] + '</li>'; }).join('') + '</ul>' +
    '<label class="sok">' + T('Søk i alle bookinger', 'Search all bookings') + '<input type="search" id="q" value="' + e(U.q) + '" placeholder="' + T('Navn, telefon eller dato', 'Name, phone or date') + '"></label><div id="res">' + results(res) + '</div></section>' +
    '<section class="smal"><details><summary>' + T('Bytt passord', 'Change password') + '</summary><form data-f="password"><label>' + T('Gammelt passord', 'Old password') + '<input type="password" name="old" required autocomplete="current-password"></label><label>' + T('Nytt passord (minst 12 tegn)', 'New password (at least 12 characters)') + '<input type="password" name="p" required minlength="12" autocomplete="new-password"></label><button>' + T('Bytt', 'Change') + '</button></form></details><form method="post" action="./"><input type="hidden" name="csrf" value="' + e(csrf) + '"><input type="hidden" name="a" value="logout"><button class="txt">' + T('Logg ut', 'Log out') + '</button></form></section>';
}
function results(r) { return r.length ? r.slice(0, 60).map(card).join('') + (r.length > 60 ? '<p class="none">' + T('Viser de 60 første. Søk for å finne flere.', 'Showing the first 60. Search to find more.') + '</p>' : '') : '<p class="none">' + T('Ingen treff.', 'Nothing found.') + '</p>'; }

/* ---------- drawing ---------- */
function nav() {
  var w = L.filter(function (r) { return r.status === 'new'; }).length; document.title = (w ? '(' + w + ') ' : '') + 'Get2Gether';
  $('#nav').innerHTML = [['bookinger', T('Bookinger', 'Bookings'), w], ['epost', T('E-post', 'Email'), M.unread], ['oversikt', T('Oversikt', 'Overview'), 0]].map(function (x) { return '<button data-a="view" data-v="' + x[0] + '"' + (U.view === x[0] ? ' aria-current="page"' : '') + '>' + x[1] + (x[2] ? '<span class="n">' + x[2] + '</span>' : '') + '</button>'; }).join('');
  ['nb', 'en'].forEach(function (l) { $('[data-l=' + l + ']').setAttribute('aria-pressed', LANG === l); });
}
var typed = false;   // someone is filling in a form: news waits, so nothing they typed is lost
function draw(quiet) { nav(); if (quiet && typed) return; typed = false; var y = scrollY; $('#main').innerHTML = U.view === 'epost' ? epost() : U.view === 'oversikt' ? oversikt() : bookinger(); if (quiet) scrollTo(0, y); }
function mail() { M.err = ''; var bx = M.box; return api('mail', null, '&box=' + bx).then(function (j) { if (bx !== M.box) return; if (j.ok) { M.list = j.list; if (bx === 'INBOX') M.unread = j.list.filter(function (m) { return !m.seen; }).length; } else M.err = j.say; if (U.view === 'epost') draw(true); else nav(); }); }
function show(id) { var x = document.getElementById(id); if (x) x.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth' }); }
function pick(s, r, msg) { var old = r.status, d = r.day, h = r.hall; return change('save', { id: r.id, status: s }, msg, function () { change('save', { id: r.id, status: old, day: d, hall: h }, T('Angret.', 'Undone.')); }); }

document.addEventListener('click', function (ev) {
  var b = ev.target.closest('[data-a],[data-l]'); if (!b) return;
  if (b.dataset.l) { LANG = b.dataset.l; document.documentElement.lang = LANG; api('lang', { lang: LANG }); draw(); return; }
  var a = b.dataset.a, v = b.dataset.v, r = b.dataset.id && by(b.dataset.id);
  if (a === 'undo') { var u = $('#toast')._u; $('#toast').className = ''; if (u) u(); return; }
  if (r) delete fresh[r.id];
  if (a === 'view') { $('#toast').className = ''; U.view = v; U.sure = U.edit = ''; draw(); scrollTo(0, 0); if (v === 'epost') mail(); return; }
  if (a === 'open') { U.open[r.id] = !U.open[r.id]; U.sure = U.edit = ''; }
  else if (a === 'confirm') { if (!r.day || HALLS.indexOf(r.hall) < 0) { U.open[r.id] = true; draw(); toast(T('Velg dato og sal, og trykk Lagre endringer. Så kan dere bekrefte.', 'Choose a date and a hall, and press Save changes. Then you can confirm.'), null, true); return; }
    pick('confirmed', r, r.hall + ', ' + nice(r.day) + T(' er bekreftet og stengt på nettsiden. Husk å gi kunden beskjed.', ' is confirmed and closed on the website. Remember to tell the customer.')); return; }
  else if (a === 'reserve') { if (!r.day || HALLS.indexOf(r.hall) < 0) { U.open[r.id] = true; draw(); toast(T('Velg dato og sal først.', 'Choose a date and a hall first.'), null, true); return; } pick('booked', r, T('Reservert. Datoen er blå på nettsiden, og besøkende kan fortsatt spørre.', 'Reserved. The date is blue on the website, and visitors can still ask.')); return; }
  else if (a === 'decline') { pick('closed', r, T('Avslått. Husk å gi kunden beskjed.', 'Declined. Remember to tell the customer.')); return; }
  else if (a === 'answered') { pick('answered', r, T('Merket som besvart.', 'Marked as answered.')); return; }
  else if (a === 'reopen') { pick('new', r, T('Satt tilbake til venter.', 'Moved back to waiting.')); return; }
  else if (a === 'cancel') U.sure = r.id; else if (a === 'no') U.sure = '';
  else if (a === 'cancel2') { U.sure = ''; pick('closed', r, T('Avlyst. Datoen er ledig på nettsiden igjen.', 'Cancelled. The date is free on the website again.')); return; }
  else if (a === 'del') U.edit = r.id; else if (a === 'del2') { U.edit = ''; change('delete', { id: r.id }, T('Slettet.', 'Deleted.')); return; }
  else if (a === 'hall') { U.hall = v; U.day = ''; U.add = null; U.allUp = false; }
  else if (a === 'prev' || a === 'next') { var d = new Date(U.y, U.m + (a === 'next' ? 1 : -1), 1); U.y = d.getFullYear(); U.m = d.getMonth(); U.day = ''; U.add = null; }
  else if (a === 'day') { U.day = U.day === v ? '' : v; U.add = null; draw(); if (U.day) show('dag'); return; }
  else if (a === 'impX') U.imp = null; else if (a === 'mc') { U.mc = !b.parentNode.open; return; }
  else if (a === 'impGo') { b.disabled = true; imp(false).then(function (j) { U.imp = null; toast(j.ok ? T('Ferdig. Detaljene er fylt inn.', 'Done. The details are filled in.') : j.say, null, !j.ok); sig = ''; load().then(function () { draw(); }); }); return; }
  else if (a === 'goto') { if (b.dataset.h) U.hall = b.dataset.h; U.y = D(v).getFullYear(); U.m = D(v).getMonth(); U.day = v; U.open[r.id] = true; draw(); show('kal'); return; }
  else if (a === 'allUp') U.allUp = !U.allUp;
  else if (a === 'add') { U.add = { hall: U.hall, day: U.day, name: '', phone: '', email: '', type: '', guests: '', note: '' }; draw(); show('add'); $('#n-x').focus({ preventScroll: true }); return; }
  else if (a === 'addX') U.add = null;
  else if (a === 'per') { U.per = v; U.q = ''; }
  else if (a === 'mail') { M.list = null; M.err = ''; draw(); mail(); return; }
  else if (a === 'box') { M.box = v; M.list = null; M.uid = 0; M.draft = null; draw(); mail(); return; }
  else if (a === 'read') { M.uid = +v; M.one = M.draft = null; draw(); api('read', null, '&box=' + M.box + '&uid=' + v).then(function (j) { if (M.uid !== +v) return; if (!j.ok) { M.uid = 0; toast(j.say || T('Fant ikke e-posten.', 'The email was not found.'), null, true); } else { M.one = j.mail; (M.list || []).forEach(function (m) { if (m.uid === +v && !m.seen) { m.seen = true; if (M.box === 'INBOX') M.unread = Math.max(0, M.unread - 1); } }); } draw(); }); return; }
  else if (a === 'mailX') { if (M.draft && M.draft.mid) M.draft = null; else { M.draft = null; M.uid = 0; } }
  else if (a === 'reply') M.draft = { to: M.one.reply, subject: /^(re|sv):/i.test(M.one.subject) ? M.one.subject : (T('SV: ', 'Re: ') + M.one.subject), mid: M.one.mid, text: '' };
  else if (a === 'write') {
    M.draft = { to: '', subject: '', mid: '', id: '', text: '' }; M.uid = 0;
    if (r) { var en = r.lang === 'en', n = r.name.split(' ')[0]; M.draft = { to: r.email, mid: '', id: r.id, subject: (en ? 'Your request to Get2Gether' : 'Forespørselen deres til Get2Gether') + (r.day ? ' – ' + r.day.split('-').reverse().join('.') : ''), text: (en ? 'Hi ' + n + ',\n\n\n\nKind regards\nGet2Gether' : 'Hei ' + n + ',\n\n\n\nVennlig hilsen\nGet2Gether') }; }
    var was = U.view; U.view = 'epost'; draw(); if (was !== 'epost') { scrollTo(0, 0); if (!M.list) mail(); } var ta = $('[name=' + (r ? 'text' : 'to') + ']'); ta.focus({ preventScroll: true }); if (r) { var at = ta.value.indexOf('\n\n') + 2; ta.setSelectionRange(at, at); } return;
  } else return;
  draw(true); if (typed) draw();
});
document.addEventListener('input', function (ev) {
  if (ev.target.id === 'q') { U.q = ev.target.value; var q = U.q; var pos = ev.target.selectionStart; draw(); var i = $('#q'); i.focus({ preventScroll: true }); try { i.setSelectionRange(pos, pos); } catch (x) {} return; }
  if (ev.target.closest('#main form')) typed = true;
  if (M.draft && ev.target.closest('[data-f=send]')) M.draft[ev.target.name] = ev.target.value;
  if (U.add && ev.target.closest('[data-f=add]') && ev.target.name in U.add) U.add[ev.target.name] = ev.target.value;
});
document.addEventListener('submit', function (ev) {
  var f = ev.target, k = f.dataset.f; if (!k) return; ev.preventDefault(); var o = {}; new FormData(f).forEach(function (v, n) { o[n] = v; });
  if (k === 'lim') {   // temporary, 29 Dec: the same rows as text, one line each, with a check code at the end
    var bad = [], rows = o.t.split('\n').filter(function (x) { return x.trim(); }).map(function (x, i) { x = x.trim(); var c = x.lastIndexOf('|'), s = x.slice(0, c), h = 7, q = s.split('|'); for (var j = 0; j < s.length; j++) h = (h * 31 + s.charCodeAt(j)) % 65521; if (('000' + h.toString(16)).slice(-4) !== x.slice(c + 1) || q.length !== 9) bad.push(i + 1);
      return { day: q[0], no: q[1], halls: String(q[2] || '').split('').map(function (z) { return z === 'R' ? RB : CH; }), name: q[3], phone: q[4], email: q[5], guess: q[6] === '1', maybe: q[7], note: String(q[8] || '').replace(/~/g, '\n') }; });
    if (bad.length) { toast('Feil i linje ' + bad.join(', '), null, true); return; }
    typed = false; U.imp = { rows: rows }; imp(true).then(function (j) { U.imp = j.ok ? { rows: rows, r: j.r } : { err: j.say || 'Feil' }; draw(); }); return;
  }
  if (k === 'edit') { o.id = f.dataset.id; typed = false; change('save', o, T('Lagret.', 'Saved.')).then(function (j) { if (!j) typed = true; }); }
  if (k === 'add') { typed = false; change('add', o, T('Bookingen er lagt inn.', 'The booking is added.')).then(function (j) { if (!j) { typed = true; return; } U.add = null; if (o.day && o.hall) { U.hall = o.hall; U.day = o.day; U.y = D(o.day).getFullYear(); U.m = D(o.day).getMonth(); } draw(); }); }
  if (k === 'send') { if (M.busy) return; M.busy = true; o.mid = M.draft.mid; o.id = M.draft.id || ''; draw(); api('send', o).then(function (j) { M.busy = false; if (j.ok) { M.draft = null; M.uid = 0; toast(T('E-posten er sendt.', 'The email is sent.')); load(); if (M.box === 'Sent') mail(); } else toast(j.say, null, true); draw(); }); }
  if (k === 'password') api('password', o).then(function (j) { if (j.ok) { csrf = j.csrf; typed = false; draw(); } toast(j.ok ? T('Passordet er endret.', 'The password is changed.') : j.say, null, !j.ok); });
});

app.innerHTML = '<header><img src="../assets/logo-champagne.png" width="132" height="43" alt="Get2Gether"><nav id="nav"></nav><div class="lang"><button data-l="nb">NO</button><button data-l="en">EN</button></div></header><p id="live" class="live" role="status"></p><main id="main"><p class="load">' + T('Henter …', 'Loading …') + '</p></main><div id="toast" role="status"></div>';
load().then(function () { if (!sig) $('#main').innerHTML = '<p class="warn">' + T('Siden fikk ikke hentet bookingene. Den prøver igjen av seg selv.', 'The page could not load the bookings. It tries again by itself.') + '</p>'; unread(); });
setInterval(function () { if (!document.hidden) load(); }, 15000); setInterval(function () { if (!document.hidden) unread(); }, 60000);
document.addEventListener('visibilitychange', function () { if (!document.hidden) { load(); unread(); } });
})();
