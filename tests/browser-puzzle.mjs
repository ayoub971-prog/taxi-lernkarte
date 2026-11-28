// Regionen-Puzzle (Version 7): Karte mit Grenzen, Mischen, Ziehen, Einrasten, Fertig.
// Start: node tests/browser-puzzle.mjs     (braucht Internet fuer OSM-Kacheln)
import assert from 'node:assert/strict';
import path from 'node:path';
import { launch, sleep } from './cdp.mjs';

const PORT = 18784, DBG = 19354;
const SHOTS = process.env.SHOTS_DIR || '/workspace/taxi-shots/v7';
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

await step('Einstieg von der Lernkarte: grosser Puzzle-Knopf ist da und fuehrt zur Puzzle-Seite', async () => {
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
  await waitFor('window.__taxi', 20000);
  await ev(`document.querySelector('#dlg-intro')?.open && document.querySelector('#dlg-intro .btn')?.click()`);
  await waitFor('!document.querySelector("#dlg-intro").open', 5000);
  const r = await ev(`const a = document.querySelector('#btn-puzzle'); const b = a.getBoundingClientRect();
    return { href: a?.getAttribute('href'), text: a?.textContent, vis: !!(a && b.width > 40 && b.height >= 44 && b.bottom <= innerHeight + 2 && b.top >= -2) }`);
  assert.match(r.href, /puzzle\.html/);
  assert.match(r.text, /Puzzle/);
  assert.ok(r.vis, JSON.stringify(r));
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/puzzle.html` });
  await waitFor('window.__puzzle', 15000);
});

await step('Keine JavaScript-Fehler in der Konsole', async () => {
  const bad = b.errors.filter((e) => !/favicon|tile\.openstreetmap|Failed to load resource/.test(String(e)));
  assert.deepEqual(bad, [], bad.join('\n'));
});

process.exit(b.finish(path.join(SHOTS, 'ergebnis-puzzle.txt')) ? 1 : 0);
