// Version 19: Nach dem Loesen «Geschafft!» mit «Nochmals» und «Andere Karte»; während des Spiels «Neu starten».
// Prueft ausserdem den Fehler, bei dem ein Sichtbarkeitswechsel finished überschrieb und das gelöste Puzzle ohne Meldung stehen blieb.
// Start: node tests/browser-puzzle-neustart.mjs   Screenshots: /workspace/taxi-shots/puzzle-neustart
import assert from 'node:assert/strict';
import path from 'node:path';
import { launch, sleep } from './cdp.mjs';

const PORT = 18791, DBG = 19361;
const SHOTS = process.env.SHOTS_DIR || '/workspace/taxi-shots/puzzle-neustart';
const b = await launch({ port: PORT, dbg: DBG, shots: SHOTS, width: 412, height: 915 });
const { ev, waitFor, shot, click, viewport, step, send, errors, finish } = b;

const rect = (sel) => ev(`const e = document.querySelector(${JSON.stringify(sel)}); if (!e || e.hidden || getComputedStyle(e).display === 'none') return null; const x = e.getBoundingClientRect(); return { l: x.left, t: x.top, r: x.right, b: x.bottom, w: x.width, h: x.height, sw: e.scrollWidth, text: (e.textContent || '').trim() };`);
const hit = (a, c, m = 2) => a && c && Math.min(a.r, c.r) - Math.max(a.l, c.l) > m && Math.min(a.b, c.b) - Math.max(a.t, c.t) > m;
const mapReady = async (id) => {
  await ev(`await __puzzle.select(${JSON.stringify(id)})`);
  await waitFor(`__puzzle.mapId === ${JSON.stringify(id)} && document.body.dataset.mode === "map" && __puzzle.regions.length > 0`, 20000);
  await sleep(200);
};
async function startAndSolve(id, n) {
  await mapReady(id);
  await ev(`document.querySelector('#pz-done').hidden = true; __puzzle.resetProgress()`);
  await click('#pz-start');
  await waitFor('__puzzle.mode === "puzzle"', 25000);
  await waitFor('document.querySelectorAll("#pz-tray .pz-piece .nm").length > 0', 8000);
  assert.equal(await ev(`return __puzzle.ids.length`), n, id);
  const order = await ev(`return __puzzle.state.order.slice()`);
  for (const pid of order) await ev(`__puzzle.placeCorrect(${JSON.stringify(pid)})`);
  await waitFor('document.querySelector("#pz-done") && !document.querySelector("#pz-done").hidden', 8000);
}

function assertBtn(box, name, w = 412, h = 915) {
  assert.ok(box, name + ' fehlt');
  assert.ok(box.h >= 48, name + ' zu flach: ' + JSON.stringify(box));
  assert.ok(box.w >= 48, name + ' zu schmal: ' + JSON.stringify(box));
  assert.ok(box.l >= -1 && box.t >= -1 && box.r <= w + 1 && box.b <= h + 1, name + ' ausserhalb: ' + JSON.stringify(box));
  if (box.sw != null) assert.ok(box.sw <= box.w + 1, name + ' Text abgeschnitten: ' + JSON.stringify(box));
}

await viewport(412, 915, 3);
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/puzzle.html?nocache=${Date.now()}` });
await waitFor('window.__puzzle', 20000);
await waitFor('window.__puzzle.regions.length >= 8', 15000);
await ev(`localStorage.clear()`);

const CASES = [
  ['zh', 12, 'Kanton Zürich (12 Bezirke)'],
  ['ch', 26, 'Schweiz (Kantone)'],
  ['gem-zh-horgen', 9, 'Bezirk Horgen (Gemeinden)'],
  ['orte-zh-horgen-horgen', 5, 'Orte Horgen'],
  ['gem-zh-zurich', 12, 'Stadt Zürich (Kreise)'],
];

await step('Gelöstes Orte-Puzzle Horgen: «Geschafft!» mit grossen Knöpfen «Nochmals» und «Andere Karte», nichts verdeckt', async () => {
  await startAndSolve('orte-zh-horgen-horgen', 5);
  const r = await ev(`const d = document.querySelector('#pz-done'); const cs = getComputedStyle(d); return { hidden: d.hidden, title: document.querySelector('#pz-done-title').textContent, again: document.querySelector('#pz-again').textContent.trim(), other: document.querySelector('#pz-to-map').textContent.trim(), z: +cs.zIndex, text: document.querySelector('#pz-done-text').textContent };`);
  assert.equal(r.hidden, false);
  assert.match(r.title, /Geschafft/);
  assert.match(r.again, /Nochmals/);
  assert.match(r.other, /Andere Karte/);
  assert.ok(r.z >= 5000, 'Meldung muss über der Karte liegen, z=' + r.z);
  assert.match(r.text, /5 Ortschaften/);
  const again = await rect('#pz-again'), other = await rect('#pz-to-map'), card = await ev(`const x = document.querySelector('.pz-done-card').getBoundingClientRect(); return { l: x.left, t: x.top, r: x.right, b: x.bottom, w: x.width, h: x.height };`);
  assertBtn(again, 'Nochmals'); assertBtn(other, 'Andere Karte');
  assert.ok(card.t >= 0 && card.b <= 915 && card.w >= 280, 'Karte der Meldung nicht vollständig sichtbar: ' + JSON.stringify(card));
  await shot('01-geloest-ortschaften-horgen-nochmals', 500);
});

await step('Nochmals mischt neu: Teile wieder in der Ablage, Zähler 0/5, Meldung weg', async () => {
  await click('#pz-again');
  await waitFor('__puzzle.mode === "puzzle" && document.querySelector("#pz-done").hidden', 25000);
  await waitFor('document.querySelectorAll("#pz-tray .pz-piece").length === 5', 8000);
  const r = await ev(`return { done: document.querySelector('#pz-done').hidden, tray: document.querySelectorAll('#pz-tray .pz-piece').length, placed: Object.keys(__puzzle.state.placed).length, count: document.querySelector('#pz-count').textContent, mode: __puzzle.mode };`);
  assert.equal(r.done, true);
  assert.equal(r.tray, 5);
  assert.equal(r.placed, 0);
  assert.equal(r.count, '0/5');
  await sleep(300);
  await shot('02-nach-nochmals-neu-gemischt', 500);
});

await step('Während des Spiels ist «Neu starten» erreichbar (48 px, nicht von Leiste oder Karte verdeckt)', async () => {
  const btn = await rect('#pz-restart');
  assertBtn(btn, 'Neu starten');
  assert.match(btn.text, /Neu starten/);
  const tray = await rect('#pz-tray'), view = await rect('#pz-view'), bar = await rect('#pz-bar');
  assert.ok(!hit(btn, view, 4), 'Neu starten von der Puzzlefläche verdeckt: ' + JSON.stringify({ btn, view }));
  assert.ok(!hit(btn, tray, 4), 'Neu starten von der Ablage verdeckt');
  // Der Knopf sitzt in der Kopfleiste, darf sie also überdecken, muss aber vollständig darin liegen.
  assert.ok(btn.t >= bar.t - 1 && btn.b <= bar.b + 1, 'Neu starten nicht in der Kopfleiste: ' + JSON.stringify({ btn, bar }));
  await shot('03-neu-starten-waehrend-des-spiels', 500);
  // zwei Teile legen, dann neu starten
  const first = await ev(`return __puzzle.state.order[0]`);
  await ev(`__puzzle.placeCorrect(${JSON.stringify(first)})`);
  assert.equal(await ev(`return Object.keys(__puzzle.state.placed).length`), 1);
  await click('#pz-restart');
  await waitFor('__puzzle.mode === "puzzle" && document.querySelector("#pz-done").hidden && document.querySelectorAll("#pz-tray .pz-piece").length === 5', 25000);
  assert.equal(await ev(`return Object.keys(__puzzle.state.placed).length`), 0);
  assert.equal(await ev(`return document.querySelector('#pz-count').textContent`), '0/5');
});

await step('Dieselbe Karte in der Auswahl erneut wählen startet neu', async () => {
  const first = await ev(`return __puzzle.state.order[0]`);
  await ev(`__puzzle.placeCorrect(${JSON.stringify(first)})`);
  await ev(`const s = document.querySelector('#pz-map-select'); s.dispatchEvent(new Event('change', { bubbles: true }));`);
  await waitFor('__puzzle.mode === "puzzle" && document.querySelectorAll("#pz-tray .pz-piece").length === 5', 25000);
  assert.equal(await ev(`return Object.keys(__puzzle.state.placed).length`), 0);
});

await step('Alle Puzzle-Arten: Lösen → sichtbares «Nochmals» → Teile wieder offen; «Andere Karte» führt zur Vorschau', async () => {
  for (const [id, n, title] of CASES) {
    await ev(`document.querySelector('#pz-done').hidden = true`);
    await startAndSolve(id, n);
    const again = await rect('#pz-again');
    assertBtn(again, 'Nochmals ' + title);
    assert.match((await ev(`return document.querySelector('#pz-done-title').textContent`)), /Geschafft/);
    await click('#pz-again');
    await waitFor(`__puzzle.mode === "puzzle" && __puzzle.mapId === ${JSON.stringify(id)} && document.querySelector("#pz-done").hidden`, 25000);
    await waitFor(`document.querySelectorAll("#pz-tray .pz-piece").length === ${n}`, 8000);
    assert.equal(await ev(`return Object.keys(__puzzle.state.placed).length`), 0, title);
    const rst = await rect('#pz-restart');
    assertBtn(rst, 'Neu starten ' + title);
    // Andere Karte
    const order = await ev(`return __puzzle.state.order.slice()`);
    for (const pid of order) await ev(`__puzzle.placeCorrect(${JSON.stringify(pid)})`);
    await waitFor('!document.querySelector("#pz-done").hidden', 8000);
    await click('#pz-to-map');
    await waitFor(`__puzzle.mode === "map" && __puzzle.mapId === ${JSON.stringify(id)}`, 10000);
    const start = await ev(`return document.querySelector('#pz-start').textContent`);
    assert.match(start, /Zum Puzzle machen/, title + ' ' + start);
  }
});

await step('Sichtbarkeitswechsel nach «Geschafft!» darf finished nicht überschreiben; alter Speicherstand ohne finished zeigt die Meldung trotzdem', async () => {
  await startAndSolve('orte-zh-horgen-horgen', 5);
  await ev(`Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('pagehide'));`);
  const stored = await ev(`return JSON.parse(localStorage.getItem('taxi-puzzle-v8')).progress['orte-zh-horgen-horgen']`);
  assert.equal(stored.finished, true, 'visibilitychange hat finished überschrieben: ' + JSON.stringify(stored));
  assert.equal(await ev(`return document.querySelector('#pz-done').hidden`), false);
  // Alter Fehlerstand wie auf dem S25: finished wurde überschrieben, alle Teile liegen – nach Neu laden muss «Geschafft!» erscheinen, nicht die stumme fertige Karte.
  await ev(`document.querySelector('#pz-to-map').click();`);
  await waitFor('__puzzle.mode === "map"', 8000);
  await ev(`const raw = JSON.parse(localStorage.getItem('taxi-puzzle-v8')); const p = { ...raw.progress['orte-zh-horgen-horgen'], finished: false }; __puzzle.loadProgress(p);`);
  const label = await ev(`return document.querySelector('#pz-start').textContent`);
  assert.match(label, /weiter spielen/);
  await click('#pz-start');
  await waitFor('!document.querySelector("#pz-done").hidden', 25000);
  assert.match(await ev(`return document.querySelector('#pz-done-title').textContent`), /Geschafft/);
  assert.match((await rect('#pz-again')).text, /Nochmals/);
  assert.equal(await ev(`return document.querySelectorAll("#pz-tray .pz-piece").length`), 0);
});

await step('Layout 412×915 und quer: Knöpfe bleiben sichtbar', async () => {
  await ev(`document.querySelector('#pz-done').hidden = true`);
  await startAndSolve('orte-zh-horgen-horgen', 5);
  for (const [w, h, dpr] of [[412, 915, 3], [915, 412, 2]]) {
    await viewport(w, h, dpr); await ev(`window.dispatchEvent(new Event('resize'))`); await sleep(400);
    assertBtn(await rect('#pz-again'), 'Nochmals ' + w + 'x' + h, w, h);
    assertBtn(await rect('#pz-to-map'), 'Andere Karte ' + w + 'x' + h, w, h);
  }
  await viewport(412, 915, 3);
  await ev(`document.querySelector('#pz-again').click()`);
  await waitFor('__puzzle.mode === "puzzle" && document.querySelector("#pz-done").hidden', 25000);
  await sleep(300);
  assertBtn(await rect('#pz-restart'), 'Neu starten nach Resize');
});

await step('Keine JavaScript-Fehler in der Konsole', async () => {
  const bad = errors.filter((e) => !/tile|Failed to load|net::|favicon/.test(String(e)));
  assert.equal(bad.length, 0, bad.join('\n'));
});

process.exit(finish(path.join(SHOTS, 'ergebnis-puzzle-neustart.txt')) ? 1 : 0);
