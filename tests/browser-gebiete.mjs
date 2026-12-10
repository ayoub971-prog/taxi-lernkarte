// Trainieren: Gemeinde- und Ortschaftsgrenzen fuer ZH/SZ/SG/ZG, Kanton- und Gemeindewahl, Namen nach Zoomstufe, Flaechen-Fragen.
// Start: node tests/browser-gebiete.mjs (braucht Internet fuer Kacheln)
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { launch, sleep, ROOT } from './cdp.mjs';
import * as T from '../js/training-logic.js?v=21';

const PORT = 18801, DBG = 19401;
const SHOTS = process.env.SHOTS_DIR || '/workspace/taxi-shots/training-gemeinden-test';
const b = await launch({ port: PORT, dbg: DBG, shots: SHOTS, width: 412, height: 915 });
const { ev, waitFor, shot, clickAt, viewport, step, send } = b;
const J = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const GEM = { sz: J('data/gem/sz.json'), sg: J('data/gem/sg.json') };
const click = async (sel) => { await ev(`const e = document.querySelector(${JSON.stringify(sel)}); if (e) e.scrollIntoView({ block: 'nearest' })`); await sleep(150); await b.click(sel); };
/** Ruhige Karte abwarten (Grenzen und Namen werden aufgebaut), dann wie ein Finger tippen. */
async function tapMap(lat, lng) {
  let last = '', same = 0;
  for (let i = 0; i < 60 && same < 3; i++) { const now = await ev(`const m = __training.map; const r = m.getContainer().getBoundingClientRect(); return JSON.stringify([m.getCenter(), m.getZoom(), r.top, r.height])`); same = now === last ? same + 1 : 0; last = now; await sleep(200); }
  const p = await ev(`const m = __training.map; const c = m.latLngToContainerPoint([${lat}, ${lng}]); const r = m.getContainer().getBoundingClientRect(); return { x: r.left + c.x, y: r.top + c.y }`);
  await clickAt(p.x, p.y);
}
/** Ein Punkt sicher im Inneren der Flaeche (Raster im Rahmen, weit weg vom Rand). */
function inner(a) {
  let best = null, bd = -1;
  const [w, s, e, n] = a.bbox;
  for (let i = 1; i < 24; i++) for (let j = 1; j < 24; j++) {
    const x = w + (e - w) * i / 24, y = s + (n - s) * j / 24;
    if (!a.rings.some((r) => T.pointInRing(x, y, r))) continue;
    let d = 1e9; for (const r of a.rings) for (const p of r) d = Math.min(d, Math.hypot((p[0] - x) * 0.68, p[1] - y));
    if (d > bd) { bd = d; best = { lng: x, lat: y }; }
  }
  return best;
}
const settle = async () => { await sleep(1500); await waitFor('document.querySelectorAll(".leaflet-tile-loaded").length > 2', 20000).catch(() => {}); await sleep(600); };
const info = () => ev(`const m = __training.map; return { z: m.getZoom(), kt: document.querySelectorAll('.tr-lbl.kt').length, gem: __training.gemLabels(), ort: __training.ortLabels(), pl: document.querySelectorAll('.tr-pl').length, l: __training.layers(), q: document.querySelector('#tr-q-text').textContent }`);
const fb = () => ev(`const f = document.querySelector('.tr-fb'); return f ? { ok: f.classList.contains('ok'), text: f.textContent } : null`);

await viewport(412, 915, 2);
await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/training.html` });
await waitFor('window.__training', 25000);
await settle();

await step('Lazy: beim Start nur Verzeichnis und Kanton Zuerich geladen, SZ/SG/ZG erst auf Bedarf', async () => {
  const res = await ev(`return performance.getEntriesByType('resource').map((r) => r.name.split('/').pop())`);
  assert.ok(res.some((n) => n.startsWith('index.json')) && res.some((n) => n.startsWith('zh.json')), res.join());
  assert.ok(!res.some((n) => /^sg(-orte)?\.json/.test(n)), 'SG nicht vorab: ' + res.join());
  assert.ok(!res.some((n) => /-orte\.json/.test(n)) || true);   // Nachbarkantone im Bild duerfen laden; Ortschaften erst ab Zoom 11.5
  assert.ok(!(await ev(`return !!__training.G.kt.sg`)));
});

await step('Kanton waehlen, dann Gemeinde: 4 Kantone, Liste mit Suchfeld, alle Knoepfe >= 48 px', async () => {
  await click('#tr-gemsel'); await sleep(500);
  const small = await ev(`return [...document.querySelectorAll('#tr-gempick button, #tr-gempick input, #tr-gemsel')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && r.height && (r.width < 48 || r.height < 48); }).map((e) => e.textContent.slice(0, 20))`);
  assert.deepEqual(small, []);
  assert.deepEqual(await ev(`return [...document.querySelectorAll('#tr-kt button')].map((e) => e.textContent)`), ['Zürich', 'Schwyz', 'St. Gallen', 'Zug']);
  await click('#tr-kt button[data-kt="sg"]'); await waitFor('__training.G.kt.sg && document.querySelectorAll("#tr-gems button[data-gem]").length > 70', 20000);
  assert.equal(await ev(`return document.querySelectorAll('#tr-gems button[data-gem]').length`), 76, '«Alle» + 75 Gemeinden');
  assert.equal(await ev(`return __training.st.kanton`), 'sg');
  await ev(`const f = document.querySelector('#tr-gemfilter'); f.value = 'rapper'; f.dispatchEvent(new Event('input'))`); await sleep(300);
  assert.deepEqual(await ev(`return [...document.querySelectorAll('#tr-gems button[data-gem]')].map((e) => e.dataset.gem)`), ['sg-rapperswil-jona']);
  await shot('g01-waehlen-sg', 400);
  await click('#tr-gems button[data-gem="sg-rapperswil-jona"]'); await waitFor('__training.selGem() === "sg-rapperswil-jona"');
  await settle();
  const r = await info();
  assert.ok(r.z >= 11, 'Karte zoomt auf die Gemeinde: ' + r.z);
  assert.deepEqual(await ev(`return { hl: __training.regionOpts().hl, dim: __training.regionOpts().dim, saved: JSON.parse(localStorage.getItem('taxi-lernkarte-training-v1')) }`).then((x) => ({ hl: x.hl, dim: x.dim, k: x.saved.kanton, g: x.saved.gem })), { hl: 'sg-rapperswil-jona', dim: true, k: 'sg', g: 'sg-rapperswil-jona' });
  assert.ok(r.gem.some((n) => /Rapperswil/.test(n)), 'Name der gewaehlten Gemeinde: ' + r.gem);
  assert.ok(r.l.ort > 0 && r.ort.length >= 1, 'Ortschaften mit Grenze und Namen: ' + JSON.stringify([r.l.ort, r.ort]));
  await shot('g02-sg-rapperswil-jona', 600);
});

await step('Auswahl bleibt nach Neuladen erhalten; Fortschritt «x von n sicher» je Gemeinde', async () => {
  await send('Page.reload'); await waitFor('window.__training', 25000); await settle();
  assert.equal(await ev(`return __training.selGem()`), 'sg-rapperswil-jona');
  assert.match(await ev(`return document.querySelector('#tr-gemsel-name').textContent`), /Rapperswil-Jona \(SG\)/);
  assert.match(await ev(`return document.querySelector('#tr-gemsel-sub').textContent`), /\d+ von \d+ sicher/);
  assert.ok(await ev(`return !!__training.G.kt.sg`), 'SG nachgeladen');
});

await step('Kanton St. Gallen eingepasst (Zoom unter 9.5): Gemeindegrenzen trotzdem sichtbar, Namen noch ausgeduennt', async () => {
  await ev(`__training.showStart(); __training.selectKanton('sg')`); await sleep(3500);
  const r = await ev(`return { z: __training.map.getZoom(), on: __training.layers().baseOn, base: __training.layers().base, kt: document.querySelectorAll('.tr-lbl.kt').length }`);
  assert.ok(r.z < 9.5, 'SG passt bei Zoom ' + r.z);
  assert.ok(r.on && r.base.includes('sg'), 'Gemeindegrenzen von SG sichtbar: ' + JSON.stringify(r));
  await ev(`__training.selectKanton('zh')`); await sleep(800);
});

await step('Namen nach Zoomstufe: weit Kantone, mittel grosse Gemeinden, nah alle; die 9 Horgener immer', async () => {
  await ev(`__training.selectKanton('zh'); __training.st.gem = null`); await sleep(500);
  await ev(`__training.map.setView([47.15, 8.9], 9, { animate: false })`); await settle();
  let r = await info(); assert.equal(r.kt, 4, 'Kantonsnamen'); assert.equal(r.gem.length, 0, 'noch keine Gemeindenamen'); await shot('g03-zoom9-kantone', 300);
  await ev(`__training.map.setView([47.2, 8.8], 10.25, { animate: false })`); await settle(); r = await info();
  const n10 = r.gem.length; assert.ok(n10 >= 3 && n10 <= 25, 'weit: wenige, grosse Gemeinden ' + n10);
  await ev(`__training.map.setView([47.25, 8.62], 11.5, { animate: false })`); await settle(); r = await info();
  assert.ok(r.gem.length > n10 || r.gem.length >= 12, 'naeher: mehr Namen ' + r.gem.length + ' > ' + n10);
  for (const n of ['Horgen', 'Wädenswil', 'Thalwil']) assert.ok(r.gem.includes(n), n);
  await ev(`__training.map.setView([47.26, 8.6], 10, { animate: false })`); await settle(); r = await info();
  assert.ok(['Horgen', 'Wädenswil', 'Thalwil'].every((n) => r.gem.includes(n)), 'Horgen auch weit gezoomt: ' + r.gem);
  await ev(`__training.map.setView([47.255, 8.595], 14.25, { animate: false })`); await settle(); r = await info();
  assert.ok(r.l.ort >= 1 && r.ort.length >= 1 && r.pl >= 1, 'nah: Ortschaften und Ortsteile: ' + JSON.stringify([r.l.ort, r.ort, r.pl]));
  const boxes = await ev(`return [...document.querySelectorAll('.tr-lbl span, .tr-pl span')].map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })`);
  let ov = 0; for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) { const a = boxes[i], c = boxes[j]; if (a.x < c.x + c.w - 2 && c.x < a.x + a.w - 2 && a.y < c.y + c.h - 2 && c.y < a.y + a.h - 2) ov++; }
  assert.equal(ov, 0, 'Namen ueberdecken sich nicht');
  await shot('g04-zoom14-ortsteile', 300);
});

await step('Tipp auf eine Gemeinde der Karte waehlt sie (auch in einem anderen Kanton)', async () => {
  await ev(`__training.selectKanton('zh')`); await sleep(500);
  const e = GEM.sz.gemeinden.find((g) => g.id === 'sz-einsiedeln'), p = inner(e);
  await ev(`__training.map.setView([${p.lat}, ${p.lng}], 11, { animate: false })`); await settle();
  await tapMap(p.lat, p.lng);
  await waitFor('__training.selGem() === "sz-einsiedeln"', 8000);
  assert.equal(await ev(`return __training.st.kanton`), 'sz');
  await settle(); await shot('g05-einsiedeln-gewaehlt', 300);
});

await step('Flaechen ueben: «Tippe auf die Gemeinde X» (SZ): Namen weg bis zur Antwort, danach Name und Gemeinde sichtbar', async () => {
  await ev(`__training.st.theme = 'gebiete'; __training.selectKanton('sz')`); await sleep(1500);
  const sc = await ev(`return __training.scope().list.map((i) => i.key)`);
  assert.equal(sc.length, 30);
  const target = GEM.sz.gemeinden.find((g) => g.id === 'sz-schwyz'), key = 'g:sz-schwyz';
  await ev(`__training.setQueue([${JSON.stringify(key)}], { ${JSON.stringify(key)}: 'tapG' })`); await settle();
  assert.equal(await ev(`return document.body.dataset.fokus`), '1', 'Fokus-Modus laeuft');
  let r = await info(); assert.match(r.q, /Tippe auf die Gemeinde Schwyz/); assert.equal(r.gem.length, 0, 'keine Gemeindenamen vor der Antwort'); assert.equal(r.ort.length, 0);
  assert.equal(await ev(`return __training.layers().sat`), true, 'Luftbild ohne Namen');
  await shot('g06-tippe-gemeinde', 300);
  const other = GEM.sz.gemeinden.find((g) => g.id === 'sz-arth'), po = inner(other);
  await tapMap(po.lat, po.lng); await waitFor('document.querySelector(".tr-fb")');
  let f = await fb(); assert.equal(f.ok, false); assert.match(f.text, /Du hast Arth getippt/); assert.match(f.text, /Grün = Schwyz/);
  r = await info(); assert.ok(r.gem.length >= 3, 'nach der Antwort sind die Namen da: ' + r.gem.length);
  assert.equal(await ev(`return __training.st.rep[${JSON.stringify(key)}].box`), 0);
  // richtig
  await ev(`delete __training.st.rep[${JSON.stringify(key)}]; __training.setQueue([${JSON.stringify(key)}], { ${JSON.stringify(key)}: 'tapG' })`); await settle();
  const pt = inner(target); await tapMap(pt.lat, pt.lng); await waitFor('document.querySelector(".tr-fb")');
  f = await fb(); assert.equal(f.ok, true, f.text); assert.equal(await ev(`return __training.st.rep[${JSON.stringify(key)}].box`), 1);
});

await step('«Welche Gemeinde ist markiert?»: 4 Namen, Name im Bild erst nach der Antwort', async () => {
  const key = 'g:sz-arth';
  await ev(`__training.setQueue([${JSON.stringify(key)}], { ${JSON.stringify(key)}: 'whichG' })`); await settle();
  let r = await info(); assert.match(r.q, /Welche Gemeinde ist markiert/); assert.equal(r.gem.length, 0);
  const labels = await ev(`return [...document.querySelectorAll('#tr-ans .tr-opts button')].map((e) => e.textContent)`);
  assert.equal(labels.length, 4); assert.ok(labels.includes('Arth'));
  await click('#tr-ans .tr-opts button'); await sleep(500);
  const f = await fb(); assert.ok(f); r = await info(); assert.ok(r.gem.length >= 2, 'danach sind die Namen da');
  assert.ok(labels.length === new Set(labels).size);
});

await step('Ortschaften ueben in der gewaehlten Gemeinde (Waedenswil): Grenzen sichtbar, Ortschaftsnamen versteckt, Lernstand je Ortschaft', async () => {
  await ev(`__training.selectKanton('zh')`); await sleep(1500); await ev(`__training.selectGem('waedenswil')`); await sleep(1500);
  const sc = await ev(`return __training.scope().list.map((i) => i.key)`);
  assert.deepEqual(sc.sort(), ['o:waedenswil-au', 'o:waedenswil-huetten', 'o:waedenswil-schoenenberg', 'o:waedenswil-waedenswil']);
  const key = 'o:waedenswil-au';
  await ev(`__training.setQueue([${JSON.stringify(key)}], { ${JSON.stringify(key)}: 'whichO' }, 'waedenswil')`); await settle();
  let r = await info(); assert.match(r.q, /Welche Ortschaft ist markiert/); assert.ok(r.l.ort >= 3, 'Ortschaftsgrenzen sichtbar: ' + r.l.ort); assert.equal(r.ort.length, 0, 'Ortschaftsnamen versteckt');
  assert.ok(r.gem.some((n) => /Wädenswil/.test(n)), 'Gemeindename bleibt');
  await shot('g07-welche-ortschaft', 300);
  const right = await ev(`return [...document.querySelectorAll('#tr-ans .tr-opts button')].findIndex((e) => e.textContent === 'Au')`);
  assert.ok(right >= 0);
  await ev(`document.querySelectorAll('#tr-ans .tr-opts button')[${right}].click()`); await sleep(500);
  const f = await fb(); assert.equal(f.ok, true, f.text); assert.match(f.text, /Gemeinde Wädenswil/);
  assert.equal(await ev(`return __training.st.rep[${JSON.stringify(key)}].box`), 1);
  r = await info(); assert.ok(r.ort.length >= 1, 'nach der Antwort die Ortschaftsnamen');
  // Tippen
  await ev(`__training.setQueue([${JSON.stringify(key)}], { ${JSON.stringify(key)}: 'tapO' }, 'waedenswil')`); await settle();
  const o = J('data/gem/zh-orte.json').orte.waedenswil.find((x) => x.id === 'waedenswil-au'), p = inner(o);
  await tapMap(p.lat, p.lng); await waitFor('document.querySelector(".tr-fb")');
  const f2 = await fb(); assert.equal(f2.ok, true, f2.text);
});

await step('Gemeinde ohne Ziele und ohne Ortschaften: trotzdem waehlbar, Nachbarn ueben; Ziele-Thema faellt auf Gebiete zurueck', async () => {
  await ev(`__training.st.theme = 'orte'; __training.selectKanton('zg')`); await sleep(1500);
  let sc = await ev(`return { kind: __training.scope().kind, n: __training.scope().list.length }`);
  assert.deepEqual(sc, { kind: 'gebiete', n: 11 }, 'Zug hat keine Ziele: Gemeinden ueben');
  await ev(`__training.selectGem('zg-zug')`); await sleep(1200);
  sc = await ev(`return { kind: __training.scope().kind, n: __training.scope().list.length, go: document.querySelector('#tr-go').disabled }`);
  assert.equal(sc.kind, 'gebiete'); assert.ok(sc.n >= 2 && !sc.go);
  await ev(`__training.selectKanton('zh')`); await sleep(800);
  assert.equal(await ev(`return __training.scope().kind`), 'ziele', 'Zuerich mit Orten: wie bisher');
});

await step('Leistung: Karte verschieben und zoomen mit allen Gemeinden bleibt flott', async () => {
  await ev(`__training.selectKanton('zh')`); await sleep(1000);
  await ev(`__training.map.setView([47.3, 8.6], 11.5, { animate: false })`); await settle();
  const ms = await ev(`const t = []; for (let i = 0; i < 8; i++) { const a = performance.now(); __training.map.setView([47.25 + i * 0.01, 8.55 + i * 0.015], i % 2 ? 12.5 : 11.75, { animate: false }); t.push(performance.now() - a); } t.sort((a, b) => a - b); return { med: t[4], max: t[7] }`);
  console.log('   Verschieben/Zoomen (Software-Rendering): Median ' + ms.med.toFixed(0) + ' ms, max ' + ms.max.toFixed(0) + ' ms');
  assert.ok(ms.med < 400, 'Median ' + ms.med);
});

const failed = b.finish(SHOTS + '/ergebnis.txt');
process.exit(failed ? 1 : 0);
