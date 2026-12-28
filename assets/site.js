/* Get2Gether, version B. Plain script, no build step. Text in two languages: tt(norwegian, english).
   One object, S, holds every choice. Nothing runs while the page stands still. */
(function () {
'use strict';
var D = document, R = D.documentElement; R.classList.add('js');   // also here, in case a strict frame blocks the inline script
var $ = function (s, r) { return (r || D).querySelector(s); };
var $$ = function (s, r) { return Array.prototype.slice.call((r || D).querySelectorAll(s)); };
var still = matchMedia('(prefers-reduced-motion: reduce)').matches;
var WIDE = matchMedia('(min-width:900px) and (min-height:560px)');        // the computer layout; the same line stands in site.css
var GO = matchMedia('(prefers-reduced-motion:no-preference) and (min-height:560px),(prefers-reduced-motion:no-preference) and (min-height:480px) and (max-width:599px)');   // pinned scenes and moving pictures
var LIVE = /(^|\.)get2gether\.no$/.test(location.hostname);   // the form and the counter only call the server on the real site
var FORM_ON = true;   // on since 26 Dec 2026. false = the visitor sends the text by WhatsApp or e-mail instead
var FORM_URL = 'skjema/send.php', DATES_URL = 'skjema/datoer.php', COUNT_URL = 'skjema/teller.php';
var MAIL = 'booking@get2gether.no', WA = 'https://wa.me/4798888878';

/* ---------- language ---------- */
var LANG = 'nb', chosen = false;
(function () {
  var q = /[?&]lang=(en|nb|no)\b/.exec(location.search);
  if (q) { LANG = q[1] === 'en' ? 'en' : 'nb'; chosen = true; return; }
  try { var v = localStorage.getItem('g2g-lang'); if (v === 'en' || v === 'nb') { LANG = v; chosen = true; } } catch (e) {}
})();
function tt(no, en) { return LANG === 'en' ? en : no; }
function num(n) { return n.toLocaleString(tt('nb-NO', 'en-GB')); }
function applyLang(l, save) {
  LANG = l; R.lang = l;
  $$('[data-en]').forEach(function (el) {
    if (el._no === undefined) el._no = el.innerHTML;
    var v = tt(el._no, el.getAttribute('data-en')); if (el.innerHTML !== v) el.innerHTML = v;
  });
  ['alt', 'aria-label', 'content', 'href'].forEach(function (a) {
    $$('[data-en-' + a + ']').forEach(function (el) {
      var k = '_no_' + a; if (el[k] === undefined) el[k] = el.getAttribute(a);
      el.setAttribute(a, tt(el[k], el.getAttribute('data-en-' + a)));
    });
  });
  $$('.lang [data-lang]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.lang === l); });
  if (save) { try { localStorage.setItem('g2g-lang', l); } catch (e) {} }
}

/* ---------- what the visitor has chosen: nothing until they choose it ---------- */
var S = { mode: 'date', day: '', type: '', guests: '', hall: '', pkg: '', scene: '', det: [], visit: [], wait: false, find: 'sat', state: 'form', text: '' };
var OPT = {
  type: [['Bryllup', 'Wedding'], ['Mehndi / henna', 'Mehndi / henna'], ['Konsert / kultur', 'Concert / culture'], ['Firmafest', 'Company or club'], ['Privat selskap', 'Family party']],
  guests: [['Opptil 100', 'Up to 100', 100], ['100–200', '100–200', 200], ['200–400', '200–400', 400], ['400–800', '400–800', 800], ['800–1 100', '800–1,100', 1100], ['Over 1 100', 'Over 1,100', 1300]],
  pkg: [['Lokale', 'Venue'], ['Komplett', 'Complete'], ['Signatur', 'Signature'], ['Vet ikke ennå', 'Not sure yet']],
  visit: [['Hverdag på dagen', 'Weekday, daytime'], ['Hverdag på kvelden', 'Weekday evening'], ['Helg', 'Weekend']]
};
function lab(g, v) { var o = OPT[g].filter(function (x) { return x[0] === v; })[0]; return o ? tt(o[0], o[1]) : v; }
function need() { var o = OPT.guests.filter(function (x) { return x[0] === S.guests; })[0]; return o ? o[2] : 0; }
function bucket(n) { return (OPT.guests.filter(function (o) { return n <= o[2]; })[0] || OPT.guests[5])[0]; }
function sceneName(k) { var e = $('.verden[data-s="' + k + '"] h3'); return e ? e.textContent : k; }
var ROOM = { 'Celebration Hub': 400, 'Royal Banquet': 1100 };   // Lotus is not open yet
var soon = false;   // true while the visitor looks at the Lotus tab
function hall() { return S.hall || 'Royal Banquet'; }   // the calendar on screen

/* ---------- dates ----------
   Each hall has its own calendar. skjema/datoer.php gives the confirmed dates for each hall, and never names. */
var AVAIL = null, HELD = {};   // confirmed and reserved dates
var MONTHS = { nb: 'januar februar mars april mai juni juli august september oktober november desember'.split(' '), en: 'January February March April May June July August September October November December'.split(' ') };
var DAYS = { nb: 'søndag mandag tirsdag onsdag torsdag fredag lørdag'.split(' '), en: 'Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ') };
var NOW = new Date(); NOW.setHours(0, 0, 0, 0);
var CAL = { y: NOW.getFullYear(), m: NOW.getMonth() };
function key(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function day(k) { var p = k.split('-'); return new Date(+p[0], p[1] - 1, +p[2]); }
function taken(k, h) { return !!AVAIL && (AVAIL[h || hall()] || []).indexOf(k) > -1; }
function both() { return need() > 1100; }   // more than the big hall takes: both halls are needed
function full(k) { return taken(k) || both() && (taken(k, 'Royal Banquet') || taken(k, 'Celebration Hub')); }
function up(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
function long(k) { var d = day(k), m = MONTHS[LANG][d.getMonth()], w = DAYS[LANG][d.getDay()]; return tt(w + ' ' + d.getDate() + '. ' + m + ' ' + d.getFullYear(), w + ' ' + d.getDate() + ' ' + m + ' ' + d.getFullYear()); }
function short(k) { var d = day(k), m = MONTHS[LANG][d.getMonth()], w = DAYS[LANG][d.getDay()].slice(0, 3), m3 = m.length > 4 ? m.slice(0, 3) : m; return tt(w + ' ' + d.getDate() + '. ' + m3, w + ' ' + d.getDate() + ' ' + m3) + (d.getFullYear() !== NOW.getFullYear() && d.getFullYear() !== CAL.y ? ' ' + d.getFullYear() : ''); }
function verdict(k) {
  if (!k) return { t: '', s: '' };
  if (!AVAIL) return { t: tt('Vi sjekker datoen for dere og svarer innen 24 timer.', 'We’ll check the date for you and reply within 24 hours.'), s: 'ask' };
  if (held(k)) return { t: tt('Datoen er reservert, men ikke bekreftet. Send gjerne en forespørsel, så gir vi beskjed.', 'This date is reserved, but not confirmed. You are welcome to send a request, and we’ll let you know.'), s: 'held' };
  if (both()) return full(k) ? { t: tt('Dere trenger begge salene, og minst én er opptatt denne dagen.', 'You need both halls, and at least one is booked on this date.'), s: 'full' } : { t: tt('Begge salene ser ledige ut. Vi bekrefter innen 24 timer.', 'Both halls look free. We’ll confirm within 24 hours.'), s: 'free' };
  if (taken(k)) return { t: hall() + tt(' er opptatt denne dagen.', ' is booked on this date.'), s: 'full' };
  return { t: hall() + tt(' ser ledig ut. Vi bekrefter innen 24 timer.', ' looks free. We’ll confirm within 24 hours.'), s: 'free' };
}
function other(k) {   // the other hall, when it is free on the same date and big enough
  var o = hall() === 'Royal Banquet' ? 'Celebration Hub' : 'Royal Banquet'; return !both() && !taken(k, o) && (HELD[o] || []).indexOf(k) < 0 && need() <= ROOM[o] ? o : '';
}
function held(k) { function h(x) { return (HELD[x] || []).indexOf(k) > -1; } return !full(k) && (both() ? h('Royal Banquet') || h('Celebration Hub') : h(hall())); }
function kind(d) { d = d.getDay(); return d === 6 ? 'sat' : d === 5 || d === 0 ? 'fs' : 'wk'; }
function near(k) {   // up to three dates of the same kind closest to the one that is taken
  var b = day(k), w = kind(b), out = [];
  for (var i = 1; i < 120 && out.length < 3; i++) [-i, i].forEach(function (o) { var d = new Date(b); d.setDate(d.getDate() + o); if (out.length < 3 && d > NOW && kind(d) === w && !full(key(d)) && !held(key(d))) out.push(key(d)); });
  return out.sort();
}
function buildCal() {
  var first = new Date(CAL.y, CAL.m, 1), lead = (first.getDay() + 6) % 7, len = new Date(CAL.y, CAL.m + 1, 0).getDate(), h = '';
  for (var b = 0; b < lead; b++) h += '<span></span>';
  for (var n = 1; n <= len; n++) {
    var d = new Date(CAL.y, CAL.m, n), k = key(d), past = d <= NOW, c = !past && full(k), r = !past && !c && held(k);
    h += '<button type="button" data-act="day" data-k="' + k + '"' + (past ? ' disabled' : ' aria-pressed="' + (S.day === k) + '"') + (c ? ' class="b"' : r ? ' class="r"' : past || !AVAIL ? '' : ' class="f"') +
      ' aria-label="' + long(k) + (c ? tt(', opptatt', ', booked') : r ? tt(', reservert', ', reserved') : past || !AVAIL ? '' : tt(', ledig', ', available')) + '">' + n + '</button>';
  }
  $('[data-days]').innerHTML = h;
  $('[data-cal-t]').textContent = tt(up(MONTHS.nb[CAL.m]), MONTHS.en[CAL.m]) + ' ' + CAL.y;
  $('[data-act=prev]').disabled = CAL.y === NOW.getFullYear() && CAL.m === NOW.getMonth();
}
function buildFind() {
  var d = new Date(Math.max(new Date(CAL.y, CAL.m, 1), NOW.getTime() + 864e5)), out = [], from = MONTHS[LANG][d.getMonth()];
  for (var i = 0; i < 400 && out.length < 6; i++) { if (kind(d) === S.find && !full(key(d)) && !held(key(d))) out.push(key(d)); d.setDate(d.getDate() + 1); }
  $('[data-find-h]').textContent = (both() ? tt('Begge salene ser ledige ut fra ', 'Both halls look free from ') : hall() + tt(' ser ledig ut fra ', ' looks free from ')) + (out[0] ? MONTHS[LANG][day(out[0]).getMonth()] : from);
  $('[data-find]').innerHTML = out.map(function (k) { return '<button type="button" data-act="day" data-jump data-k="' + k + '" aria-pressed="' + (S.day === k) + '">' + short(k) + '</button>'; }).join('');
  $$('[data-act=find]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.v === S.find); });
}

/* ---------- drawing the choices ---------- */
function picks() {
  var a = []; if (S.hall && S.mode === 'visit') a.push(['hall', S.hall, tt('Sal: ', 'Hall: ') + S.hall]);
  if (S.scene) a.push(['scene', S.scene, tt('Scene: ', 'Stage: ') + sceneName(S.scene)]);
  return a;
}
function chips(g) {
  var box = $('[data-chips=' + g + ']');
  if (!box.children.length || box._l !== LANG) { box._l = LANG; box.innerHTML = OPT[g].map(function (o) { return '<button type="button" data-act="chip" data-g="' + g + '" data-v="' + o[0] + '">' + tt(o[0], o[1]) + '</button>'; }).join(''); }
  $$('button', box).forEach(function (b) { b.setAttribute('aria-pressed', g === 'visit' ? S.visit.indexOf(b.dataset.v) > -1 : S[g] === b.dataset.v); });
}
function show(name, on) { $$('[data-if=' + name + ']').forEach(function (e) { e.hidden = !on; }); }
function render() {
  var v = verdict(S.day), date = S.mode === 'date';
  show('date', date); show('visit', !date); show('known', !!AVAIL); show('unknown', AVAIL === false);
  show('soon', soon); show('open', !soon); show('find', !soon && !!AVAIL);
  $$('.haller [data-act=hall]').forEach(function (b) { b.setAttribute('aria-pressed', soon ? b.dataset.v === 'Lotus' : b.dataset.v === hall()); });
  $('[data-day-s]').className = v.s;
  $$('[data-act=mode]').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.v === S.mode); });
  $('[data-bk-h]').textContent = date ? tt('Neste feiring er deres.', 'The next celebration is yours.') : tt('Kom på visning.', 'Book a viewing.');
  $('[data-bk-p]').textContent = date ? tt('Fortell oss når og hva dere feirer. Uforpliktende. Svar innen 24 timer.', 'Tell us when and what you are celebrating. No obligation. A reply within 24 hours.') : tt('Fortell oss når det passer å se salene. Uforpliktende. Svar innen 24 timer.', 'Tell us when you would like to see the halls. No obligation. A reply within 24 hours.');
  $('[data-day-l]').textContent = S.day ? up(long(S.day)) : tt('Ingen dato valgt ennå', 'No date chosen yet');
  $('[data-day-s]').textContent = v.t;
  var busy = v.s === 'full' || v.s === 'held', o = busy && other(S.day);
  $('[data-alts]').innerHTML = (o ? '<button type="button" class="bytt" data-act="hall" data-v="' + o + '">' + o + tt(' ser ledig ut samme dag', ' looks free the same day') + '</button>' : '') + (busy ? '<span>' + tt('Nærmeste datoer som ser ledige ut:', 'Closest dates that look free:') + '</span>' + near(S.day).map(function (k) { return '<button type="button" data-act="day" data-jump data-k="' + k + '">' + short(k) + '</button>'; }).join('') : '');
  show('canWait', date && busy); if (!busy) S.wait = false; $('#f-wait').checked = S.wait;
  ['type', 'guests', 'pkg', 'visit'].forEach(chips);
  var p = picks(); show('picks', p.length > 0);
  $('[data-picks]').innerHTML = p.map(function (x) { return '<button type="button" data-act="drop" data-g="' + x[0] + '" data-v="' + x[1] + '" aria-pressed="true" aria-label="' + tt('Fjern ', 'Remove ') + x[2] + '">' + x[2] + '</button>'; }).join('');
  $$('[data-velg]').forEach(function (b) {   // "Velg Royal Banquet" turns into "Royal Banquet er valgt", and the way to the form appears beside it
    var g = b.dataset.velg, v = b.dataset.v, on = S[g] === v, name = g === 'pkg' ? lab('pkg', v) : v;
    b.setAttribute('aria-pressed', on);
    b.textContent = g === 'scene' ? (on ? tt('Med i forespørselen', 'In your request') : tt('Ta med i forespørselen', 'Add to my request')) : on ? name + tt(' er valgt', ' chosen') : tt('Velg ', 'Choose ') + name;
    var n = b.nextElementSibling; if (n && n.classList.contains('neste')) n.hidden = !on;
  });
  var c = ['type', 'guests', 'hall', 'pkg', 'scene', 'day'].filter(function (k) { return S[k]; }).length;
  $$('[data-cta]').forEach(function (a) { a.textContent = tt('Finn en dato', 'Find a date') + (c ? ' · ' + c + tt(' valgt', ' chosen') : ''); });
  $('[data-send]').textContent = S.state === 'busy' ? tt('Sender …', 'Sending …') : LIVE && !FORM_ON ? tt('Se over og send', 'Review and send') : date ? tt('Send forespørsel', 'Send request') : tt('Be om visning', 'Ask for a viewing');
  $('[data-send]').disabled = S.state === 'busy';
  if (AVAIL) buildFind(); buildCal(); links(); thanks();
}

/* ---------- the request ---------- */
function val(id) { return $('#f-' + id).value.trim(); }
function message() {
  var a = [S.mode === 'date' ? tt('Forespørsel til Get2Gether', 'Request to Get2Gether') : tt('Ønske om visning hos Get2Gether', 'Viewing request to Get2Gether'), ''];
  function add(l, x) { if (x) a.push(l + ': ' + x); }
  if (S.mode === 'date') { add(tt('Dato', 'Date'), S.day && long(S.day)); if (S.wait) a.push(tt('Sett oss på venteliste for denne datoen.', 'Please put us on the waiting list for this date.')); }
  else add(tt('Passer best', 'Suits us best'), S.visit.map(function (x) { return lab('visit', x); }).join(', '));
  add(tt('Feiring', 'Celebration'), S.type && lab('type', S.type)); add(tt('Antall gjester', 'Guests'), S.guests && lab('guests', S.guests));
  add(tt('Sal', 'Hall'), S.mode === 'date' && both() ? tt('Begge salene', 'Both halls') : S.hall); if (S.mode === 'date') add(tt('Pakke', 'Package'), S.pkg && lab('pkg', S.pkg));
  add(tt('Scene', 'Stage'), S.scene && sceneName(S.scene));
  a.push(''); add(tt('Navn', 'Name'), val('name')); add(tt('Telefon', 'Phone'), val('phone')); add(tt('E-post', 'Email'), val('email'));
  if (val('msg')) a.push('', val('msg')); return a.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
function links() {
  var m = S.text || message(), any = S.text || S.day || S.type || S.guests || val('name') || picks().length;
  $$('[data-wa]').forEach(function (a) { a.href = WA + (any ? '?text=' + encodeURIComponent(m) : ''); });
  $('[data-mail]').href = 'mailto:' + MAIL + '?subject=' + encodeURIComponent(tt('Forespørsel', 'Request') + (S.mode === 'date' && S.day ? ' ' + long(S.day) : '')) + '&body=' + encodeURIComponent(m);
}
function phoneOk(p) { var d = p.replace(/[\s().-]/g, ''); return /^\d{8}$/.test(d) || /^(\+|00)\d{8,15}$/.test(d); }
function setErr(id, t) { var i = $('#f-' + id); $('#e-' + id).textContent = t; if (t) i.setAttribute('aria-invalid', 'true'); else i.removeAttribute('aria-invalid'); return t ? i : null; }
function check() {
  var bad = [], ph = val('phone'), em = val('email'), e;
  $('#e-day').textContent = '';
  if (S.mode === 'date' && !S.day) { $('#e-day').textContent = tt('Velg en dato i kalenderen først. Er dere usikre, velg den dere helst vil ha.', 'Choose a date in the calendar first. If you’re unsure, pick the one you’d prefer.'); bad.push($('#e-day')); }
  if ((e = setErr('name', val('name') ? '' : tt('Skriv navnet deres.', 'Enter your name.')))) bad.push(e);
  if ((e = setErr('phone', ph && !phoneOk(ph) ? tt('Sjekk nummeret: 8 siffer, eller med landskode, for eksempel +46.', 'Check the number: 8 digits, or with a country code, such as +46.') : !ph && !em ? tt('Skriv telefon eller e-post, så vi kan svare.', 'Enter a phone number or email so we can reply.') : ''))) bad.push(e);
  if ((e = setErr('email', em && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em) ? tt('Sjekk e-postadressen, for eksempel navn@epost.no.', 'Check the email address, such as name@email.com.') : ''))) bad.push(e);
  return bad;
}
function submit() {
  if (S.state === 'busy') return; var bad = check();
  if (bad.length) { var b = bad[0]; if (b.matches('input')) b.focus({ preventScroll: true }); go(b, -110); return; }
  S.text = message();
  if (!LIVE) { done('sent'); return; }
  if (!FORM_ON) { done('ready'); return; }
  S.state = 'busy'; render();
  var body = { lang: LANG, mode: S.mode, day: S.mode === 'date' ? S.day : '', wait: S.mode === 'date' && S.wait, type: S.type, guests: S.guests, hall: S.hall, pkg: S.mode === 'date' ? S.pkg : '', scene: S.scene, det: S.det, visit: S.visit, name: val('name'), phone: val('phone'), email: val('email'), msg: val('msg'), web: val('web'), text: S.text };
  var stop = new AbortController(), timer = setTimeout(function () { stop.abort(); }, 20000);
  fetch(FORM_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: stop.signal })
    .then(function (r) { return r.ok ? r.json() : Promise.reject(); }).then(function (j) { done(j && j.ok ? 'sent' : 'failed'); })
    .catch(function () { done('failed'); }).then(function () { clearTimeout(timer); });
}
function done(s) { S.state = s; if (s === 'sent') hit('sent'); render(); var t = $('#takk'); t.focus({ preventScroll: true }); go(t, -90); }
function thanks() {
  var hand = S.state === 'ready', on = hand || S.state === 'sent' || S.state === 'failed', ok = S.state === 'sent'; $('#req').hidden = on; $('#takk').hidden = !on;
  show('preview', on && !LIVE); show('failed', hand || S.state === 'failed'); if (!on) return;
  var box = $('#takk .cta'), cp = $('[data-act=copy]', box), wa = $('[data-wa]', box); wa.className = hand ? 'btn' : 'lnk'; cp.className = hand ? 'lnk' : 'btn'; box.insertBefore(hand ? wa : cp, box.firstChild); if (hand) box.insertBefore($('[data-mail]', box), cp);
  var to = [val('phone'), val('email')].filter(Boolean).join(tt(' eller ', ' or '));
  $('[data-ty-h]').textContent = hand ? tt('Nesten ferdig, ', 'Almost done, ') + val('name').split(' ')[0] + '.' : ok ? tt('Takk, ', 'Thank you, ') + val('name').split(' ')[0] + '.' : tt('Den ble ikke sendt.', 'It wasn’t sent.');
  $('[data-ty-p]').textContent = hand ? tt('Forespørselen er klar, men ikke sendt ennå. Send den på WhatsApp eller e-post, så svarer vi innen 24 timer.', 'Your request is ready, but not sent yet. Send it on WhatsApp or by email, and we’ll reply within 24 hours.') : ok ? tt('Vi svarer innen 24 timer på ', 'We’ll reply within 24 hours to ') + to + tt('. Dette er forespørselen deres:', '. This is your request:') : tt('Noe stoppet forespørselen. Teksten er klar her: send den på WhatsApp eller e-post, eller ring +47 955 59 665.', 'Something stopped your request. The text is ready here: send it on WhatsApp or by email, or call +47 955 59 665.');
  $('[data-ty-t]').textContent = S.text; $('#takk [data-wa]').textContent = ok ? tt('Send også på WhatsApp', 'Send it on WhatsApp too') : tt('Send på WhatsApp', 'Send on WhatsApp'); $('[data-copy-l]').textContent = tt('Kopier teksten', 'Copy the text');
}
function copy(b) {
  function sel() { var r = D.createRange(); r.selectNodeContents($('[data-ty-t]')); var s = getSelection(); s.removeAllRanges(); s.addRange(r); b.textContent = tt('Teksten er merket, kopier den nå', 'The text is selected, copy it now'); }
  try { navigator.clipboard.writeText(S.text).then(function () { b.textContent = tt('Kopiert', 'Copied'); }, sel); } catch (e) { sel(); }
}
function hit(name) { if (LIVE && FORM_ON && navigator.sendBeacon) navigator.sendBeacon(COUNT_URL + '?e=' + name); }   // counts only: no cookie, no address, no id

/* ---------- moving around ---------- */
function to(y) { var far = Math.abs(y - scrollY) > innerHeight * 4; scrollTo({ top: y, behavior: still || far ? 'instant' : 'smooth' }); }   // long jumps go straight there
function go(el, off) { to(el.getBoundingClientRect().top + scrollY + (off || 0)); }
var menu = $('#meny'), burger = $('.burger');
function setMenu(on) { if (menu.hidden === !on) return; menu.hidden = !on; burger.setAttribute('aria-expanded', on); R.style.overflow = on ? 'hidden' : ''; $$('main,.ut,.top,.skip').forEach(function (x) { x.inert = on; }); (on ? $('.menu-x') : burger).focus({ preventScroll: true }); }
D.addEventListener('keydown', function (e) {
  if (e.key === 'Escape') setMenu(false);
  if (e.key === 'Tab' && !menu.hidden) { var f = $$('a,button', menu), a = f[0], z = f[f.length - 1]; if (e.shiftKey && D.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && D.activeElement === z) { e.preventDefault(); a.focus(); } }
});

/* ---------- guest slider ---------- */
var range = $('#g-range');
function hallFor(n) { return n <= 400 ? 'Celebration Hub' : n <= 1100 ? 'Royal Banquet' : ''; }
function guests() {
  var n = +range.value, h = hallFor(n); $('[data-gn]').textContent = num(n); range.setAttribute('aria-valuetext', num(n) + tt(' gjester', ' guests'));
  range.style.setProperty('--f', (n - 20) / 1280);
  $('[data-gr]').textContent = h ? h + tt(' passer. Den tar opptil ', ' fits. It takes up to ') + num(ROOM[h]) + '.' + (n <= 100 ? tt(' Lotus, for opptil 100, kommer snart.', ' Lotus, for up to 100, is coming soon.') : '') : tt('Da trenger dere begge salene sammen.', 'Then you need both halls together.');
  $('[data-gb]').textContent = tt('Finn en dato for ', 'Find a date for ') + num(n);
}
range.addEventListener('input', guests);

/* ---------- films: silent, loaded when near, stopped when out of sight or paused ---------- */
var filmOff = still, moved = false, vids = $$('video');
function wants(v) { return v.near && !filmOff && !D.hidden && moved && (!v._w || (WIDE.matches && v._w.classList.contains('on'))); }
function films() {
  vids.forEach(function (v) {
    var on = wants(v);
    if (on && !v.src) { v.src = !WIDE.matches && v.dataset.srcM || v.dataset.src; v.addEventListener('playing', function () { v.classList.add('on'); }, { once: true }); }
    if (on && v.paused) { var p = v.play(); if (p) p.catch(function (e) { if (e.name === 'NotAllowedError') { filmOff = true; films(); } }); }
    else if (!on && v.src && !v.paused) v.pause();
  });
  $$('[data-act=film]').forEach(function (b) { b.textContent = filmOff ? tt('Spill av', 'Play') : tt('Pause', 'Pause'); b.setAttribute('aria-label', filmOff ? tt('Spill av film', 'Play film') : tt('Pause film', 'Pause film')); });
}
D.addEventListener('visibilitychange', films);
if ('IntersectionObserver' in window) {
  var eye = new IntersectionObserver(function (es) { es.forEach(function (x) { x.target.near = x.isIntersecting; }); films(); }, { rootMargin: '25% 0px' });
  vids.forEach(function (v) { v._w = v.closest('.verden'); eye.observe(v); });
}
addEventListener('scroll', function () { moved = true; films(); }, { once: true, passive: true });

/* ---------- pinned scenes: position is read from the scroll, one frame at a time ---------- */
function cl(x, a, b) { return Math.min(b === undefined ? 1 : b, Math.max(a || 0, x)); }
function part(p, a, b) { return cl((p - a) / (b - a)); }
function ez(t) { return t * t * (3 - 2 * t); }
function put(e, x) { if (e._t !== x) { e._t = x; e.style.transform = x; } }
function dim(e, x) { x = Math.round(x * 1000) / 1000; if (e._o !== x) { e._o = x; e.style.opacity = x; } }
var film_ = $('.film video'); film_.fresh = true;
function shut(x) { var b = $('.film .pause'); if (b.inert !== x) b.inert = x; }   // no focus behind closed doors
var room = $('[data-room]'), lamp = $('[data-room2]'), h1 = $('.hero h1'), skum = $('[data-skum]'), dv = $('[data-dv]'), dh = $('[data-dh]'), gang = $('[data-gang]'), lag = $('[data-lag]'), dor = $('[data-dor]'), lag1 = $('.nord .lag');
var DRAW = {
  hero: function (p, vh) {
    var ih = room.offsetHeight, w = WIDE.matches, a = w ? -.045 * ih : .1 * vh, b = w ? -.44 * ih : vh - ih, e = ez(p), y = a + (b - a) * e;
    put(room, 'translate3d(0,' + y.toFixed(1) + 'px,0)'); put(lamp, 'translate3d(0,' + (y + (b - a) * .014 * e).toFixed(1) + 'px,0)');
    put(h1, 'translate3d(0,' + ((b - a) * e * (w ? .94 : 1.02)).toFixed(1) + 'px,0)'); if (!w) dim(h1, 1 - part(p, .4, .7)); dim(skum, 1 - ez(part(p, .15, .6)));
  },
  film: function (p) {
    if (p < .02) film_.fresh = true; else if (p > .04 && film_.fresh) { film_.fresh = false; if (film_.src && !filmOff) film_.currentTime = 0; }   // the film starts from the drums each time the doors open
    var o = (ez(part(p, .04, .72)) * 104).toFixed(2); put(dv, 'translate3d(-' + o + '%,0,0)'); put(dh, 'translate3d(' + o + '%,0,0)'); shut(p < .3); },
  mahal: function (p) { put(gang, 'scale(' + (.86 + .14 * ez(p)).toFixed(4) + ')'); },
  nord: function (p) { dim(lag, ez(part(p, .3, .62))); put(lag1, 'scale(' + (1 + .22 * p).toFixed(4) + ')'); put(lag, 'scale(' + (1 + .16 * p).toFixed(4) + ')'); },
  scener: function (p) { stage(Math.min(4, Math.floor(p * 5))); }
};
var scenes = $$('[data-scene]').map(function (el) { return { el: el, pin: $('.pin', el), f: DRAW[el.dataset.scene], p: -1 }; });

/* five stages: the new one fades in, title and picture together, on top of the old one, so the screen is never empty */
var W = $$('.verden'), cur = 0, zed = 1, wn = $$('.sc-n button');
function stage(i) {
  if (i === cur) return;
  var img = $('img', W[i]); if (!img.complete && !img._w) { img.loading = 'eager'; img._w = 1; img.addEventListener('load', ask, { once: true }); return; }
  if (!img.complete) return;
  cur = i; W.forEach(function (w, j) { w.classList.toggle('on', j === i); w.inert = R.classList.contains('go') && j !== i; }); W[i].style.zIndex = ++zed; $('#scener').classList.toggle('hvit', W[i].dataset.s === 'mesob'); marks(); films();
}
function marks() { wn.forEach(function (b, j) { b.setAttribute('aria-current', j === cur); }); }

var hint = $('[data-hint]'), tip = false;   // "This site is also in English": on small screens first after scrolling, in the place of the button bar
var top_ = $('.top'), bar = $('[data-bar]'), hero = $('.hero'), ends = [$('#booking'), $('.ut')], light = $$('[data-lys]'), ticking = false, lastY = 0;
function frame() {
  ticking = false; var ih = innerHeight, y = scrollY, more = false, on = R.classList.contains('go');
  var rs = scenes.map(function (s) { return s.el.getBoundingClientRect(); }), ph = on ? scenes[0].pin.offsetHeight : 0, dr = dor.getBoundingClientRect(), er = ends.map(function (e) { return e.getBoundingClientRect(); }), hb = hero.getBoundingClientRect().bottom;
  var under = light.some(function (l) { var r = l.getBoundingClientRect(); return r.top < 34 && r.bottom > 34; }), sr = rs[4]; if (on && sr.top < 34 && sr.bottom > 34 && scenes[4].el.classList.contains('hvit')) under = true;
  if (on) scenes.forEach(function (s, i) {
    var r = rs[i]; if (r.top > ih || r.bottom < 0) { if (r.top > ih && s.p > 0) { s.f(0, ph); s.p = 0; } else if (r.bottom < 0) s.p = -1; if (i === 1) { film_.fresh = true; shut(r.top > ih); } return; }
    var t = cl(-r.top / Math.max(1, r.height - ph)); if (s.p < 0) s.p = t; else { var d = t - s.p; if (Math.abs(d) < .001) s.p = t; else { s.p += d * .22; more = true; } }   // a little weight, then rest
    s.f(s.p, ph);
  });
  if (on && dr.top < ih && dr.bottom > 0) dor.style.setProperty('--o', ez(part(ih - dr.top, ih * .25, ih * .95)).toFixed(3));
  top_.classList.toggle('dag', under); if (Math.abs(y - lastY) > 8) { top_.classList.toggle('opp', y > lastY && y > ih * .6 && !top_.contains(D.activeElement)); lastY = y; }
  var end = er.some(function (r) { return r.top < ih * .85 && r.bottom > 0; }), b = hb < ih * .5 && !end; bar.classList.toggle('on', b);
  if (tip) { var show = WIDE.matches ? y < ih * 1.5 : b && y < ih * 4; hint.hidden = !show; if (y > ih * 4) tip = false; } bar.inert = !b || (!hint.hidden && !WIDE.matches);
  if (more) ask();
}
function ask() { if (!ticking) { ticking = true; requestAnimationFrame(frame); } }
function mode() {   // turned phone, resized window, or motion switched off
  var on = GO.matches; R.classList.toggle('go', on); W.forEach(function (w, j) { w.inert = on && j !== cur; });
  if (!on) { [room, lamp, h1, skum, dv, dh, gang, lag, lag1].forEach(function (e) { e.style.transform = e.style.opacity = ''; e._t = e._o = undefined; }); dor.style.setProperty('--o', 1); }
  shut(on); scenes.forEach(function (s) { s.p = -1; }); h1.style.opacity = ''; h1._o = undefined; films(); ask();
}
[WIDE, GO].forEach(function (m) { if (m.addEventListener) m.addEventListener('change', mode); });
addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask);

/* ---------- clicks ---------- */
D.addEventListener('click', function (e) {
  var t = e.target, lb = t.closest('[data-lang]');
  if (lb) { tip = false; hint.hidden = true; applyLang(lb.dataset.lang, true); if (S.text) S.text = message(); if ($('#e-day').textContent || $('#req [aria-invalid]')) check(); all(); ask(); return; }
  var g = t.closest('[data-go]'), a = t.closest('a[href^="#"]'), b = t.closest('[data-act],[data-velg]'), act = b && b.dataset.act;
  if (act === 'useGuests') { soon = false; S.guests = bucket(+range.value); S.hall = hallFor(+range.value); }
  if (g) {
    var d = g.dataset; S.mode = d.go; if (d.type) S.type = d.type; if (d.pkg) S.pkg = d.pkg;
    if (d.hallpick) { S.hall = d.hallpick; if (need() > ROOM[S.hall]) S.guests = ''; }
    if (S.state !== 'busy') { S.state = 'form'; S.text = ''; } render();
  }
  if (a) {
    e.preventDefault(); setMenu(false); var h = a.getAttribute('href'), el = $(h);
    if (h === '#main') to(0); else go(el, 0);
    if (h !== '#main' || a.classList.contains('skip')) { el.tabIndex = -1; el.focus({ preventScroll: true }); } return;
  }
  if (t.closest('a[href^="tel:"]')) hit('call'); if (t.closest('a[href^="https://wa.me"]')) { hit('wa'); return; }
  if (!b) return; var v = b.dataset.v;
  if (act === 'send') { e.preventDefault(); submit(); return; }   // works also where a strict frame blocks form sending
  if (act === 'menu') { setMenu(menu.hidden); return; }
  if (act === 'film') { filmOff = !filmOff; moved = true; films(); return; }
  if (act === 'panel') { var li = b.closest('li'); $$('.paneler li').forEach(function (x) { var on = x === li; x.classList.toggle('on', on); $('button', x).setAttribute('aria-expanded', on); }); return; }
  if (b.dataset.velg) act = 'velg';
  if (act === 'hintX') { tip = false; hint.hidden = true; ask(); return; }
  if (act === 'world') { if (R.classList.contains('go')) { var q = $('#scener'), qr = q.getBoundingClientRect(); to(qr.top + scrollY + (qr.height - $('.pin', q).offsetHeight) * (+b.dataset.i + .5) / 5); } else go(W[+b.dataset.i], -60); return; }
  if (act === 'copy') { copy(b); return; }
  if (act === 'mode') S.mode = v;
  else if (act === 'hall') { soon = v === 'Lotus'; if (!soon) { S.hall = v; if (!both() && need() > ROOM[v]) S.guests = ''; } }
  else if (act === 'day') { S.day = S.day === b.dataset.k && !('jump' in b.dataset) ? '' : b.dataset.k; if (S.day) { S.hall = hall(); CAL.y = day(S.day).getFullYear(); CAL.m = day(S.day).getMonth(); $('#e-day').textContent = ''; } }
  else if (act === 'prev' || act === 'next') { var m = new Date(CAL.y, CAL.m + (act === 'next' ? 1 : -1), 1); CAL.y = m.getFullYear(); CAL.m = m.getMonth(); }
  else if (act === 'find') S.find = v;
  else if (act === 'chip') { var c = b.dataset.g; if (c === 'visit') { var i = S.visit.indexOf(v); if (i > -1) S.visit.splice(i, 1); else S.visit.push(v); } else S[c] = S[c] === v ? '' : v; if (c === 'guests') { soon = false; if (S.hall === 'Celebration Hub' && need() > 400) S.hall = 'Royal Banquet'; } }
  else if (act === 'velg') { soon = false; var k = b.dataset.velg; S[k] = S[k] === v ? '' : v; if (k === 'hall' && S.hall && need() > ROOM[S.hall]) S.guests = ''; if (S.state === 'ready' || S.state === 'sent' || S.state === 'failed') { S.state = 'form'; S.text = ''; } }
  else if (act === 'drop') S[b.dataset.g] = '';
  else if (act === 'again') { S.state = 'form'; S.text = ''; S.day = ''; $('#f-msg').value = ''; render(); go($('#booking')); return; }
  else return;
  var keep = D.activeElement && D.activeElement.dataset && D.activeElement.dataset.k; render();
  if (keep && !D.body.contains(b)) { var f = $('[data-days] [data-k="' + keep + '"]'); if (f) f.focus({ preventScroll: true }); }
  if (D.activeElement === D.body && act !== 'drop' && b.closest('.cal-h')) b.focus();
});
$('#req').addEventListener('submit', function (e) { e.preventDefault(); submit(); });
$('#req').addEventListener('input', function (e) { if (e.target.id === 'f-wait') S.wait = e.target.checked; else if (e.target.getAttribute('aria-invalid')) check(); links(); });
/* ---------- start ---------- */
function all() { films(); guests(); render(); }
applyLang(LANG); marks(); mode(); all();
function dates() {
  return fetch(DATES_URL, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : Promise.reject(); }).then(function (j) { AVAIL = j && j.halls && Array.isArray(j.halls['Royal Banquet']) ? j.halls : false; HELD = j && j.reserved || {}; }).catch(function () { AVAIL = AVAIL || false; }).then(render);
}
dates(); D.addEventListener('visibilitychange', function () { if (!D.hidden) dates(); });   // fresh again when the visitor comes back to the page
if (/iPhone|iPad|iPod|Macintosh/.test(navigator.userAgent)) $$('[data-dir]').forEach(function (a) { a.href = 'https://maps.apple.com/?daddr=' + encodeURIComponent('Økernveien 145, 0580 Oslo') + '&dirflg=d'; });
D.addEventListener('focusin', function (e) { if (top_.contains(e.target)) top_.classList.remove('opp'); });
if (!chosen && !/^(nb|nn|no)\b/i.test(navigator.language || 'nb')) { tip = true; ask(); }
addEventListener('load', function () { setTimeout(function () { ['#feiring', '#mahal', '#nordlys', '#scener'].forEach(function (q) { $(q + ' img').loading = 'eager'; }); }, 1500); });   // so a jump on a slow phone does not land on black
hit('view');
})();
