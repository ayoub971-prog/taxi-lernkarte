// Testseite Training (training.html): Startbildschirm, Fragearten, Fehler mit Distanz, Stufen, Strassen,
// Verbindungen, Hausnummern, Lernkarte, Hoch- und Querformat. Start: node tests/browser-training.mjs (braucht Internet fuer Kacheln)
import assert from 'node:assert/strict';
import { launch, sleep } from './cdp.mjs';

const PORT = 18797, DBG = 19367;
const SHOTS = process.env.SHOTS_DIR || '/workspace/taxi-shots/training-namen';
const b = await launch({ port: PORT, dbg: DBG, shots: SHOTS, width: 412, height: 915 });
const { ev, waitFor, shot, clickAt, viewport, step, send, errors } = b;
/** Klick wie ein Finger: erst in den Bildschirm scrollen (auch im scrollenden Menue unter der Karte). */
const click = async (sel) => { await ev(`const e = document.querySelector(${JSON.stringify(sel)}); if (e && e.closest('#tr-start')) e.scrollIntoView({ block: 'nearest' })`); await sleep(120); await b.click(sel); };

await viewport(412, 915, 2);
await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/training.html` });
await waitFor('window.__training', 25000);
const tiles = () => waitFor('document.querySelectorAll(".leaflet-tile-loaded").length > 3', 20000).catch(() => {});
const btnSizes = () => ev(`return [...document.querySelectorAll('button, a.btn, .leaflet-bar a')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height && getComputedStyle(e).visibility !== 'hidden'; })
  .map((e) => { const r = e.getBoundingClientRect(); return { t: (e.textContent || e.getAttribute('aria-label') || e.title || '').trim().slice(0, 20), w: Math.round(r.width), h: Math.round(r.height) }; })`);
const small = async () => (await btnSizes()).filter((x) => x.w < 48 || x.h < 48);
/** Echter Fingertipp auf eine Koordinate der Karte. */
async function tapMap(lat, lng) {
  // wie ein Finger: erst tippen, wenn die Karte ruhig steht (die Karte baut Grenzen und Namen auf; auf langsamen Rechnern dauert das)
  let last = '', same = 0;
  for (let i = 0; i < 60 && same < 3; i++) { const now = await ev(`const m = __training.map; const r = m.getContainer().getBoundingClientRect(); return JSON.stringify([m.getCenter(), m.getZoom(), r.top, r.height])`); same = now === last ? same + 1 : 0; last = now; await sleep(200); }
  await sleep(150);
  const p = await ev(`const m = __training.map; const c = m.latLngToContainerPoint([${lat}, ${lng}]); const r = m.getContainer().getBoundingClientRect(); return { x: r.left + c.x, y: r.top + c.y }`);
  if (process.env.DBG_TAP) console.log('TAP', lat, lng, JSON.stringify(p), await ev(`const m=__training.map; return JSON.stringify([m.getZoom(), m.getCenter(), __training.cur?.it?.p?.name])`));
  await clickAt(p.x, p.y);
}
const HORGEN9 = ['Adliswil', 'Horgen', 'Kilchberg', 'Langnau', 'Oberrieden', 'Richterswil', 'Rüschlikon', 'Thalwil', 'Wädenswil'];
const names = () => ev(`return [...document.querySelectorAll('.tr-nmi .nm')].map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent, cls: e.className, x: r.x, y: r.y, w: r.width, h: r.height }; })`);
const overlaps = (l) => { let n = 0; for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const a = l[i], b = l[j]; if (a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h) n++; } return n; };
const fb = () => ev(`const f = document.querySelector('.tr-fb'); return f ? { ok: f.classList.contains('ok'), text: f.textContent } : null`);

await step('Startbildschirm: «0 von 55 Orten sicher», Heute üben, Thema, Stufe, Gemeinden mit Ampel, Lernhilfe-Hinweis, Quellen', async () => {
  await click('#tr-gemsel'); await sleep(600);
  const r = await ev(`return { total: document.querySelector('#tr-total').textContent, sicher: document.querySelector('#tr-sicher').textContent,
    go: document.querySelector('#tr-go').textContent, gems: document.querySelectorAll('#tr-gems button[data-gem]').length, kt: document.querySelectorAll('#tr-kt button').length,
    amp: document.querySelectorAll('#tr-gems .amp.rot').length, text: document.body.innerText }`);
  await click('#tr-gemsel');
  assert.equal(r.total, '55'); assert.equal(r.sicher, '0');
  assert.match(r.go, /Heute üben/); assert.match(r.go, /10 Fragen/);
  assert.equal(r.kt, 4, 'Kantone ZH, SZ, SG, ZG'); assert.equal(r.gems, 161, '«Alle Gemeinden» + 160 Gemeinden des Kantons Zürich'); assert.ok(r.amp >= 9);
  assert.match(r.text, /kein Navi/); assert.match(r.text, /OpenStreetMap/); assert.match(r.text, /swisstopo/);
  assert.match(r.text, /Alle Ziele mit Namen/);
  await sleep(1500);
  const nm = await names();
  assert.ok(nm.length >= 3, 'Namen auf der Startkarte: ' + nm.length);
  assert.equal(overlaps(nm), 0, 'Namen überdecken sich nicht');
  assert.ok(nm.every((n) => n.h >= 20), 'Namen gross genug');
  assert.deepEqual(await small(), []);
  await shot('01-start', 300);
  await ev(`document.querySelector('#tr-start').scrollTo(0, 9999)`); await shot('01b-start-gemeinden', 300); await ev(`document.querySelector('#tr-start').scrollTo(0, 0)`);
});

await step('Heute üben (Orte, leicht): 10 Fragen, zuerst «Wo liegt X?», Punkte und Gemeindenamen sichtbar', async () => {
  await click('#tr-level button[data-level="leicht"]');
  await click('#tr-go');
  await waitFor('document.body.dataset.view === "play"');
  await tiles();
  const r = await ev(`return { n: __training.sess.queue.length, type: __training.cur.type, q: document.querySelector('#tr-q-text').textContent, l: __training.layers(), gl: __training.gemLabels(), count: document.querySelector('#tr-count').textContent }`);
  assert.equal(r.n, 10); assert.equal(r.type, 'wo'); assert.match(r.q, /^Wo liegt /); assert.equal(r.count, '1/10');
  assert.equal(r.l.points, 55); assert.ok(r.l.base.includes('zh') && r.l.baseOn, 'Gemeindegrenzen gebaut'); assert.equal(r.l.osm, true);
  assert.deepEqual(HORGEN9.filter((n) => !(r.gl || []).some((g) => g.startsWith(n))), [], 'Die 9 Gemeinden des Bezirks Horgen sind beim Üben mit Namen sichtbar');
  assert.equal(await ev(`return __training.labelCount()`), 0, 'Während der Frage keine Zielnamen');
  assert.deepEqual(await small(), []);
  await shot('02-frage-wo-leicht');
});

await step('Falsch getippt: roter Ring am getippten Punkt, grüner am richtigen, Name und Distanz in Metern; Stufe 0, in 2 Min wieder fällig', async () => {
  const other = await ev(`const it = __training.cur.it; const o = __training.items.orte.find((x) => x.gem !== it.gem); return { lat: o.p.lat, lng: o.p.lng, key: o.key, name: o.p.name }`);
  await tapMap(other.lat, other.lng);
  await waitFor('document.querySelector(".tr-fb")');
  const f = await fb();
  assert.equal(f.ok, false); assert.match(f.text, /(\d+ m|\d+\.\d+ km) daneben/); assert.ok(f.text.includes(other.name), f.text);
  assert.match(f.text, /in 2 Min/);
  const e = await ev(`const k = __training.cur.it.key; return __training.st.rep[k]`);
  assert.equal(e.box, 0); assert.ok(Math.abs(e.due - Date.now() - 120000) < 10000);
  assert.ok((await ev(`return __training.layers().fx`)) >= 3);
  const nm3 = await names();
  const askName = await ev(`return __training.cur.it.p.name.replace(/\\s*\\(Bahnhof\\)/, ' Bhf')`);
  assert.ok(nm3.some((n) => /ask/.test(n.cls) && n.t === askName), 'Name des gefragten Ziels nach der Antwort: ' + askName);
  assert.ok(nm3.some((n) => /wrong/.test(n.cls)), 'Name des falsch getippten Ziels');
  assert.ok(nm3.length >= 3, 'auch Nachbarn: ' + nm3.length);
  assert.equal(overlaps(nm3), 0);
  await tiles();
  await shot('03-falsch-mit-distanz');
});

await step('Richtig getippt (echter Fingertipp auf den Punkt): grün, nächste Stufe', async () => {
  await click('.tr-next');
  assert.equal(await ev(`return __training.labelCount()`), 0, 'Vor der nächsten Frage sind die Namen wieder weg');
  const it = await ev(`const it = __training.cur.it; return { lat: it.p.lat, lng: it.p.lng, key: it.key, type: __training.cur.type }`);
  assert.equal(it.type, 'wo');
  await tapMap(it.lat, it.lng);
  await waitFor('document.querySelector(".tr-fb")');
  const f = await fb(); assert.equal(f.ok, true, f.text);
  assert.equal(await ev(`return __training.st.rep[${JSON.stringify(it.key)}].box`), 1);
  assert.ok((await names()).some((n) => /ask/.test(n.cls)));
  await shot('04-richtig', 900);
});

const ort3 = await ev(`return __training.items.orte.find((o) => o.types.length === 3 && o.gem === 'thalwil' || o.types.length === 3).key`);

await step('«Welcher Ort ist markiert?»: 4 Antworten, wenn möglich aus derselben Gemeinde', async () => {
  await ev(`__training.setQueue([${JSON.stringify(ort3)}], { ${JSON.stringify(ort3)}: 'welcher' })`);
  await tiles();
  const r = await ev(`const it = __training.cur.it; const opts = [...document.querySelectorAll('.tr-opts button')].map((b) => b.dataset.id);
    return { q: document.querySelector('#tr-q-text').textContent, n: opts.length, same: opts.filter((k) => __training.items.orte.find((o) => o.key === k).gem === it.gem).length, fx: __training.layers().fx }`);
  assert.match(r.q, /Welcher Ort ist markiert/); assert.equal(r.n, 4);
  assert.equal(await ev(`return __training.layers().sat`), true, 'Welcher Ort: Luftbild, damit kein Name verraet'); assert.ok(r.same >= 3, JSON.stringify(r)); assert.ok(r.fx >= 2);
  assert.equal(await ev(`return __training.labelCount()`), 0);
  assert.deepEqual(await small(), []);
  await shot('05-frage-welcher-ort');
  await click('.tr-opts button[data-id=' + JSON.stringify(JSON.stringify(ort3)).slice(1, -1).replace(/\\"/g, '"') + ']');
  const f = await fb(); assert.equal(f.ok, true);
  assert.equal(await ev(`return __training.layers().osm`), true, 'nach der Antwort wieder Karte mit Namen');
  assert.ok((await names()).some((n) => /ask/.test(n.cls)), 'Name nach der Antwort');
  await shot('05b-welcher-ort-richtig', 1200);
});

await step('«In welcher Gemeinde liegt X?»: 4 Gemeinden, nach falscher Antwort wird die richtige Gemeinde grün', async () => {
  await ev(`__training.setQueue([${JSON.stringify(ort3)}], { ${JSON.stringify(ort3)}: 'gemeinde' })`);
  await tiles();
  const r = await ev(`return { q: document.querySelector('#tr-q-text').textContent, n: document.querySelectorAll('.tr-opts button').length }`);
  assert.match(r.q, /In welcher Gemeinde liegt/); assert.equal(r.n, 4);
  assert.equal(await ev(`return __training.labelCount()`), 0);
  assert.ok(await ev(`return __training.layers().fx >= 2`), 'markierter Punkt');
  await shot('06-frage-gemeinde');
  await ev(`const it = __training.cur.it; [...document.querySelectorAll('.tr-opts button')].find((b) => b.dataset.id !== it.gem).click()`);
  const f = await fb(); assert.equal(f.ok, false); assert.match(f.text, /liegt in/);
  await shot('06b-gemeinde-falsch', 600);
});

for (const [lv, nr] of [['leicht', '07'], ['mittel', '08'], ['schwer', '09']]) {
  await step(`Stufe ${lv}: ${lv === 'leicht' ? 'Umrisse farbig mit Namen' : lv === 'mittel' ? 'nur Umrisse, keine Namen, Luftbild ohne Beschriftung' : 'keine Umrisse, Punkte grau, nur Luftbild'}`, async () => {
    await ev(`__training.showStart()`);
    await click(`#tr-level button[data-level="${lv}"]`);
    const okey = await ev(`return __training.items.orte[5].key`);
    await ev(`__training.setQueue([${JSON.stringify(okey)}], { ${JSON.stringify(okey)}: 'wo' })`);
    await tiles();
    const z = await ev(`await new Promise((r) => setTimeout(r, 300)); return __training.map.getZoom()`);
    assert.ok(z >= 11, 'Zoom ' + z);
    const r = await ev(`return { l: __training.layers(), lbl: document.querySelectorAll('.tr-lbl:not(.gem):not(.ort)').length, gl: __training.gemLabels(), stored: JSON.parse(localStorage.getItem('taxi-lernkarte-training-v1')).level,
      grey: [...document.querySelectorAll('.leaflet-overlay-pane path')].filter((p) => p.getAttribute('fill') === '#9e9e9e').length, sat: document.querySelector('#tr-sat').disabled }`);
    assert.equal(r.stored, lv);
    assert.deepEqual(HORGEN9.filter((n) => !r.gl.some((g) => g.startsWith(n))), [], 'Gemeindenamen (die 9 von Horgen) in jeder Stufe');
    if (lv === 'leicht') { assert.equal(r.lbl, 0, 'keine Zielnamen waehrend der Frage'); assert.equal(r.l.osm, true); }
    if (lv === 'mittel') { assert.equal(r.lbl, 0); assert.equal(r.l.sat, true); assert.equal(r.l.osm, false); }
    if (lv === 'schwer') { assert.equal(r.lbl, 0); assert.equal(r.l.sat, true); assert.equal(r.l.osm, false); assert.equal(r.grey, 55); assert.equal(r.sat, true); }
    await shot(`${nr}-stufe-${lv}`, 1500);
  });
}

await step('Satellit-Knopf (leicht, Übersicht): wechselt auf Luftbild © swisstopo und zurück, eigener Speicher', async () => {
  // Seit dem Fokus-Modus ist der Luftbild-Knopf waehrend einer Uebungsrunde ausgeblendet -> Test auf der Uebersicht.
  await ev(`__training.showStart()`); await click('#tr-level button[data-level="leicht"]');
  await click('#tr-sat');
  let r = await ev(`return { l: __training.layers(), attr: document.querySelector('.leaflet-control-attribution').textContent }`);
  assert.equal(r.l.sat, true); assert.match(r.attr, /swisstopo/);
  await click('#tr-sat');
  r = await ev(`return { l: __training.layers(), attr: document.querySelector('.leaflet-control-attribution').textContent }`);
  assert.equal(r.l.osm, true); assert.match(r.attr, /OpenStreetMap/);
});

await step('«Zeig mir die Strasse X»: Tipp auf die Strasse ist richtig, daneben zeigt Distanz', async () => {
  const s = await ev(`const it = __training.items.strassen.find((x) => x.s.id === 'str-waedenswil-seestrasse') || __training.items.strassen[0]; return it.key`);
  await ev(`__training.setQueue([${JSON.stringify(s)}, ${JSON.stringify(s)}])`);
  await tiles();
  assert.match(await ev(`return document.querySelector('#tr-q-text').textContent`), /^Zeig mir/);
  const zs = await ev(`return __training.map.getZoom()`);
  assert.ok(zs >= 12, 'Strassen-Frage zoomt auf die Gemeinde: Zoom ' + zs);
  assert.equal(await ev(`return __training.labelCount()`), 0);
  await shot('10-frage-strasse');
  const pt = await ev(`const id = __training.cur.it.s.id; const g = ${'await fetch("data/horgen-geo.json?v=19").then((r) => r.json())'}; const c = g.ketten[id]; const l = c.sort((a, b) => b.length - a.length)[0]; return l[Math.floor(l.length / 2)]`);
  await tapMap(pt[0], pt[1]);
  let f = await fb(); assert.equal(f.ok, true, f.text);
  await shot('10b-strasse-richtig', 600);
  await click('.tr-next');
  await ev(`__training.tapLatLng(${pt[0]} + 0.01, ${pt[1]} + 0.01)`);
  f = await fb(); assert.equal(f.ok, false); assert.match(f.text, /daneben/);
});

await step('«Über welche Strasse von A nach B?»: 4 Antworten, danach Strasse auf der Karte', async () => {
  const c = await ev(`return __training.items.con[0].key`);
  await ev(`__training.setQueue([${JSON.stringify(c)}])`);
  await tiles();
  const r = await ev(`return { q: document.querySelector('#tr-q-text').textContent, n: document.querySelectorAll('.tr-opts button').length }`);
  assert.match(r.q, /über welche Strasse/); assert.equal(r.n, 4);
  await ev(`[...document.querySelectorAll('.tr-opts button')].find((b) => __training.cur.it.c.antwort.includes(b.dataset.id)).click()`);
  const f = await fb(); assert.equal(f.ok, true);
  assert.ok(await ev(`return __training.layers().fx > 0`));
  await shot('11-verbindung-richtig', 1200);
});

await step('Hausnummer «Wo liegt Seestrasse 120?»: Tipp 100 m genau, sonst Distanz und Nummernbereich', async () => {
  const h = await ev(`return (__training.items.haus.find((x) => x.s.name === 'Seestrasse' && x.gem === 'waedenswil') || __training.items.haus[0]).key`);
  await ev(`__training.setQueue([${JSON.stringify(h)}, ${JSON.stringify(h)}])`);
  await tiles();
  assert.match(await ev(`return document.querySelector('#tr-q-text').textContent`), /^Wo liegt .+ \d+/);
  const zh = await ev(`return __training.map.getZoom()`);
  assert.ok(zh >= 12.5, 'Hausnummer-Frage zoomt auf die Strasse: Zoom ' + zh);
  const short = await ev(`const g = await fetch('data/horgen-geo.json?v=19').then((r) => r.json()); const it = __training.items.haus.map((h) => ({ h, n: g.ketten[h.s.id].flat() })).filter((x) => x.n.length > 3).sort((a, b) => Math.abs(a.n[0][0] - a.n[a.n.length - 1][0]) - Math.abs(b.n[0][0] - b.n[b.n.length - 1][0]))[0]; return it.h.key`);
  await ev(`__training.setQueue([${JSON.stringify(short)}])`); await sleep(500);
  const zh2 = await ev(`return __training.map.getZoom()`);
  assert.ok(zh2 > zh, 'kurze Strasse: näher herangezoomt (' + zh2 + ' > ' + zh + ')');
  await ev(`__training.setQueue([${JSON.stringify(h)}, ${JSON.stringify(h)}])`); await tiles();
  assert.ok(await ev(`return __training.layers().fx >= 1`), 'Strasse als blaue Linie');
  await shot('12-frage-hausnummer');
  const hh = await ev(`return __training.cur.it.h`);
  await tapMap(hh.la + 0.004, hh.lo + 0.004);
  let f = await fb(); assert.equal(f.ok, false); assert.match(f.text, /daneben/); assert.match(f.text, /Nummern auf dieser Strasse/);
  await tiles();
  await shot('12b-hausnummer-falsch', 1200);
  await click('.tr-next');
  await ev(`__training.tapLatLng(${hh.la}, ${hh.lo} + 0.0004)`);
  f = await fb(); assert.equal(f.ok, true, f.text);
});

await step('Ende einer Runde: «Geschafft», Fehler nochmals, Nochmals 10, Zur Übersicht', async () => {
  await click('.tr-next');
  const r = await ev(`return { q: document.querySelector('#tr-q-text').textContent, btns: [...document.querySelectorAll('.tr-done button')].map((b) => b.textContent) }`);
  assert.match(r.q, /Geschafft: 1 von 2 richtig/);
  assert.ok(r.btns.some((t) => /Fehler nochmals \(1\)/.test(t)) && r.btns.some((t) => /Nochmals 10/.test(t)) && r.btns.some((t) => /Übersicht/.test(t)), JSON.stringify(r.btns));
  assert.deepEqual(await small(), []);
  assert.ok((await ev(`return __training.labelCount()`)) >= 1, 'Ende der Runde: Namen wieder da');
  await shot('13-geschafft', 800);
  await click('.tr-done button:last-child');
  assert.equal(await ev(`return document.body.dataset.view`), 'start');
  await shot('14-start-mit-fortschritt', 300);
});

await step('Startkarte = Lernkarte: 55 Punkte, immer leicht, Namen; Antippen zeigt Name, Gemeinde, Typ; Gemeinde mit Lupe zeigt alle ihre Namen; Karte gross', async () => {
  await click('#tr-level button[data-level="schwer"]');
  await ev(`__training.showStart()`);
  await tiles(); await sleep(800);
  const r = await ev(`return { ...__training.layers(), n: __training.labelCount() }`);
  assert.equal(r.points, 55); assert.ok(r.base.includes('zh')); assert.equal(r.osm, true); assert.ok(r.n >= 3, 'Startkarte Namen: ' + JSON.stringify(r));
  const o = await ev(`const o = __training.items.orte.find((x) => x.p.name.includes('Thalwil')) || __training.items.orte[0]; return { lat: o.p.lat, lng: o.p.lng, name: o.p.name }`);
  await tapMap(o.lat, o.lng);
  await waitFor('document.querySelector(".leaflet-popup-content")');
  const t = await ev(`return document.querySelector('.leaflet-popup-content').textContent`);
  assert.ok(t.includes(o.name), t); assert.match(t, /Thalwil/);
  // Gemeinde Thalwil waehlen: Karte zoomt, alle 5 Ziele mit Namen, andere Gemeinden abgedunkelt
  await click('#tr-gemsel'); await sleep(300); await click('#tr-gems button[data-gem="thalwil"]'); await tiles(); await sleep(1200);
  const nm = await names();
  assert.ok(nm.length >= 3, 'Thalwil: Namen ' + nm.length); assert.equal(overlaps(nm), 0);
  await shot('19-start-gemeinde-thalwil', 600);
  await click('#tr-gemsel'); await sleep(300); await click('#tr-gems button[data-gem=""]'); await sleep(600);
  await click('#tr-big'); await sleep(500);
  assert.equal(await ev(`return getComputedStyle(document.querySelector('#tr-start')).display`), 'none');
  await shot('20-start-karte-gross', 800);
  await click('#tr-big');
  await shot('15-lernkarte', 400);
});

await step('Querformat (915×412): Frage und Antworten links, Karte rechts, Knöpfe mindestens 48 px', async () => {
  await viewport(915, 412, 2);
  await click('#tr-level button[data-level="leicht"]');
  const okey = await ev(`return __training.items.orte[10].key`);
  await ev(`__training.setQueue([${JSON.stringify(okey)}, ${JSON.stringify(ort3)}], { ${JSON.stringify(okey)}: 'wo', ${JSON.stringify(ort3)}: 'welcher' })`);
  await tiles();
  const r = await ev(`const m = document.querySelector('#tr-mapwrap').getBoundingClientRect(); const q = document.querySelector('#tr-q').getBoundingClientRect(); return { mw: m.width, mh: m.height, ml: m.left, qr: q.right }`);
  assert.ok(r.mw > 915 * 0.5 && r.mh > 300 && r.ml >= r.qr - 1, JSON.stringify(r));
  assert.deepEqual(await small(), []);
  await shot('16-quer-frage-wo');
  await ev(`__training.tapLatLng(47.25, 8.6)`); await click('.tr-next');
  assert.deepEqual(await small(), []);
  await shot('17-quer-welcher-ort');
  await ev(`__training.showStart()`); await sleep(800);
  const q = await ev(`const m = document.querySelector('#tr-mapwrap').getBoundingClientRect(); const s = document.querySelector('#tr-start').getBoundingClientRect(); return { ml: m.left, mw: m.width, sr: s.right }`);
  assert.ok(q.ml >= q.sr - 1 && q.mw > 915 * 0.5, 'Querformat Start: Karte rechts ' + JSON.stringify(q));
  assert.deepEqual(await small(), []);
  await shot('18-quer-start', 300);
  await viewport(412, 915, 2);
});

await step('Hochformat: Karte hat den grössten Teil des Bildschirms, Lernstand der Haupt-App unberührt', async () => {
  await ev(`__training.setQueue([__training.items.orte[3].key], { [__training.items.orte[3].key]: 'wo' })`);
  const r = await ev(`const m = document.querySelector('#tr-mapwrap').getBoundingClientRect(); return { mh: m.height, main: localStorage.getItem('taxi-lernkarte-v1'), keys: Object.keys(localStorage) }`);
  assert.ok(r.mh > 915 * 0.6, 'Kartenhöhe ' + r.mh);
  assert.equal(r.main, null); assert.deepEqual(r.keys, ['taxi-lernkarte-training-v1']);
  assert.deepEqual(errors.filter((e) => !/wmts\.geo\.admin|tile/.test(e)), []);
});

await step('Fokus: waehrend der Uebungsrunde Kopfzeile und Karten-Knoepfe weg, nur Frage, Antworten, «Weiter» und «✕ Ende» (mind. 48 px); am Ende wieder normal', async () => {
  await viewport(412, 915, 2);
  const info = () => ev(`const vis = (s) => { const e = document.querySelector(s); if (!e || e.hidden) return false; const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0; };
    const x = document.querySelector('#tr-exit').getBoundingClientRect();
    return { fokus: document.body.dataset.fokus, bar: vis('#tr-bar'), sat: vis('#tr-sat'), fit: vis('#tr-fit'), zoom: vis('#tr-map .leaflet-control-zoom'), exit: vis('#tr-exit'),
      exitSize: [Math.round(x.width), Math.round(x.height)], q: vis('#tr-q'), mapH: Math.round(document.querySelector('#tr-map').getBoundingClientRect().height),
      opts: [...document.querySelectorAll('#tr-ans .tr-opts button')].map((b) => Math.round(b.getBoundingClientRect().height)) };`);
  await ev(`__training.showStart()`); await sleep(500);
  let r = await info(); assert.equal(r.fokus, '0'); assert.ok(r.bar && !r.exit, 'Start: Kopfzeile da, kein Fokus-Ende ' + JSON.stringify(r));
  const ks = await ev(`return __training.items.orte.slice(0, 3).map((o) => o.key)`);
  await ev(`const ks = ${JSON.stringify(ks)}; __training.setQueue(ks, Object.fromEntries(ks.map((k) => [k, 'welcher'])))`); await sleep(800);
  r = await info();
  assert.equal(r.fokus, '1', JSON.stringify(r));
  assert.ok(!r.bar && !r.sat && !r.fit && !r.zoom, 'Fokus: Kopfzeile und Karten-Knoepfe ausgeblendet ' + JSON.stringify(r));
  assert.ok(r.exit && r.q, 'Fokus: Frage und «✕ Ende» sichtbar ' + JSON.stringify(r));
  assert.ok(r.exitSize[0] >= 48 && r.exitSize[1] >= 48, 'Ende-Knopf mind. 48 px ' + r.exitSize);
  assert.ok(r.opts.length === 4 && r.opts.every((h) => h >= 48), 'Antworten mind. 48 px ' + r.opts);
  assert.ok(r.mapH > 680, 'Fokus: Karte groesser (vorher ca. 652 px): ' + r.mapH);
  await shot('15-fokus-frage', 800);
  // Antworten und «Weiter» bleiben sichtbar
  await ev(`document.querySelector('#tr-ans .tr-opts button').click()`); await sleep(400);
  assert.ok(await ev(`const n = document.querySelector('#tr-ans .tr-next'); return !!n && n.getBoundingClientRect().height >= 48`), 'Weiter sichtbar');
  await shot('16-fokus-antwort', 800);
  // «✕ Ende» fuehrt zur Uebersicht, alles wieder normal
  await click('#tr-exit'); await sleep(600);
  r = await info();
  assert.equal(await ev(`return document.body.dataset.view`), 'start');
  assert.ok(r.fokus === '0' && r.bar && !r.exit && r.sat && r.zoom, 'Nach Ende wieder normal ' + JSON.stringify(r));
  // Rundenende («Geschafft») ebenfalls normal
  await ev(`const ks = ${JSON.stringify(ks.slice(0, 1))}; __training.setQueue(ks, { [ks[0]]: 'welcher' })`); await sleep(500);
  await ev(`document.querySelector('#tr-ans .tr-opts button').click()`); await sleep(300);
  await ev(`document.querySelector('#tr-ans .tr-next').click()`); await sleep(600);
  r = await info();
  assert.match(await ev(`return document.querySelector('#tr-q-text').textContent`), /Geschafft/);
  assert.ok(r.fokus === '0' && r.bar && !r.exit, 'Rundenende: Kopfzeile wieder da ' + JSON.stringify(r));
  await shot('17-fokus-ende-normal', 800);
});

const failed = b.finish(SHOTS + '/ergebnis.txt');
process.exit(failed ? 1 : 0);
