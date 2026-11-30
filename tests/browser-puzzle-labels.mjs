// Version 13: Puzzle-Namen auf 412x915 lesbar (gross, schwarz, weisses Schildchen).
// Start: node tests/browser-puzzle-labels.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { launch, sleep } from './cdp.mjs';

const PORT = 18785, DBG = 19355;
const SHOTS = process.env.SHOTS_DIR || '/workspace/taxi-shots/v13';
const b = await launch({ port: PORT, dbg: DBG, shots: SHOTS, width: 412, height: 915 });
const { ev, waitFor, shot, click, viewport, step, send, errors, finish } = b;

const MAPS = [
  ['lerngebiet', 'Lerngebiet', 21, null],
  ['zh', 'Kanton Zürich', 12, null],
  ['zg', 'Kanton Zug', 11, null],
  ['sg', 'Kanton St. Gallen', 8, '04-sg-puzzle-ablage-412x915'],
  ['sz', 'Kanton Schwyz', 6, null],
  ['ch', 'Schweiz – Kantone', 26, '06-ch-puzzle-ablage-412x915'],
];

const LABEL_INFO = `function screenScale(el) {
    let s = 1;
    for (let n = el; n && n !== document.documentElement; n = n.parentElement) {
      const t = getComputedStyle(n).transform;
      if (t && t !== 'none') {
        const m = t.match(/matrix(?:3d)?\\(([^)]+)\\)/);
        if (m) {
          const a = m[1].split(',').map(Number);
          if (a.length >= 16) s *= Math.hypot(a[0], a[1], a[2]);
          else if (a.length >= 6) s *= Math.hypot(a[0], a[1]);
        }
      }
    }
    return s;
  }
  function rgb(ch) {
    const m = String(ch).match(/rgba?\\((\\d+),\\s*(\\d+),\\s*(\\d+)(?:,\\s*([0-9.]+))?\\)/);
    return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : +m[4] } : null;
  }
  function info(el) {
    if (!el) return null;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return { hidden: true };
    const box = el.getBoundingClientRect();
    const col = rgb(cs.color), bg = rgb(cs.backgroundColor);
    const fs = parseFloat(cs.fontSize) * screenScale(el);
    return {
      text: (el.textContent || '').replace(/\\s+/g, ' ').trim(),
      fs, w: box.width, h: box.height,
      weight: cs.fontWeight, color: cs.color, bg: cs.backgroundColor,
      dark: !!(col && col.r < 50 && col.g < 50 && col.b < 50 && col.a > 0.8),
      badge: !!(bg && bg.r > 230 && bg.g > 230 && bg.b > 230 && bg.a > 0.6),
      inView: box.width > 0 && box.height > 0 && box.right > 0 && box.left < innerWidth && box.bottom > 0 && box.top < innerHeight,
    };
  }`;

async function measure(sel) {
  return ev(`${LABEL_INFO}
    return [...document.querySelectorAll(${JSON.stringify(sel)})].map(info);`);
}

function assertReadable(list, where) {
  const vis = (list || []).filter((x) => x && !x.hidden);
  assert.ok(vis.length > 0, 'keine Namen sichtbar (' + where + '): ' + JSON.stringify(list));
  for (const x of vis) {
    assert.ok(x.fs >= 18, 'Schrift zu klein (' + where + '): ' + JSON.stringify(x));
    assert.ok(x.dark, 'Schrift nicht schwarz (' + where + '): ' + JSON.stringify(x));
    assert.ok(x.badge, 'kein weisses Schildchen (' + where + '): ' + JSON.stringify(x));
    assert.ok(+x.weight >= 700, 'Schrift nicht fett (' + where + '): ' + JSON.stringify(x));
  }
}

await viewport(412, 915, 3);
await send('Network.setCacheDisabled', { cacheDisabled: true });
await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/puzzle.html?nocache=${Date.now()}` });
await waitFor('window.__puzzle', 20000);
await waitFor('window.__puzzle.regions.length >= 8', 15000);

await step('412x915: Namen auf allen sechs Karten lesbar (Vorschau, Ablage, gelegte Teile)', async () => {
  for (const [id, title, n, shotName] of MAPS) {
    await ev(`__puzzle.resetProgress && __puzzle.resetProgress()`);
    await ev(`document.querySelector('#pz-done') && (document.querySelector('#pz-done').hidden = true)`);
    await ev(`await __puzzle.select(${JSON.stringify(id)})`);
    await waitFor(`__puzzle.mapId === ${JSON.stringify(id)} && document.body.dataset.mode === "map"`, 20000);
    await waitFor('document.querySelectorAll(".leaflet-tile-loaded").length > 3', 20000);
    await sleep(700);
    const meta = await ev(`return { id: __puzzle.mapId, n: __puzzle.regions.length }`);
    assert.equal(meta.id, id);
    assert.equal(meta.n, n, title + ' ' + JSON.stringify(meta));
    const preview = await measure('.pz-map-label span');
    assertReadable(preview, 'Vorschau ' + title);
    if (id === 'sg') await shot('03-sg-vorschau-412x915', 400);
    if (id === 'ch') await shot('05-ch-vorschau-412x915', 400);

    await click('#pz-start');
    await waitFor('window.__puzzle.mode === "puzzle"', 25000);
    await waitFor('document.querySelectorAll("#pz-tray .pz-piece .nm").length > 0', 8000);
    await sleep(300);

    const play = await ev(`const v = document.querySelector('#pz-view').getBoundingClientRect();
      const tray = document.querySelector('#pz-tray').getBoundingClientRect();
      return { pct: v.height / innerHeight, trayH: tray.height };`);
    assert.ok(play.pct >= 0.75, 'Puzzleflaeche zu klein bei ' + title + ': ' + JSON.stringify(play));
    assert.ok(play.trayH >= 104, 'Ablage zu flach: ' + JSON.stringify(play));

    const trayNames = await measure('#pz-tray .pz-piece .nm');
    assertReadable(trayNames, 'Ablage ' + title);

    const first = await ev(`return __puzzle.state.order[0]`);
    assert.equal(await ev(`return __puzzle.placeCorrect(${JSON.stringify(first)})`), true);
    if (n > 3) {
      const second = await ev(`return __puzzle.state.order[1]`);
      await ev(`__puzzle.placeCorrect(${JSON.stringify(second)})`);
    }
    await sleep(200);
    const placed = await measure('#pz-board .pz-piece.placed .nm');
    assertReadable(placed, 'gelegt ' + title);
    const stillTray = await measure('#pz-tray .pz-piece .nm');
    if (stillTray.filter((x) => x && !x.hidden).length) assertReadable(stillTray, 'Ablage nach Legen ' + title);

    if (shotName) await shot(shotName, 500);
    else if (id === 'lerngebiet') await shot('01-lerngebiet-puzzle-412x915', 400);
    else if (id === 'zh') await shot('02-zh-puzzle-412x915', 400);
    else if (id === 'sz') await shot('07-sz-puzzle-412x915', 400);
    else if (id === 'zg') await shot('08-zg-puzzle-412x915', 400);
  }
});

await step('Keine JavaScript-Fehler in der Konsole', async () => {
  assert.equal(errors.length, 0, errors.join('\n'));
});

process.exit(finish(path.join(SHOTS, 'ergebnis-puzzle-labels.txt')) ? 1 : 0);
