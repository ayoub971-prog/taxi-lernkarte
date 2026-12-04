// Regression: Puzzle-Seite oeffnet sich in der (installierten) Web-App unter aktivem Service Worker.
// Start: node tests/browser-puzzle-sw.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { launch, sleep, ROOT } from './cdp.mjs';

const PORT = 18793, DBG = 19363;
const UP_PORT = 18794, UP_DBG = 19364, HS_PORT = 18795;
const SHOTS = process.env.SHOTS_DIR || '/workspace/taxi-shots/v10';

function writeOldSw(dest) {
  let s = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const old = "if (req.mode === 'navigate' || req.destination === 'document') return e.respondWith(page(req));";
  const buggy = "if (req.mode === 'navigate') return e.respondWith(caches.match('index.html').then((r) => r || fetch(req)));";
  if (!s.includes(old)) throw new Error('Aktueller SW hat nicht die erwartete Navigation – Test anpassen');
  fs.writeFileSync(dest, s.replace(old, buggy));
}

async function readyIndex(b, port) {
  const { ev, waitFor, send } = b;
  await send('Page.navigate', { url: `http://127.0.0.1:${port}/` });
  await waitFor('window.__taxi', 20000);
  try { await waitFor('navigator.serviceWorker.controller', 8000); }
  catch {
    await send('Page.reload');
    await waitFor('window.__taxi && navigator.serviceWorker.controller', 15000);
  }
  await sleep(500);
  await ev(`document.querySelectorAll('dialog[open]').forEach((d) => d.close());`);
  await sleep(200);
}

const b = await launch({ port: PORT, dbg: DBG, shots: SHOTS, width: 412, height: 915 });
const { ev, waitFor, shot, click, viewport, step, send, touch, center, errors, finish } = b;

await viewport(412, 915, 3);

await step('Mit aktivem Service Worker führt «Regionen-Puzzle» auf die Puzzle-Seite, nicht auf die Hauptkarte', async () => {
  await readyIndex(b, PORT);
  const sw = await ev(`return navigator.serviceWorker.controller && navigator.serviceWorker.controller.scriptURL`);
  assert.match(sw, /sw\.js/);
  await shot('01-index-mit-puzzle-knopf', 400);
  await click('#btn-puzzle');
  await waitFor('document.body.id === "puzzle" && window.__puzzle', 15000);
  const r = await ev(`return {
    path: location.pathname, title: document.title, bodyId: document.body.id,
    hasApp: !!document.querySelector('#app'), hasSelect: !!document.querySelector('#pz-map-select'),
    hasStart: !!document.querySelector('#pz-start'), hasTaxi: typeof window.__taxi !== 'undefined'
  }`);
  assert.equal(r.path, '/puzzle.html');
  assert.equal(r.bodyId, 'puzzle');
  assert.equal(r.hasApp, false);
  assert.equal(r.hasTaxi, false);
  assert.equal(r.hasSelect, true);
  assert.equal(r.hasStart, true);
  assert.match(r.title, /Puzzle/);
  await shot('02-nach-klick-puzzle-seite', 500);
});

await step('«Zum Puzzle machen» ist nicht verdeckt und startet per Touch den Puzzle-Modus', async () => {
  await waitFor('window.__puzzle && document.body.dataset.mode === "map"', 10000);
  await ev(`__puzzle.resetProgress && __puzzle.resetProgress()`);
  await sleep(400);
  const hit = await ev(`const btn = document.querySelector('#pz-start');
    const b = btn.getBoundingClientRect();
    const x = b.x + b.width/2, y = b.y + b.height/2;
    const el = document.elementFromPoint(x, y);
    const onBtn = !!(el && (el.id === 'pz-start' || el.closest('#pz-start')));
    return { onBtn, id: el && el.id, h: b.height, disabled: btn.disabled, text: btn.textContent };`);
  assert.equal(hit.onBtn, true, 'Knopf ist verdeckt: ' + JSON.stringify(hit));
  assert.ok(hit.h >= 48, JSON.stringify(hit));
  assert.equal(hit.disabled, false);
  const c = await center('#pz-start');
  await touch('touchStart', [{ x: c.x, y: c.y, id: 1 }]);
  await sleep(50);
  await touch('touchEnd', []);
  await waitFor('window.__puzzle && window.__puzzle.mode === "puzzle"', 25000);
  const play = await ev(`return { mode: document.body.dataset.mode, tray: document.querySelectorAll('#pz-tray .pz-piece').length, n: __puzzle.ids.length }`);
  assert.equal(play.mode, 'puzzle');
  assert.ok(play.tray > 0 && play.tray === play.n, JSON.stringify(play));
  await shot('03-zum-puzzle-machen', 500);
});

await step('Jede Karte im Auswahlfeld lädt unter dem Service Worker', async () => {
  await ev(`{ const d = document.querySelector('#pz-done'); if (d) d.hidden = true; }`);
  const maps = await ev(`return __puzzle.maps.map((m) => ({ id: m.id, group: m.group || null, n: m.n || null }))`);
  assert.equal(maps.filter((m) => !m.group).length, 6, JSON.stringify(maps));
  for (const m of maps) {
    await ev(`await __puzzle.select(${JSON.stringify(m.id)})`);
    await waitFor(`__puzzle.mapId === ${JSON.stringify(m.id)} && document.body.dataset.mode === "map"`, 20000);
    const info = await ev(`return { id: __puzzle.mapId, n: __puzzle.regions.length, sel: document.querySelector('#pz-map-select').value, subHidden: document.querySelector('#pz-sub').hidden }`);
    assert.equal(info.id, m.id);
    assert.equal(info.sel, m.id); assert.equal(info.subHidden, true); assert.ok(info.n >= 6, JSON.stringify(info));
  }
});

await step('Gebiet (Bezirk Meilen) wird beim Wählen geladen und für offline gemerkt', async () => {
  await ev(`await __puzzle.select('gem-zh-meilen')`);
  await waitFor(`__puzzle.mapId === 'gem-zh-meilen' && __puzzle.regions.length === 11`, 20000);
  const cached = await ev(`const names = await caches.keys(); for (const n of names) { const c = await caches.open(n); const keys = await c.keys(); if (keys.some((k) => k.url.includes('/data/pz/zh-meilen.json'))) return n; } return null;`);
  assert.ok(cached && cached.startsWith('taxi-lernkarte-shell-'), 'Bezirksdatei nicht im Cache: ' + cached);
  const all = await ev(`const names = await caches.keys(); let n = 0; for (const x of names) { const c = await caches.open(x); n += (await c.keys()).filter((k) => k.url.includes('/data/pz/')).length; } return n;`);
  assert.equal(all, 1, 'nur der gewählte Bezirk ist gemerkt, nicht alle');
});

await step('Offline: der Puzzle-Link öffnet weiter puzzle.html (Cache der richtigen Seite)', async () => {
  await ev(`await __puzzle.select('lerngebiet')`);
  await send('Network.emulateNetworkConditions', { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 });
  try {
    await ev(`location.assign('/')`);
    await waitFor('window.__taxi', 15000);
    await sleep(400);
    await ev(`document.querySelectorAll('dialog[open]').forEach((d) => d.close());`);
    await ev(`location.assign('puzzle.html')`);
    await waitFor('document.body.id === "puzzle" && window.__puzzle', 15000);
    const r = await ev(`return { path: location.pathname, bodyId: document.body.id, hasApp: !!document.querySelector('#app'), hasSelect: !!document.querySelector('#pz-map-select') }`);
    assert.equal(r.path, '/puzzle.html');
    assert.equal(r.bodyId, 'puzzle');
    assert.equal(r.hasApp, false);
    assert.equal(r.hasSelect, true);
    await shot('04-offline-puzzle-seite', 400);
    // der zuvor gewaehlte Bezirk laeuft auch offline
    await ev(`await __puzzle.select('gem-zh-meilen')`);
    await waitFor(`__puzzle.mapId === 'gem-zh-meilen' && __puzzle.regions.length === 11`, 15000);
  } finally {
    await send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  }
});

await step('Keine JavaScript-Fehler in der Konsole', async () => {
  assert.equal(errors.length, 0, errors.join('\n'));
});

b.cleanup();

// Upgrade-Pfad: alter SW (immer index.html) -> neuer SW oeffnet puzzle.html
const harness = fs.mkdtempSync(path.join(os.tmpdir(), 'taxi-sw-up-'));
fs.cpSync(ROOT, harness, { recursive: true, filter: (src) => {
    const rel = path.relative(ROOT, src);
    const top = rel.split(path.sep)[0];
    return top !== '.git' && top !== 'tests';
  } });
writeOldSw(path.join(harness, 'sw.js'));
const up = await launch({ port: UP_PORT, dbg: UP_DBG, shots: SHOTS, width: 412, height: 915 });
const hs = spawn('python3', ['-m', 'http.server', String(HS_PORT), '--bind', '127.0.0.1'], { cwd: harness, stdio: 'ignore' });
const { ev: ev2, waitFor: waitFor2, shot: shot2, send: send2, step: step2, errors: err2, cleanup: clean2 } = up;
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${HS_PORT}/`); break; } catch { await sleep(100); } }
  await up.viewport(412, 915, 3);

  await step2('Alter Service Worker (wie v8/v9): Navigation zu puzzle.html zeigt die Hauptkarte', async () => {
    await send2('Page.navigate', { url: `http://127.0.0.1:${HS_PORT}/` });
    await waitFor2('window.__taxi', 20000);
    try { await waitFor2('navigator.serviceWorker.controller', 10000); }
    catch {
      await send2('Page.reload');
      await waitFor2('window.__taxi && navigator.serviceWorker.controller', 15000);
    }
    await sleep(400);
    await ev2(`document.querySelectorAll('dialog[open]').forEach((d) => d.close());`);
    await ev2(`location.assign('puzzle.html')`);
    await sleep(2000);
    const r = await ev2(`return { path: location.pathname, hasApp: !!document.querySelector('#app'), hasSelect: !!document.querySelector('#pz-map-select'), hasTaxi: typeof window.__taxi !== 'undefined' }`);
    assert.equal(r.hasApp, true, 'Alter SW sollte den Fehler noch zeigen: ' + JSON.stringify(r));
    assert.equal(r.hasSelect, false);
    assert.equal(r.hasTaxi, true);
    await shot2('05-upgrade-vorher-alter-sw', 400);
  });

  await step2('Nach Update des Service Workers öffnet puzzle.html die Puzzle-Seite', async () => {
    fs.copyFileSync(path.join(ROOT, 'sw.js'), path.join(harness, 'sw.js'));
    await ev2(`
      const changed = new Promise((resolve) => navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }));
      const reg = await navigator.serviceWorker.getRegistration();
      await reg.update();
      await Promise.race([changed, new Promise((resolve) => setTimeout(resolve, 10000))]);
    `);
    await sleep(400);
    await ev2(`location.assign('puzzle.html')`);
    await waitFor2('document.body.id === "puzzle" && window.__puzzle', 15000);
    const r = await ev2(`return { path: location.pathname, bodyId: document.body.id, hasApp: !!document.querySelector('#app'), hasSelect: !!document.querySelector('#pz-map-select') }`);
    assert.equal(r.path, '/puzzle.html');
    assert.equal(r.bodyId, 'puzzle');
    assert.equal(r.hasApp, false);
    assert.equal(r.hasSelect, true);
    await shot2('06-upgrade-nachher-neuer-sw', 400);
  });

  await step2('Keine JavaScript-Fehler beim SW-Upgrade', async () => {
    assert.equal(err2.length, 0, err2.join('\n'));
  });
} finally {
  try { hs.kill(); } catch { /* */ }
  clean2();
  fs.rmSync(harness, { recursive: true, force: true });
}

// Merge upgrade results into the first runner's result file by calling finish only once.
// First launch already cleaned; its `results` / `step` still hold the first steps.
// Upgrade used step2 which is a different results array. We'll write a combined file manually.
const file = path.join(SHOTS, 'ergebnis-puzzle-sw.txt');
// finish() on first b was not called. b.results has first steps. up.results has upgrade steps.
const all = [...b.results, ...up.results];
const failed = all.filter((r) => r[0] === 'FAIL').length;
fs.mkdirSync(SHOTS, { recursive: true });
fs.writeFileSync(file, all.map((r) => r.join(' ')).join('\n') + `\n\n${all.length - failed}/${all.length} Schritte bestanden.\n`);
console.log(`\n${all.length - failed}/${all.length} Schritte bestanden. Screenshots: ${SHOTS}`);
process.exit(failed ? 1 : 0);
