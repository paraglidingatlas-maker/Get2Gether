/* Reads the owner's Excel file with the old bookings, in the browser. The file itself is never uploaded: only the confirmed bookings are passed on, to api.php.
   Knows both files made on 21 Dec 2026: "Get2Gether customers.xlsx" and "Get2Gether old bookings.xlsx". */
window.readOldBookings = async function (file, from) {
  'use strict';
  var HOUSE_P = ['98888878', '90119198', '91157644', '95559665'], HOUSE_E = {};   // the venue's own: not the customer's
  var buf = await file.arrayBuffer(), v = new DataView(buf), n = buf.byteLength;
  if (n > 20e6) throw new Error('size');
  if (n > 4 && v.getUint32(0) === 0xD0CF11E0) throw new Error('password');
  if (n < 30 || v.getUint32(0) !== 0x504B0304) throw new Error('type');
  var end = n - 22; while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--; if (end < 0) throw new Error('type');
  var at = v.getUint32(end + 16, true), dir = {}, td = new TextDecoder();
  for (var i = v.getUint16(end + 10, true); i--;) {
    var l = v.getUint16(at + 28, true); dir[td.decode(new Uint8Array(buf, at + 46, l))] = { m: v.getUint16(at + 10, true), s: v.getUint32(at + 20, true), o: v.getUint32(at + 42, true) };
    at += 46 + l + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  async function xml(name) {
    var f = dir[name]; if (!f) return null; var d = new Blob([new Uint8Array(buf, f.o + 30 + v.getUint16(f.o + 26, true) + v.getUint16(f.o + 28, true), f.s)]);
    var t = f.m ? await new Response(d.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : await d.text(); return new DOMParser().parseFromString(t, 'application/xml');
  }
  var all = function (x, t) { return [].slice.call(x.getElementsByTagNameNS('*', t)); };
  var words = function (x) { return all(x, 't').filter(function (t) { return t.parentNode.localName !== 'rPh'; }).map(function (t) { return t.textContent; }).join(''); };
  var ss = await xml('xl/sharedStrings.xml'), S = ss ? all(ss, 'si').map(words) : [], rel = {}, wb = await xml('xl/workbook.xml'), rx = await xml('xl/_rels/workbook.xml.rels'); if (!wb || !rx) throw new Error('type');
  all(rx, 'Relationship').forEach(function (r) { rel[r.getAttribute('Id')] = r.getAttribute('Target').replace(/^\/?(xl\/)?/, 'xl/'); });
  var sheets = {};
  for (var sh of all(wb, 'sheet')) {
    var x = await xml(rel[sh.getAttribute('r:id') || sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id')]), H = null, out = []; if (!x) continue;
    all(x, 'row').forEach(function (r) {
      var o = {}; all(r, 'c').forEach(function (c) { var k = (c.getAttribute('r') || '').replace(/\d/g, ''), t = c.getAttribute('t'), y = all(c, 'v')[0]; o[k] = t === 'inlineStr' ? words(c) : !y ? '' : t === 's' ? S[+y.textContent] || '' : y.textContent; });
      if (!H) { var vals = Object.keys(o).map(function (k) { return o[k]; }); if (vals.indexOf('Name') >= 0 && vals.length > 3) { H = {}; Object.keys(o).forEach(function (k) { H[k] = o[k].trim(); }); } return; }
      var q = {}; Object.keys(o).forEach(function (k) { if (H[k]) q[H[k]] = String(o[k]).trim(); }); if (q.Name !== undefined || q.Date) out.push(q);
    });
    sheets[sh.getAttribute('name')] = out;
  }
  function day(s) {
    var m; s = String(s || ''); if ((m = s.match(/^(\d{4}-\d\d-\d\d)/))) return m[1]; if ((m = s.match(/^(\d\d?)\.(\d\d?)\.(\d{4})$/))) return m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
    return /^\d{5}(\.\d+)?$/.test(s) ? new Date(Date.UTC(1899, 11, 30) + Math.floor(+s) * 864e5).toISOString().slice(0, 10) : '';
  }
  var norm = function (s) { return String(s || '').toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean); };
  var tel = function (p) { var d = String(p || '').replace(/\D/g, ''); return d && HOUSE_P.indexOf(d.slice(-8)) < 0 ? String(p).trim() : ''; }, em = function (m) { m = String(m || '').trim(); return m && !HOUSE_E[m.toLowerCase()] ? m : ''; };
  // an address that stands on three or more different names was typed in by the venue
  var by = {}; ['Confirmed', 'Waiting for answer', 'Cancelled', 'Past'].forEach(function (k) { (sheets[k] || []).forEach(function (c) { var m = (c.Email || '').toLowerCase(); if (m) (by[m] = by[m] || {})[norm(c.Name).join(' ')] = 1; }); }); Object.keys(by).forEach(function (m) { if (Object.keys(by[m]).length > 2 || /@get2gether\.no$/.test(m)) HOUSE_E[m] = 1; });
  var inText = function (s) { return ((s || '').replace(/(\d) (?=\d)/g, '$1').match(/(?:^|\D)([49]\d{7})(?!\d)/g) || []).map(function (q) { return q.replace(/\D/g, ''); }).filter(function (q) { return HOUSE_P.indexOf(q) < 0; }); };
  // everybody in the file who has contact details, by name
  var who = [], cust = {}; function add(name, p, m) { p = tel(p); m = em(m); if (!p && !m) return; String(name || '').split(', ').forEach(function (q) { var w = norm(q); if (w.length) who.push({ w: w, name: q, p: p, m: m }); }); }
  (sheets.Customers || []).forEach(function (c) { cust[c['No.']] = c; add(c.Name + (c['Other names used'] ? ', ' + c['Other names used'] : ''), c.Phone, c.Email); });
  (sheets.Messages || []).forEach(function (c) { var p = inText(c.Message); add(c.Name, p.length === 1 ? p[0] : '', c.Email); });
  ['Confirmed', 'Waiting for answer', 'Cancelled', 'Past'].forEach(function (k) { (sheets[k] || []).forEach(function (c) { add(c.Name, c.Phone, c.Email); }); });
  function find(r) {   // the venue's own number was typed in: is the customer elsewhere in the file?
    var w = norm(r.name), key = w.join(' '); if (w.length < 2) return;
    function one(list) { var P = {}, E = {}, p = '', m = ''; list.forEach(function (q) { if (q.p) { P[q.p.replace(/\D/g, '').slice(-8)] = 1; p = q.p; } if (q.m) { E[q.m.toLowerCase()] = 1; m = m || q.m; } }); return Object.keys(P).length > 1 || !p && Object.keys(E).length > 1 ? null : { p: p, m: Object.keys(E).length > 1 ? '' : m, name: list[0] && list[0].name }; }
    var same = who.filter(function (q) { return q.w.join(' ') === key; }), hit = same.length && one(same);
    if (hit) { r.phone = hit.p; r.email = hit.m; r.guess = true; return; }
    var near = same.length ? same : who.filter(function (q) { return q.w.length > 1 && (q.w[0] === w[0] && q.w[q.w.length - 1] === w[w.length - 1] || w.every(function (z) { return q.w.indexOf(z) >= 0; }) || q.w.every(function (z) { return w.indexOf(z) >= 0; })); }), seen = {};
    var s = near.map(function (q) { return [q.name, q.p, q.m].filter(Boolean).join(', '); }).filter(function (q) { return seen[q] ? false : seen[q] = 1; }).slice(0, 3); if (s.length) r.maybe = s.join(' / ');
  }
  var src = sheets.Bookings ? sheets.Bookings.filter(function (r) { return r.Status === 'Confirmed'; }) : sheets.Confirmed; if (!src) throw new Error('sheet');
  return src.map(function (r) {
    var c = cust[r.Customer] || {}, h = (r.Hall || '').toLowerCase(), o = { day: day(r.Date), name: r.Name || c.Name || '', phone: tel(r.Phone || c.Phone), email: em(r.Email || c.Email), note: [r['Customer note'], r['Please check'] && '(' + r['Please check'] + ')'].filter(Boolean).join('\n'), no: String(r['Old no.'] || '').replace(/\D/g, ''), halls: [] };
    if (/mahal|royal/.test(h)) o.halls.push('Royal Banquet'); if (/nordlys|celebration/.test(h)) o.halls.push('Celebration Hub');
    if (!o.phone && !o.email) { var p = inText(o.name + '\n' + o.note); if (p.length === 1) { o.phone = p[0]; o.guess = true; } else find(o); } return o;
  }).filter(function (o) { return o.day && o.day >= from; });
};
