// Version 18: Puzzle-Gebiete Kanton → Bezirk → Gemeinde (Zürich 12 Bezirke, Zug, Schwyz 6 Bezirke) in puzzle.html.
// Prueft: bestehende Karten unveraendert, Auswahl nur auf Wunsch, jede der 102 Karten laedt (Teile = Verzeichnis), Namen gross/schwarz/weiss
// und ohne Ueberdeckung, ruhige Farben, Loesen, Layout (Handy hoch/quer, iPad). Start: node tests/browser-puzzle-kantone.mjs
// Screenshots: /workspace/taxi-shots/puzzle-kantone
import assert from 'node:assert/strict';
import path from 'node:path';
import { launch, sleep } from './cdp.mjs';

const PORT = 18789, DBG = 19359;
const SHOTS = process.env.SHOTS_DIR || '/workspace/taxi-shots/puzzle-kantone';
const b = await launch({ port: PORT, dbg: DBG, shots: SHOTS, width: 412, height: 915 });
const { ev, waitFor, shot, click, viewport, step, send, errors, finish } = b;

const CALM = ['#4f7fb8', '#5f9a63', '#c79a3a', '#8a6fb5', '#cc6f78', '#3b9a94'];
const INFO = `function screenScale(el) { let s = 1; for (let n = el; n && n !== document.documentElement; n = n.parentElement) { const t = getComputedStyle(n).transform; if (t && t !== 'none') { const m = t.match(/matrix(?:3d)?\\(([^)]+)\\)/); if (m) { const a = m[1].split(',').map(Number); s *= a.length >= 16 ? Math.hypot(a[0], a[1], a[2]) : Math.hypot(a[0], a[1]); } } } return s; }
  const rgb = (ch) => { const m = String(ch).match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([0-9.]+))?\\)/); return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null; };
  const info = (el) => { const cs = getComputedStyle(el); if (cs.display === 'none') return { hidden: true }; const col = rgb(cs.color), bg = rgb(cs.backgroundColor); const bx = el.getBoundingClientRect();
    return { text: el.textContent.trim(), fs: parseFloat(cs.fontSize) * screenScale(el), weight: cs.fontWeight, dark: !!(col && col.r < 50 && col.g < 50 && col.b < 50), badge: !!(bg && bg.r > 230 && bg.g > 230 && bg.b > 230 && bg.a > 0.6), l: bx.left, r: bx.right, t: bx.top, b: bx.bottom }; };`;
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
const hit = (a, c, m = 1) => a && c && Math.min(a.r, c.r) - Math.max(a.l, c.l) > m && Math.min(a.b, c.b) - Math.max(a.t, c.t) > m;
const rect = (sel) => ev(`const e = document.querySelector(${JSON.stringify(sel)}); if (!e || e.hidden || getComputedStyle(e).display === 'none') return null; const x = e.getBoundingClientRect(); return { l: x.left, t: x.top, r: x.right, b: x.bottom, w: x.width, h: x.height };`);
const mapReady = async (id, tiles = true) => {
  await waitFor(`__puzzle.mapId === ${JSON.stringify(id)} && document.body.dataset.mode === "map" && __puzzle.regions.length > 0 && document.querySelectorAll('.pz-map-label').length === __puzzle.regions.length`, 20000);
  if (tiles) { await waitFor('document.querySelectorAll(".leaflet-tile-loaded").length > 3', 20000); await waitFor('document.querySelectorAll(".leaflet-tile-loading").length === 0', 20000).catch(() => {}); }
  await sleep(tiles ? 700 : 150);
};
/** Namen im Kartenfeld: nichts abgeschnitten, nichts ueberdeckt (weder Namen, noch Auswahl, noch Start-Knopf). */
async function assertLabels(where) {
  const labs = await measure('.pz-map-label span');
  const m = await rect('#map'), sub = await rect('#pz-sub'), act = await rect('#pz-map-actions');
  for (let i = 0; i < labs.length; i++) {
    const x = labs[i];
    assert.ok(x.l >= m.l - 1 && x.r <= m.r + 1, `Name am Rand abgeschnitten (${where}): ${x.text}`);
    assert.ok(!hit(x, sub, 2), `Name unter der Auswahl (${where}): ${x.text}`);
    assert.ok(!hit(x, act, 2), `Name unter dem Start-Knopf (${where}): ${x.text}`);
    for (let j = i + 1; j < labs.length; j++) assert.ok(!hit(x, labs[j], 1), `Namen überdecken sich (${where}): ${x.text} / ${labs[j].text}`);
  }
  return labs;
}
async function startPuzzle(n) {
  await ev(`document.querySelector('#pz-done').hidden = true; __puzzle.resetProgress()`);
  await click('#pz-start'); await waitFor('__puzzle.mode === "puzzle"', 25000); await waitFor('document.querySelectorAll("#pz-tray .pz-piece .nm").length > 0', 8000); await sleep(300);
  const tray = await measure('#pz-tray .pz-piece .nm'); assert.equal(tray.length, n); return tray;
}
async function solve() {
  const order = await ev(`return __puzzle.state.order.slice()`);
  for (const id of order) await ev(`__puzzle.placeCorrect(${JSON.stringify(id)})`);
  await waitFor('!document.querySelector("#pz-done").hidden', 8000);
}
const backToMap = async () => { await ev(`document.querySelector('#pz-done').hidden = true`); await ev(`document.querySelector('#pz-to-map').click()`); await sleep(200); };

await viewport(412, 915, 3);
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/puzzle.html?nocache=${Date.now()}` });
await waitFor('window.__puzzle', 20000);
await waitFor('window.__puzzle.regions.length >= 8', 15000);
await ev(`localStorage.clear()`);
await ev(`await __puzzle.select('lerngebiet')`); await mapReady('lerngebiet');

await step('Auswahl: bestehende Karten unverändert, ein einziger neuer Eintrag «Gemeinden, Orte …», Stufen nur auf Wunsch', async () => {
  const r = await ev(`return { o: [...document.querySelectorAll('#pz-map-select option')].map((x) => [x.value, x.textContent]), sub: document.querySelector('#pz-sub').hidden, n: __puzzle.regions.length };`);
  assert.deepEqual(r.o.map((x) => x[0]), ['lerngebiet', 'zh', 'zg', 'sg', 'sz', 'ch', 'group:gebiete']);
  assert.equal(r.o[6][1], 'Gemeinden, Orte …'); assert.equal(r.sub, true); assert.equal(r.n, 21);
  await shot('00-lerngebiet-unveraendert', 300);
});

await step('Kantonauswahl: Zürich → Bezirk → Gemeinde, Standard Bezirk Horgen (9 Gemeinden), Stufen ohne Überdeckung', async () => {
  await pick('#pz-map-select', 'group:gebiete'); await mapReady('gem-zh-horgen');
  const r = await ev(`return { sub: document.querySelector('#pz-sub').hidden, k: [...document.querySelectorAll('#pz-sub-kanton option')].map((x) => x.textContent), kv: document.querySelector('#pz-sub-kanton').value,
    b: [...document.querySelectorAll('#pz-sub-bezirk option')].map((x) => x.textContent), bv: document.querySelector('#pz-sub-bezirk').value, bh: document.querySelector('#pz-sub-b').hidden,
    g: [...document.querySelectorAll('#pz-sub-gemeinde option')].map((x) => x.textContent), gv: document.querySelector('#pz-sub-gemeinde').value, top: document.querySelector('#pz-map-select option:checked').textContent, n: __puzzle.regions.length };`);
  assert.equal(r.sub, false); assert.deepEqual(r.k, ['Zürich', 'Zug', 'Schwyz']); assert.equal(r.kv, 'zh'); assert.equal(r.bv, 'horgen'); assert.equal(r.bh, false);
  assert.deepEqual(r.b, ['Affoltern', 'Andelfingen', 'Bülach', 'Dielsdorf', 'Dietikon', 'Hinwil', 'Horgen', 'Meilen', 'Pfäffikon', 'Uster', 'Winterthur', 'Zürich (Stadt)']);
  assert.deepEqual(r.g, ['Alle Gemeinden', 'Horgen – 5 Orte', 'Richterswil – 2 Orte', 'Thalwil – 2 Orte', 'Wädenswil – 4 Orte']); assert.equal(r.gv, '');
  assert.equal(r.top, 'Bezirk Horgen'); assert.equal(r.n, 9);
  const k = await rect('#pz-sub-kanton'), bz = await rect('#pz-sub-bezirk'), g = await rect('#pz-sub-gemeinde');
  for (const x of [k, bz, g]) assert.ok(x.h >= 48 && x.l >= 0 && x.r <= 412, JSON.stringify(x));
  assert.ok(!hit(k, bz) && !hit(k, g) && !hit(bz, g));
  await assertLabels('Horgen');
  await shot('01-kantonauswahl-zuerich-horgen', 500);
});

await step('ZH Bezirk Meilen: 11 Gemeinden, ruhige Farben, Namen gross/schwarz/weiss, ohne Überdeckung, lösbar', async () => {
  await pick('#pz-sub-bezirk', 'meilen'); await mapReady('gem-zh-meilen');
  assert.equal(await ev(`return __puzzle.regions.length`), 11);
  assertReadable(await measure('.pz-map-label span'), 'Meilen', ['Meilen', 'Stäfa', 'Küsnacht', 'Zollikon', 'Oetwil a.S.', 'Uetikon a.S.']);
  await assertLabels('Meilen');
  const cols = await ev(`return [...new Set([...document.querySelectorAll('.leaflet-overlay-pane path')].map((p) => p.getAttribute('stroke')))]`);
  assert.ok(cols.length >= 3 && cols.length <= 6 && cols.every((c) => CALM.includes(c)), 'ruhige Farben: ' + cols);
  await shot('02-zh-bezirk-meilen-vorschau', 500);
  const tray = await startPuzzle(11); assertReadable(tray, 'Ablage Meilen');
  await shot('03-zh-bezirk-meilen-puzzle', 500);
  await solve();
  assert.match(await ev(`return document.querySelector('#pz-done-text').textContent`), /^11 Gemeinden in /);
  await shot('04-zh-bezirk-meilen-geloest', 600);
  await backToMap();
});

await step('Zug: Kanton → 11 Gemeinden (kein Bezirksfeld), Orte-Puzzles für 7 Gemeinden', async () => {
  await pick('#pz-sub-kanton', 'zg'); await mapReady('gem-zg-zug');
  const r = await ev(`return { bh: document.querySelector('#pz-sub-b').hidden, solo: document.querySelector('#pz-sub').classList.contains('solo'), g: [...document.querySelectorAll('#pz-sub-gemeinde option')].map((x) => x.textContent), n: __puzzle.regions.length, top: document.querySelector('#pz-map-select option:checked').textContent };`);
  assert.equal(r.bh, true); assert.equal(r.solo, true); assert.equal(r.n, 11); assert.equal(r.top, 'Kanton Zug'); assert.equal(r.g.length, 8);
  assert.ok(r.g.includes('Oberägeri – 7 Orte') && r.g.includes('Zug – 5 Orte'));
  assertReadable(await measure('.pz-map-label span'), 'Zug', ['Zug', 'Baar', 'Cham', 'Hünenberg', 'Risch-Rotkreuz', 'Unterägeri']);
  await assertLabels('Zug');
  await shot('05-zug-gemeinden-vorschau', 500);
});

await step('Schwyz: Bezirk Schwyz (15 Gemeinden), Höfe (3); Einsiedeln hat nur ein Orte-Puzzle', async () => {
  await pick('#pz-sub-kanton', 'sz'); await waitFor(`__puzzle.mapId.startsWith('orte-sz-einsiedeln')`, 15000); await mapReady('orte-sz-einsiedeln-einsiedeln');
  assert.equal(await ev(`return __puzzle.regions.length`), 7);
  assert.deepEqual(await ev(`return [...document.querySelectorAll('#pz-sub-bezirk option')].map((x) => x.textContent)`), ['Einsiedeln', 'Höfe', 'Küssnacht', 'March', 'Schwyz']);
  assert.deepEqual(await ev(`return [...document.querySelectorAll('#pz-sub-gemeinde option')].map((x) => x.textContent)`), ['Einsiedeln – 7 Orte']);
  await pick('#pz-sub-bezirk', 'schwyz'); await mapReady('gem-sz-schwyz');
  assert.equal(await ev(`return __puzzle.regions.length`), 15);
  assertReadable(await measure('.pz-map-label span'), 'Schwyz', ['Schwyz', 'Arth', 'Muotathal', 'Ingenbohl', 'Unteriberg']);
  await assertLabels('Bezirk Schwyz');
  await shot('06-sz-bezirk-schwyz-vorschau', 500);
  await pick('#pz-sub-bezirk', 'hofe'); await mapReady('gem-sz-hofe');
  assert.equal(await ev(`return __puzzle.regions.length`), 3);
});

await step('Orte-Puzzle: Bezirk Uster → Gemeinde Uster mit 6 Ortschaften, lösbar', async () => {
  await pick('#pz-sub-kanton', 'zh'); await mapReady('gem-zh-meilen');   // merkt sich den letzten Bezirk des Kantons
  await pick('#pz-sub-bezirk', 'uster'); await mapReady('gem-zh-uster');
  await pick('#pz-sub-gemeinde', 'uster'); await mapReady('orte-zh-uster-uster');
  const r = await ev(`return { top: document.querySelector('#pz-map-select option:checked').textContent, names: __puzzle.regions.map((x) => x.short).sort(), copy: document.querySelector('#pz-copy').textContent, gv: document.querySelector('#pz-sub-gemeinde').value };`);
  assert.equal(r.top, 'Orte: Uster'); assert.deepEqual(r.names, ['Freudwil', 'Nänikon', 'Riedikon', 'Sulzbach', 'Uster', 'Wermatswil']); assert.match(r.copy, /swisstopo/); assert.equal(r.gv, 'uster');
  assertReadable(await measure('.pz-map-label span'), 'Orte Uster', r.names);
  await assertLabels('Orte Uster');
  await shot('07-orte-uster-vorschau', 500);
  const tray = await startPuzzle(6); assertReadable(tray, 'Ablage Uster', r.names);
  assert.equal(await ev(`return document.querySelector('#pz-sub').hidden`), true, 'Stufen im Puzzle-Modus ausgeblendet');
  await shot('08-orte-uster-puzzle', 500);
  await solve();
  assert.match(await ev(`return document.querySelector('#pz-done-text').textContent`), /^6 Ortschaften in /);
  await shot('09-orte-uster-geloest', 600);
  await backToMap();
});

await step('Stadt Zürich (12 Kreise) und Winterthur (7 Stadtkreise) als Teile', async () => {
  await pick('#pz-sub-bezirk', 'zurich'); await mapReady('gem-zh-zurich');
  const r = await ev(`return { names: __puzzle.regions.map((x) => x.short), top: document.querySelector('#pz-map-select option:checked').textContent, g: [...document.querySelectorAll('#pz-sub-gemeinde option')].map((x) => x.textContent) };`);
  assert.deepEqual(r.names, Array.from({ length: 12 }, (_, i) => 'Kreis ' + (i + 1))); assert.equal(r.top, 'Stadt Zürich'); assert.deepEqual(r.g, ['Alle Kreise']);
  assertReadable(await measure('.pz-map-label span'), 'Zürich Kreise', r.names);
  await assertLabels('Stadt Zürich');
  await shot('10-stadt-zuerich-kreise-vorschau', 500);
  const tray = await startPuzzle(12); assertReadable(tray, 'Ablage Kreise');
  await shot('11-stadt-zuerich-kreise-puzzle', 500);
  await backToMap();
  await pick('#pz-sub-bezirk', 'winterthur'); await mapReady('gem-zh-winterthur');
  assert.ok((await ev(`return [...document.querySelectorAll('#pz-sub-gemeinde option')].map((x) => x.textContent)`)).includes('Winterthur – 7 Stadtkreise'));
  await pick('#pz-sub-gemeinde', 'winterthur'); await mapReady('orte-zh-winterthur-winterthur');
  assert.deepEqual(await ev(`return __puzzle.regions.map((x) => x.short).sort()`), ['Mattenbach', 'Oberwinterthur', 'Seen', 'Stadt', 'Töss', 'Veltheim', 'Wülflingen']);
  await assertLabels('Winterthur Stadtkreise');
  await shot('12-winterthur-stadtkreise-vorschau', 500);
});

let lastId = null;
await step('Alle 102 Gebiets-Karten laden; Teile wie im Verzeichnis; Namen gross und ohne Überdeckung (412×915)', async () => {
  const maps = await ev(`const { GEBIET } = await import('/js/puzzle-logic.js?v=18').then((m) => ({ GEBIET: m.GEBIET_IDS.map((id) => m.mapById(id)) })); return GEBIET.map((m) => ({ id: m.id, n: m.n, part: !!m.part }));`);
  assert.equal(maps.length, 102);
  let checked = 0;
  for (const m of maps) {
    await ev(`await __puzzle.select(${JSON.stringify(m.id)})`);
    await mapReady(m.id, false);
    const n = await ev(`return __puzzle.regions.length`); assert.equal(n, m.n, m.id);
    const labs = await measure('.pz-map-label span');
    assertReadable(labs, m.id);
    await assertLabels(m.id);
    checked++;
  }
  assert.equal(checked, 102);
  lastId = maps[maps.length - 1].id;
});

await step('Zurück zu den bisherigen Karten: Stufen weg, Teilezahl wie vorher', async () => {
  for (const [id, n] of [['lerngebiet', 21], ['zh', 12], ['zg', 11], ['sg', 8], ['sz', 6], ['ch', 26]]) {
    await pick('#pz-map-select', id); await mapReady(id);
    assert.equal(await ev(`return __puzzle.regions.length`), n, id);
    assert.equal(await ev(`return document.querySelector('#pz-sub').hidden`), true);
    assert.equal(await ev(`return document.querySelector('#pz-map-select').value`), id);
  }
  assert.match(await ev(`return document.querySelector('#pz-copy').textContent`), /Regionen aus OSM-Grenzen \(ODbL\)/);
  // Rueckkehr in die Gebiete merkt sich die letzte Wahl
  await pick('#pz-map-select', 'group:gebiete'); await mapReady(lastId);
});

await step('Layout: Stufen überdecken nichts und Namen bleiben sichtbar (412×915, 915×412, iPad 768×1024 und 1024×768)', async () => {
  for (const id of ['gem-zh-bulach', 'gem-zg-zug']) {
    await ev(`await __puzzle.select(${JSON.stringify(id)})`);
    for (const [w, h, dpr] of [[412, 915, 3], [915, 412, 2], [768, 1024, 2], [1024, 768, 2]]) {
      await viewport(w, h, dpr); await ev(`window.dispatchEvent(new Event('resize'))`); await sleep(500);
      await ev(`await __puzzle.select(${JSON.stringify(id)})`); await mapReady(id);
      const r = { sub: await rect('#pz-sub'), bar: await rect('#pz-bar'), zoom: await rect('.leaflet-control-zoom'), start: await rect('#pz-start') };
      assert.ok(r.sub && r.sub.l >= 0 && r.sub.r <= w && r.sub.b <= h, `${id} ${w}x${h} ${JSON.stringify(r.sub)}`);
      for (const sel of ['#pz-sub-kanton', '#pz-sub-gemeinde']) { const x = await rect(sel); assert.ok(x.h >= 48, `${sel} ${x.h}`); }
      assert.ok(!hit(r.sub, r.bar) && !hit(r.sub, r.zoom) && !hit(r.sub, r.start), `${id} ${w}x${h}: Überdeckung ${JSON.stringify(r)}`);
      assert.ok(await ev(`return document.documentElement.scrollWidth <= innerWidth + 1`), 'horizontaler Überlauf');
      await assertLabels(`${id} ${w}x${h}`);
      if (id === 'gem-zh-bulach' && w === 915) await shot('13-quer-915x412-bezirk-buelach', 400);
      if (id === 'gem-zh-bulach' && w === 768) await shot('14-ipad-768x1024-bezirk-buelach', 400);
    }
  }
  await viewport(412, 915, 3); await ev(`window.dispatchEvent(new Event('resize'))`); await sleep(500);
});

await step('Keine JavaScript-Fehler in der Konsole', async () => {
  const bad = errors.filter((e) => !/tile|Failed to load|net::|favicon/.test(String(e)));
  assert.equal(bad.length, 0, bad.join('\n'));
});

process.exit(finish(path.join(SHOTS, 'ergebnis-puzzle-kantone.txt')) ? 1 : 0);
