// Version 17: Bezirk-Horgen-Puzzle (9 Gemeinden) und «Gemeinde → Ortschaften» (zweite Stufe) in puzzle.html.
// Prueft: bestehende Karten unveraendert, Auswahl nur auf Wunsch, ruhige Farben, grosse schwarze Namen auf weissem Schildchen,
// Loesen, Layout (Handy hoch/quer, iPad). Start: node tests/browser-puzzle-horgen.mjs   Screenshots: /workspace/taxi-shots/puzzle-horgen
import assert from 'node:assert/strict';
import path from 'node:path';
import { launch, sleep } from './cdp.mjs';

const PORT = 18788, DBG = 19358;
const SHOTS = process.env.SHOTS_DIR || '/workspace/taxi-shots/puzzle-horgen';
const b = await launch({ port: PORT, dbg: DBG, shots: SHOTS, width: 412, height: 915 });
const { ev, waitFor, shot, click, viewport, step, send, errors, finish } = b;

const CALM = ['#4f7fb8', '#5f9a63', '#c79a3a', '#8a6fb5', '#cc6f78', '#3b9a94'];
const INFO = `function screenScale(el) { let s = 1; for (let n = el; n && n !== document.documentElement; n = n.parentElement) { const t = getComputedStyle(n).transform; if (t && t !== 'none') { const m = t.match(/matrix(?:3d)?\\(([^)]+)\\)/); if (m) { const a = m[1].split(',').map(Number); s *= a.length >= 16 ? Math.hypot(a[0], a[1], a[2]) : Math.hypot(a[0], a[1]); } } } return s; }
  const rgb = (ch) => { const m = String(ch).match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([0-9.]+))?\\)/); return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null; };
  const info = (el) => { const cs = getComputedStyle(el); if (cs.display === 'none') return { hidden: true }; const col = rgb(cs.color), bg = rgb(cs.backgroundColor); const box = el.getBoundingClientRect();
    return { text: el.textContent.trim(), fs: parseFloat(cs.fontSize) * screenScale(el), weight: cs.fontWeight, dark: !!(col && col.r < 50 && col.g < 50 && col.b < 50), badge: !!(bg && bg.r > 230 && bg.g > 230 && bg.b > 230 && bg.a > 0.6), w: box.width, h: box.height }; };`;
const measure = (sel) => ev(`${INFO} return [...document.querySelectorAll(${JSON.stringify(sel)})].map(info);`);
function assertReadable(list, where, names) {
  const vis = (list || []).filter((x) => x && !x.hidden);
  assert.ok(vis.length > 0, 'keine Namen sichtbar (' + where + ')');
  for (const x of vis) {
    assert.ok(x.fs >= 18, 'Schrift zu klein (' + where + '): ' + JSON.stringify(x)); assert.ok(x.dark, 'nicht schwarz (' + where + ')');
    assert.ok(x.badge, 'kein weisses Schildchen (' + where + ')'); assert.ok(+x.weight >= 700, 'nicht fett (' + where + ')');
  }
  if (names) for (const n of names) assert.ok(vis.some((x) => x.text === n), `Name «${n}» fehlt (${where}): ` + vis.map((x) => x.text).join('|'));
}
const pick = (sel, value) => ev(`const s = document.querySelector(${JSON.stringify(sel)}); s.value = ${JSON.stringify(value)}; s.dispatchEvent(new Event('change', { bubbles: true }));`);
const overlap = (a, c, m = 2) => a && c && Math.min(a.r, c.r) - Math.max(a.l, c.l) > m && Math.min(a.b, c.b) - Math.max(a.t, c.t) > m;
const rect = (sel) => ev(`const e = document.querySelector(${JSON.stringify(sel)}); if (!e || e.hidden || getComputedStyle(e).display === 'none') return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height };`);
const mapReady = async (id) => { await waitFor(`__puzzle.mapId === ${JSON.stringify(id)} && document.body.dataset.mode === "map" && __puzzle.regions.length > 0`, 20000); await waitFor('document.querySelectorAll(".leaflet-tile-loaded").length > 3', 20000); await waitFor('document.querySelectorAll(".leaflet-tile-loading").length === 0', 20000).catch(() => {}); await sleep(900); };

async function solve(n) {
  await ev(`document.querySelector('#pz-done').hidden = true; __puzzle.resetProgress()`);
  await click('#pz-start'); await waitFor('__puzzle.mode === "puzzle"', 25000); await waitFor('document.querySelectorAll("#pz-tray .pz-piece .nm").length > 0', 8000); await sleep(300);
  const tray = await measure('#pz-tray .pz-piece .nm');
  assert.equal(tray.length, n);
  return tray;
}
async function placeAll() {
  const order = await ev(`return __puzzle.state.order.slice()`);
  for (const id of order) await ev(`__puzzle.placeCorrect(${JSON.stringify(id)})`);
  await waitFor('!document.querySelector("#pz-done").hidden', 8000);
}

await viewport(412, 915, 3);
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/puzzle.html?nocache=${Date.now()}` });
await waitFor('window.__puzzle', 20000);
await waitFor('window.__puzzle.regions.length >= 8', 15000);
await ev(`localStorage.clear()`);
await ev(`await __puzzle.select('lerngebiet')`); await mapReady('lerngebiet');

await step('Auswahl: bestehende Karten unverändert, «Bezirk Horgen» optional, zweite Stufe nur auf Wunsch', async () => {
  const r = await ev(`const o = [...document.querySelectorAll('#pz-map-select option')].map((x) => [x.value, x.textContent]); return { o, sub: document.querySelector('#pz-sub').hidden, n: __puzzle.regions.length, subOpts: [...document.querySelectorAll('#pz-sub-select option')].map((x) => x.textContent) };`);
  assert.deepEqual(r.o.slice(0, 6).map((x) => x[0]), ['lerngebiet', 'zh', 'zg', 'sg', 'sz', 'ch']);
  assert.deepEqual(r.o.slice(6).map((x) => x[0]), ['horgen', 'group:orte']);
  assert.equal(r.o[6][1], 'Bezirk Horgen'); assert.equal(r.o[7][1], 'Gemeinde → Orte …');
  assert.ok(r.o.slice(6).every((x) => x[1].length <= 18), 'kurze Beschriftung, damit nichts abgeschnitten wird');
  assert.equal(r.sub, true, 'zweite Auswahl erst nach Wunsch'); assert.equal(r.n, 21);
  assert.deepEqual(r.subOpts, ['Wädenswil – 4 Ortschaften', 'Horgen – 5 Ortschaften', 'Richterswil – 2 Ortschaften', 'Thalwil – 2 Ortschaften']);
  const sel = await rect('#pz-map-select'); assert.ok(sel.h >= 48 && sel.r <= 412);
  await shot('01-auswahl-lerngebiet', 400);
});

await step('Bezirk Horgen – Gemeinden: 9 Teile, ruhige Farben, Namen gross/schwarz/weiss, lösbar', async () => {
  await pick('#pz-map-select', 'horgen'); await mapReady('horgen');
  const m = await ev(`return { n: __puzzle.regions.length, names: __puzzle.regions.map((r) => r.short), sub: document.querySelector('#pz-sub').hidden, copy: document.querySelector('#pz-copy').textContent, val: document.querySelector('#pz-map-select').value }`);
  assert.equal(m.n, 9); assert.equal(m.sub, true); assert.equal(m.val, 'horgen'); assert.match(m.copy, /OSM/);
  assertReadable(await measure('.pz-map-label span'), 'Vorschau Bezirk', ['Wädenswil', 'Horgen', 'Thalwil', 'Richterswil', 'Adliswil', 'Oberrieden', 'Kilchberg', 'Rüschlikon', 'Langnau a.A.']);
  const cols = await ev(`return [...new Set([...document.querySelectorAll('.leaflet-overlay-pane path')].map((p) => p.getAttribute('stroke')))]`);
  assert.ok(cols.length >= 3 && cols.length <= 6 && cols.every((c) => CALM.includes(c)), 'ruhige Farben: ' + cols);
  const lab = await ev(`const v = document.querySelector('#map').getBoundingClientRect(); return [...document.querySelectorAll('.pz-map-label span')].map((e) => { const b = e.getBoundingClientRect(); return { t: e.textContent, l: b.left, r: b.right, tp: b.top, bt: b.bottom, vl: v.left, vr: v.right }; });`);
  for (let i = 0; i < lab.length; i++) {
    assert.ok(lab[i].l >= lab[i].vl - 1 && lab[i].r <= lab[i].vr + 1, 'Name am Rand abgeschnitten: ' + lab[i].t);
    for (let j = i + 1; j < lab.length; j++) assert.ok(!(Math.min(lab[i].r, lab[j].r) - Math.max(lab[i].l, lab[j].l) > 1 && Math.min(lab[i].bt, lab[j].bt) - Math.max(lab[i].tp, lab[j].tp) > 1), `Namen überdecken sich: ${lab[i].t} / ${lab[j].t}`);
  }
  await shot('02-bezirk-horgen-vorschau', 500);
  const tray = await solve(9);
  assertReadable(tray, 'Ablage Bezirk');
  await shot('03-bezirk-horgen-puzzle', 500);
  const ids = await ev(`return __puzzle.state.order.slice(0, 4)`); for (const id of ids) await ev(`__puzzle.placeCorrect(${JSON.stringify(id)})`);
  await sleep(300); await shot('04-bezirk-horgen-teilweise', 400);
  await placeAll();
  const txt = await ev(`return document.querySelector('#pz-done-text').textContent`); assert.match(txt, /^9 Gemeinden in /);
  await shot('05-bezirk-horgen-geloest', 600);
});

await step('Gemeinde → Ortschaften: Eintrag zeigt die zweite Auswahl; Wädenswil mit 4 Teilen', async () => {
  await ev(`document.querySelector('#pz-done').hidden = true`); await click('#pz-to-map').catch(() => {});
  await ev(`await __puzzle.select('lerngebiet')`); await mapReady('lerngebiet');
  await pick('#pz-map-select', 'group:orte'); await mapReady('orte-waedenswil');
  const r = await ev(`return { sub: document.querySelector('#pz-sub').hidden, val: document.querySelector('#pz-map-select').value, label: document.querySelector('#pz-map-select option[value="group:orte"]').textContent, subVal: document.querySelector('#pz-sub-select').value, names: __puzzle.regions.map((r) => r.name).sort(), copy: document.querySelector('#pz-copy').textContent, intro: document.querySelector('#pz-intro').textContent };`);
  assert.equal(r.sub, false); assert.equal(r.val, 'group:orte'); assert.equal(r.label, 'Orte: Wädenswil'); assert.equal(r.subVal, 'orte-waedenswil');
  assert.deepEqual(r.names, ['Au', 'Hütten', 'Schönenberg', 'Wädenswil']); assert.match(r.copy, /swisstopo/); assert.match(r.intro, /Nicht dabei: Adliswil/);
  assertReadable(await measure('.pz-map-label span'), 'Vorschau Wädenswil', ['Wädenswil', 'Au', 'Schönenberg', 'Hütten']);
  const sub = await rect('#pz-sub-select'), bar = await rect('#pz-bar'), zoom = await rect('.leaflet-control-zoom'), start = await rect('#pz-start'), copy = await rect('#pz-copy');
  assert.ok(sub.h >= 48 && sub.l >= 0 && sub.r <= 412, JSON.stringify(sub));
  assert.ok(!overlap(sub, bar) && !overlap(sub, zoom) && !overlap(sub, start) && !overlap(sub, copy), 'zweite Auswahl überdeckt etwas');
  await shot('06-auswahl-ortschaften-waedenswil', 500);
  const tray = await solve(4); assertReadable(tray, 'Ablage Wädenswil', ['Wädenswil', 'Au', 'Schönenberg', 'Hütten']);
  assert.equal(await ev(`return document.querySelector('#pz-sub').hidden`), true, 'zweite Auswahl im Puzzle-Modus ausgeblendet');
  assert.equal(await ev(`return document.querySelector('#pz-map-select').value`), 'group:orte');
  await shot('07-ortschaften-waedenswil-puzzle', 500);
  const first = await ev(`return __puzzle.state.order[0]`); await ev(`__puzzle.placeCorrect(${JSON.stringify(first)})`); await sleep(200);
  assertReadable(await measure('#pz-board .pz-piece.placed .nm'), 'gelegt Wädenswil');
  await shot('08-ortschaften-waedenswil-teilweise', 400);
  await placeAll();
  assert.match(await ev(`return document.querySelector('#pz-done-text').textContent`), /^4 Ortschaften in /);
  await shot('09-ortschaften-waedenswil-geloest', 600);
});

await step('Zweite Auswahl wechselt die Gemeinde: Horgen 5, Richterswil 2, Thalwil 2 Teile', async () => {
  await ev(`document.querySelector('#pz-done').hidden = true`); await ev(`await __puzzle.select('orte-waedenswil')`); await mapReady('orte-waedenswil');
  for (const [id, n, names] of [['orte-horgen', 5, ['Horgen', 'Horgenberg', 'Hirzel', 'Sihlwald', 'Sihlbrugg']], ['orte-richterswil', 2, ['Richterswil', 'Samstagern']], ['orte-thalwil', 2, ['Thalwil', 'Gattikon']]]) {
    await pick('#pz-sub-select', id); await mapReady(id);
    assert.equal(await ev(`return __puzzle.regions.length`), n);
    assert.equal(await ev(`return document.querySelector('#pz-map-select').value`), 'group:orte');
    assertReadable(await measure('.pz-map-label span'), 'Vorschau ' + id, names);
    if (id === 'orte-horgen') { await shot('10-ortschaften-horgen-vorschau', 500); const tray = await solve(5); assertReadable(tray, 'Ablage Horgen', names); await shot('11-ortschaften-horgen-puzzle', 500); await ev(`__puzzle.select('orte-horgen')`); await mapReady(id); }
  }
});

await step('Zurück zu den bisherigen Karten: zweite Auswahl weg, Teilezahl wie vorher', async () => {
  for (const [id, n] of [['lerngebiet', 21], ['zh', 12], ['zg', 11], ['sg', 8], ['sz', 6], ['ch', 26]]) {
    await pick('#pz-map-select', id); await mapReady(id);
    assert.equal(await ev(`return __puzzle.regions.length`), n, id);
    assert.equal(await ev(`return document.querySelector('#pz-sub').hidden`), true);
    assert.equal(await ev(`return document.querySelector('#pz-map-select').value`), id);
  }
  assert.match(await ev(`return document.querySelector('#pz-copy').textContent`), /Regionen aus OSM-Grenzen \(ODbL\)/);
});

await step('Layout: zweite Auswahl überdeckt nichts (412×915, 915×412, iPad 768×1024 und 1024×768)', async () => {
  await ev(`await __puzzle.select('orte-waedenswil')`);
  for (const [w, h, dpr] of [[412, 915, 3], [915, 412, 2], [768, 1024, 2], [1024, 768, 2]]) {
    await viewport(w, h, dpr); await ev(`window.dispatchEvent(new Event('resize'))`); await sleep(700);
    await mapReady('orte-waedenswil');
    const r = { sub: await rect('#pz-sub-select'), bar: await rect('#pz-bar'), zoom: await rect('.leaflet-control-zoom'), start: await rect('#pz-start'), zoomIn: await rect('.leaflet-control-zoom-in') };
    assert.ok(r.sub && r.sub.h >= 48 && r.sub.l >= 0 && r.sub.r <= w && r.sub.b <= h, `${w}x${h} ${JSON.stringify(r.sub)}`);
    assert.ok(!overlap(r.sub, r.bar) && !overlap(r.sub, r.zoom) && !overlap(r.sub, r.start), `${w}x${h}: Überdeckung ${JSON.stringify(r)}`);
    assert.ok(await ev(`return document.documentElement.scrollWidth <= innerWidth + 1`), 'horizontaler Überlauf');
    if (w === 915) await shot('12-quer-915x412', 400);
    if (w === 768) await shot('13-ipad-768x1024', 400);
  }
  await viewport(412, 915, 3); await ev(`window.dispatchEvent(new Event('resize'))`); await sleep(500);
});

await step('Keine JavaScript-Fehler in der Konsole', async () => {
  const bad = errors.filter((e) => !/tile|Failed to load|net::|favicon/.test(String(e)));
  assert.equal(bad.length, 0, bad.join('\n'));
});

process.exit(finish(path.join(SHOTS, 'ergebnis-puzzle-horgen.txt')) ? 1 : 0);
