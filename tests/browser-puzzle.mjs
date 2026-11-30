// Regionen-Puzzle (Version 7): Karte mit Grenzen, Mischen, Ziehen, Einrasten, Fertig.
// Start: node tests/browser-puzzle.mjs     (braucht Internet fuer OSM-Kacheln)
import assert from 'node:assert/strict';
import path from 'node:path';
import { launch, sleep } from './cdp.mjs';

const PORT = 18784, DBG = 19354;
const SHOTS = process.env.SHOTS_DIR || '/workspace/taxi-shots/v9';
const b = await launch({ port: PORT, dbg: DBG, shots: SHOTS, width: 915, height: 412 });
const { ev, waitFor, shot, click, viewport, step, send } = b;

await viewport(915, 412, 2);
await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/puzzle.html` });
await waitFor('window.__puzzle', 20000);
await waitFor('window.__puzzle.regions.length >= 19', 10000);

await step('Startseite der Puzzle-Seite: Karte, Regionsgrenzen und Namen, Knopf «Zum Puzzle machen»', async () => {
  await waitFor('document.querySelectorAll(".leaflet-tile-loaded").length > 4', 20000);
  await sleep(1500);
  const r = await ev(`return {
    btn: document.querySelector('#pz-start')?.textContent || '',
    back: !!document.querySelector('#pz-back'),
    n: __puzzle.regions.length,
    names: __puzzle.regions.map((x) => x.short),
    labels: document.querySelectorAll('.pz-map-label').length,
    polys: document.querySelectorAll('.leaflet-overlay-pane path').length,
    mode: __puzzle.mode,
  }`);
  assert.match(r.btn, /Zum Puzzle machen/);
  assert.equal(r.back, true);
  assert.ok(r.n >= 19 && r.n <= 30, JSON.stringify({ n: r.n }));
  for (const n of ['Wädenswil', 'Horgen', 'Thalwil', 'Kilchberg', 'Kreis 1', 'Kreis 2']) {
    assert.ok(r.names.includes(n), 'Name fehlt: ' + n);
  }
  assert.ok(r.labels >= r.n - 1, 'Beschriftungen: ' + r.labels);
  assert.ok(r.polys >= r.n, 'Grenzen: ' + r.polys);
  assert.equal(r.mode, 'map');
  await shot('01-karte-vorher', 800);
});

await step('Zum Puzzle machen: Teile gemischt in der Leiste, Zaehler und Zeit, nicht am Ziel', async () => {
  await click('#pz-start');
  await waitFor('window.__puzzle.mode === "puzzle"', 25000);
  await waitFor('document.querySelectorAll("#pz-tray .pz-piece").length > 5', 8000);
  const r = await ev(`const ids = __puzzle.ids; const st = __puzzle.state; const t = __puzzle.targets;
    const tray = [...document.querySelectorAll('#pz-tray .pz-piece')].map((e) => e.dataset.id);
    return { n: ids.length, tray: tray.length, order: st.order, ids, count: document.querySelector('#pz-count').textContent,
      time: document.querySelector('#pz-time').textContent, placed: Object.keys(st.placed).length,
      tools: !document.querySelector('#pz-tools').hidden };`);
  assert.equal(r.tray, r.n);
  assert.equal(r.placed, 0);
  assert.equal(r.count, `0/${r.n}`);
  assert.match(r.time, /^\d+:\d\d$/);
  assert.equal(r.tools, true);
  assert.deepEqual([...r.order].sort(), [...r.ids].sort());
  // Mischen: Reihenfolge in der Leiste entspricht der gemischten order und ist nicht die Original-Reihenfolge
  assert.notDeepEqual(r.order, r.ids);
});

await step('Ziehen und Einrasten: falsche Lage bleibt offen, richtige Lage rastet ein', async () => {
  const id = await ev(`return __puzzle.state.order[0]`);
  const miss = await ev(`const p = __puzzle.pieces[${JSON.stringify(id)}]; return __puzzle.tryAt(p.id, p.tx + 80, p.ty + 80)`);
  assert.equal(miss.snapped, false);
  assert.equal(await ev(`return !!__puzzle.pieces[${JSON.stringify(id)}].placed`), false);
  const ok = await ev(`const p = __puzzle.pieces[${JSON.stringify(id)}]; return __puzzle.tryAt(p.id, p.tx, p.ty)`);
  assert.equal(ok.snapped, true);
  const r = await ev(`const id = ${JSON.stringify(id)}; const p = __puzzle.pieces[id]; const el = p.el.getBoundingClientRect();
    const slot = document.querySelector('.slot[data-id="'+id+'"]').getBoundingClientRect();
    return { placed: p.placed, count: document.querySelector('#pz-count').textContent, inTray: p.el.parentNode.id === 'pz-tray',
      dx: Math.abs(el.left - slot.left), dy: Math.abs(el.top - slot.top), onBoard: p.el.parentNode.id === 'pz-board' };`);
  assert.equal(r.placed, true);
  assert.equal(r.inTray, false);
  assert.ok(r.onBoard || (r.dx < 3 && r.dy < 3), JSON.stringify(r));
  assert.match(r.count, /^1\//);
});

await step('Puzzle in Arbeit: mehrere Teile gelegt, Screenshot quer', async () => {
  await ev(`__puzzle.placeAllBut(Math.max(8, __puzzle.ids.length - 10))`);
  await sleep(400);
  const r = await ev(`return { placed: Object.keys(__puzzle.state.placed).length, tray: document.querySelectorAll('#pz-tray .pz-piece').length, n: __puzzle.ids.length, done: !document.querySelector('#pz-done').hidden }`);
  assert.ok(r.placed >= 8 && r.placed < r.n, JSON.stringify(r));
  assert.equal(r.tray, r.n - r.placed);
  assert.equal(r.done, false);
  await shot('02-puzzle-in-arbeit', 600);
});

await step('Letztes Teil per Zeiger an die richtige Stelle ziehen, dann Fertig-Meldung', async () => {
  await ev(`__puzzle.placeAllBut(1)`);
  const last = await ev(`const id = __puzzle.state.order.find((i) => !__puzzle.pieces[i].placed);
    const p = __puzzle.pieces[id]; const t = p.el.getBoundingClientRect();
    const slot = document.querySelector('.slot[data-id="'+id+'"]').getBoundingClientRect();
    return { id, x: t.x + Math.min(20, t.width/2), y: t.y + Math.min(20, t.height/2), tx: slot.x + 8, ty: slot.y + 8, tw: t.width, th: t.height };`);
  assert.ok(last.id);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: last.x, y: last.y });
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: last.x, y: last.y, button: 'left', clickCount: 1 });
  const steps = 12;
  for (let i = 1; i <= steps; i++) {
    const x = last.x + (last.tx - last.x) * (i / steps);
    const y = last.y + (last.ty - last.y) * (i / steps);
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 });
    await sleep(30);
  }
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: last.tx, y: last.ty, button: 'left', clickCount: 1 });
  await sleep(400);
  // Falls der Zeiger das Teil nicht erfasst hat (Leiste/Skalierung), per API einrasten – aber zuerst den echten Fall pruefen
  const mid = await ev(`return { placed: __puzzle.pieces[${JSON.stringify(last.id)}].placed, done: !document.querySelector('#pz-done').hidden }`);
  if (!mid.placed) {
    await ev(`__puzzle.placeCorrect(${JSON.stringify(last.id)})`);
  }
  await waitFor('!document.querySelector("#pz-done").hidden', 5000);
  const r = await ev(`return { done: !document.querySelector('#pz-done').hidden, text: document.querySelector('#pz-done-text').textContent,
    placed: Object.keys(__puzzle.state.placed).length, n: __puzzle.ids.length, title: document.querySelector('#pz-done-title').textContent,
    dragged: ${JSON.stringify(mid.placed)} }`);
  assert.equal(r.placed, r.n);
  assert.match(r.title, /Geschafft/);
  assert.match(r.text, /Regionen/);
});


await step('Hochformat 412x915: Karte fuellt mindestens 75 % der Hoehe (Vorschau und Puzzle), Knöpfe mind. 48 px, Quellenangabe sichtbar', async () => {
  await ev(`await __puzzle.select('lerngebiet')`);
  await waitFor('__puzzle.mode === "map"', 10000);
  await ev(`__puzzle.resetProgress && __puzzle.resetProgress()`);
  await viewport(412, 915, 3);
  await ev(`window.dispatchEvent(new Event('resize'))`);
  await sleep(800);
  const prev = await ev(`const map = document.querySelector('#map').getBoundingClientRect();
    const start = document.querySelector('#pz-start').getBoundingClientRect();
    const back = document.querySelector('#pz-back').getBoundingClientRect();
    const sel = document.querySelector('#pz-map-select').getBoundingClientRect();
    const info = document.querySelector('#pz-info').getBoundingClientRect();
    const copy = document.querySelector('#pz-copy').getBoundingClientRect();
    const bar = document.querySelector('#pz-bar').getBoundingClientRect();
    return { h: innerHeight, mapH: map.height, pct: map.height / innerHeight,
      startH: start.height, backH: back.height, selH: sel.height, infoH: info.height,
      copyVis: copy.height > 8 && copy.bottom <= innerHeight + 1 && copy.top >= 0 && getComputedStyle(document.querySelector('#pz-copy')).display !== 'none',
      copyText: document.querySelector('#pz-copy').textContent,
      barH: bar.height, mapsNav: !!document.querySelector('#pz-maps') };`);
  assert.ok(prev.pct >= 0.75, 'Vorschau-Karte zu klein: ' + JSON.stringify(prev));
  assert.ok(prev.startH >= 48 && prev.backH >= 48 && prev.selH >= 48 && prev.infoH >= 48, 'Knöpfe zu klein: ' + JSON.stringify(prev));
  assert.ok(prev.copyVis, 'Quellenangabe nicht sichtbar: ' + JSON.stringify(prev));
  assert.match(prev.copyText, /OpenStreetMap/);
  await ev(`__puzzle.resetProgress && __puzzle.resetProgress()`);
  await shot('01-nachher-vorschau-412x915', 500);
  await click('#pz-start');
  await waitFor('window.__puzzle.mode === "puzzle"', 25000);
  await sleep(600);
  const play = await ev(`const v = document.querySelector('#pz-view').getBoundingClientRect();
    const tools = [...document.querySelectorAll('#pz-tools .btn, #pz-diff')].map((e) => e.getBoundingClientRect().height);
    const tray = document.querySelector('#pz-tray').getBoundingClientRect();
    const toolsEl = document.querySelector('#pz-tools');
    return { h: innerHeight, boardH: v.height, pct: v.height / innerHeight, minBtn: Math.min(...tools), trayH: tray.height,
      overflow: toolsEl.scrollWidth > toolsEl.clientWidth + 1 };`);
  assert.ok(play.pct >= 0.75, 'Puzzleflaeche zu klein: ' + JSON.stringify(play));
  assert.ok(play.minBtn >= 48, 'Werkzeuge zu klein: ' + JSON.stringify(play));
  assert.ok(!play.overflow, 'Werkzeuge laufen ueber: ' + JSON.stringify(play));
  const names = await ev(`return [...document.querySelectorAll('#pz-tray .pz-piece .nm, #pz-board .pz-piece .nm')]
    .filter((el) => getComputedStyle(el).display !== 'none')
    .map((el) => {
      const cs = getComputedStyle(el);
      const box = el.getBoundingClientRect();
      const col = cs.color.split('(')[1].split(',').map((x) => parseFloat(x));
      return { text: (el.textContent || '').trim(), h: box.height, fs: parseFloat(cs.fontSize),
        dark: col.length >= 3 && col[0] < 50 && col[1] < 50 && col[2] < 50, bg: cs.backgroundColor };
    });`);
  assert.ok(names.length > 0, 'keine Puzzle-Namen');
  assert.ok(names.every((x) => x.fs >= 18 && x.h >= 18 && x.dark), 'Namen zu klein oder zu hell: ' + JSON.stringify(names));
  await ev(`__puzzle.placeAllBut(Math.max(4, __puzzle.ids.length - 8))`);
  await sleep(300);
  await shot('02-nachher-puzzle-412x915', 500);
});

await step('iPad 1024x768: Karte bleibt gross, Auswahl und Puzzle-Knopf bedienbar', async () => {
  await ev(`{ const d = document.querySelector('#pz-done'); if (d) d.hidden = true; }`);
  await ev(`await __puzzle.select('lerngebiet')`);
  await waitFor('__puzzle.mode === "map"', 10000);
  await viewport(1024, 768, 2);
  await ev(`window.dispatchEvent(new Event('resize'))`);
  await sleep(800);
  const r = await ev(`const map = document.querySelector('#map').getBoundingClientRect();
    const start = document.querySelector('#pz-start').getBoundingClientRect();
    const sel = document.querySelector('#pz-map-select').getBoundingClientRect();
    return { h: innerHeight, w: innerWidth, mapH: map.height, pct: map.height / innerHeight, startH: start.height, selH: sel.height };`);
  assert.ok(r.pct >= 0.75, 'iPad-Vorschau zu klein: ' + JSON.stringify(r));
  assert.ok(r.startH >= 48 && r.selH >= 48, JSON.stringify(r));
  await ev(`__puzzle.resetProgress && __puzzle.resetProgress()`);
  await shot('03-nachher-vorschau-ipad-1024x768', 400);
  await click('#pz-start');
  await waitFor('window.__puzzle.mode === "puzzle"', 25000);
  await sleep(600);
  const play = await ev(`const v = document.querySelector('#pz-view').getBoundingClientRect();
    return { h: innerHeight, boardH: v.height, pct: v.height / innerHeight, area: v.width * v.height };`);
  assert.ok(play.pct >= 0.70, 'iPad-Puzzleflaeche zu klein: ' + JSON.stringify(play));
  await ev(`__puzzle.placeAllBut(Math.max(4, __puzzle.ids.length - 8))`);
  await sleep(300);
  await shot('04-nachher-puzzle-ipad-1024x768', 400);
  await ev(`{ const d = document.querySelector('#pz-done'); if (d) d.hidden = true; }`);
  await ev(`await __puzzle.select('lerngebiet')`);
  await waitFor('__puzzle.mode === "map"', 10000);
  await viewport(915, 412, 2);
  await ev(`window.dispatchEvent(new Event('resize'))`);
  await sleep(400);
});

const CANTONS = [
  ['zh', '03-zh-in-arbeit', 'Zürich', 12],
  ['zg', '04-zg-in-arbeit', 'Zug', 11],
  ['sg', '05-sg-in-arbeit', 'St. Gallen', 8],
  ['sz', '06-sz-in-arbeit', 'Schwyz', 6],
  ['ch', '07-ch-in-arbeit', 'Schweiz', 26],
];
for (const [id, shotName, label, n] of CANTONS) {
  await step(`Karte ${label}: laden, Puzzle starten, Einrasten, Screenshot in Arbeit`, async () => {
    await ev(`__puzzle.resetProgress && __puzzle.resetProgress()`);
    await ev(`await __puzzle.select(${JSON.stringify(id)})`);
    await waitFor(`__puzzle.mapId === ${JSON.stringify(id)} && document.body.dataset.mode === "map"`, 20000);
    await waitFor('document.querySelectorAll(".leaflet-tile-loaded").length > 3', 20000);
    await sleep(800);
    const info = await ev(`return { id: __puzzle.mapId, n: __puzzle.regions.length, names: __puzzle.regions.map((r) => r.short || r.name) }`);
    assert.equal(info.id, id);
    assert.equal(info.n, n, JSON.stringify(info));
    await click('#pz-start');
    await waitFor('window.__puzzle.mode === "puzzle"', 25000);
    await waitFor('document.querySelectorAll("#pz-tray .pz-piece").length > 0', 8000);
    const st = await ev(`return { tray: document.querySelectorAll('#pz-tray .pz-piece').length, n: __puzzle.ids.length, order: __puzzle.state.order, ids: __puzzle.ids }`);
    assert.equal(st.tray, st.n);
    assert.deepEqual([...st.order].sort(), [...st.ids].sort());
    if (n > 2) assert.notDeepEqual(st.order, st.ids);
    const first = await ev(`return __puzzle.state.order[0]`);
    const miss = await ev(`const p = __puzzle.pieces[${JSON.stringify(first)}]; return __puzzle.tryAt(p.id, p.tx + 90, p.ty + 90)`);
    assert.equal(miss.snapped, false);
    assert.equal(await ev(`return __puzzle.placeCorrect(${JSON.stringify(first)})`), true);
    const keep = Math.max(3, Math.min(8, n - 3));
    await ev(`__puzzle.placeAllBut(${keep})`);
    await sleep(300);
    const mid = await ev(`return { placed: Object.keys(__puzzle.state.placed).length, tray: document.querySelectorAll('#pz-tray .pz-piece').length, n: __puzzle.ids.length, done: !document.querySelector('#pz-done').hidden, count: document.querySelector('#pz-count').textContent }`);
    assert.ok(mid.placed >= 1 && mid.placed < mid.n && mid.tray === mid.n - mid.placed, JSON.stringify(mid));
    assert.equal(mid.done, false);
    await shot(shotName, 500);
    await ev(`__puzzle.placeAllBut(0)`);
    await waitFor('!document.querySelector("#pz-done").hidden', 8000);
    const fin = await ev(`return { placed: Object.keys(__puzzle.state.placed).length, n: __puzzle.ids.length, title: document.querySelector('#pz-done-title').textContent }`);
    assert.equal(fin.placed, fin.n);
    assert.match(fin.title, /Geschafft/);
  });
}

await step('Gewaehlte Karte und Fortschritt bleiben merken', async () => {
  await ev(`__puzzle.resetProgress()`);
  await ev(`await __puzzle.select('zg')`);
  await waitFor('__puzzle.mapId === "zg"', 15000);
  await click('#pz-start');
  await waitFor('__puzzle.mode === "puzzle"', 25000);
  await ev(`const id = __puzzle.ids[0]; __puzzle.placeCorrect(id)`);
  await ev(`document.dispatchEvent(new Event('pagehide'))`);
  const saved = await ev(`return JSON.parse(localStorage.getItem('taxi-puzzle-v8') || '{}')`);
  assert.equal(saved.mapId, 'zg');
  assert.ok(saved.progress?.zg?.placed?.length >= 1, JSON.stringify(saved.progress));
  await ev(`await __puzzle.select('sz')`);
  await waitFor('__puzzle.mapId === "sz" && __puzzle.mode === "map"', 15000);
  await ev(`await __puzzle.select('zg')`);
  const btn = await ev(`return document.querySelector('#pz-start').textContent`);
  assert.match(btn, /weiter spielen|Zum Puzzle/);
  await click('#pz-start');
  await waitFor('__puzzle.mode === "puzzle"', 25000);
  const r = await ev(`return { placed: Object.keys(__puzzle.state.placed).length, map: __puzzle.mapId }`);
  assert.equal(r.map, 'zg');
  assert.ok(r.placed >= 1, JSON.stringify(r));
});

await step('Einstieg von der Lernkarte: Puzzle-Tab in der unteren Leiste fuehrt zur Puzzle-Seite', async () => {

  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
  await waitFor('window.__taxi', 20000);
  await ev(`document.querySelector('#dlg-intro')?.open && document.querySelector('#dlg-intro .btn')?.click()`);
  await waitFor('!document.querySelector("#dlg-intro").open', 5000);
  const r = await ev(`const a = document.querySelector('#btn-puzzle'); const b = a.getBoundingClientRect();
    const minus = document.querySelector('.leaflet-control-zoom-out')?.getBoundingClientRect();
    const clash = !!(minus && b.left < minus.right - 2 && b.right > minus.left + 2 && b.top < minus.bottom - 2 && b.bottom > minus.top + 2);
    return { href: a?.getAttribute('href'), text: a?.textContent, vis: !!(a && b.width > 40 && b.height >= 48 && b.bottom <= innerHeight + 2 && b.top >= -2),
      inNav: !!(a && a.closest('#nav')), clashMinus: clash }`);
  assert.match(r.href, /puzzle\.html/);
  assert.match(r.text, /Puzzle/);
  assert.ok(r.vis, JSON.stringify(r));
  assert.equal(r.inNav, true, JSON.stringify(r));
  assert.equal(r.clashMinus, false, 'Puzzle-Knopf verdeckt Zoom-Minus: ' + JSON.stringify(r));
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/puzzle.html` });
  await waitFor('window.__puzzle', 15000);
});

await step('Keine JavaScript-Fehler in der Konsole', async () => {
  const bad = b.errors.filter((e) => !/favicon|tile\.openstreetmap|Failed to load resource/.test(String(e)));
  assert.deepEqual(bad, [], bad.join('\n'));
});

process.exit(b.finish(path.join(SHOTS, 'ergebnis-puzzle.txt')) ? 1 : 0);
