// Regression: Puzzle-Tab in der unteren Leiste, lesbar, keine Ueberlappung mit Zoom +/-.
// Start: node tests/browser-map-layout.mjs
import assert from 'node:assert/strict';
import path from 'node:path';
import { launch, sleep } from './cdp.mjs';

const PORT = 18776, DBG = 19346;
const SHOTS = process.env.SHOTS_DIR || '/workspace/taxi-shots/v12';
const b = await launch({ port: PORT, dbg: DBG, shots: SHOTS, width: 412, height: 915 });
const { ev, waitFor, shot, click, viewport, step, send, center, errors, finish } = b;

async function closeIntro() {
  await ev(`document.querySelectorAll('dialog[open]').forEach((d) => d.close());`);
  await sleep(200);
}

async function layoutInfo() {
  return ev(`const R = (s) => { const e = document.querySelector(s); if (!e || e.hidden || getComputedStyle(e).display === 'none') return null; const b = e.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height }; };
    const hits = (x, y) => { const el = document.elementFromPoint(x, y); if (!el) return null;
      const a = el.closest('#btn-puzzle, .leaflet-control-zoom-in, .leaflet-control-zoom-out, .leaflet-control-zoom');
      return (a && (a.id || a.className)) || (el.id || String(el.className) || el.tagName); };
    const pz = R('#btn-puzzle'), plus = R('.leaflet-control-zoom-in'), minus = R('.leaflet-control-zoom-out'), zoom = R('.leaflet-control-zoom'), tools = R('#map-tools'), nav = R('#nav');
    const mid = (r) => r && { x: r.left + r.width/2, y: r.top + r.height/2 };
    const inView = (r) => r && r.width > 0 && r.height > 0 && r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1;
    const clash = (a, b) => !!(a && b && a.left < b.right - 2 && a.right > b.left + 2 && a.top < b.bottom - 2 && a.bottom > b.top + 2);
    const tabs = [...document.querySelectorAll('#nav .nav-btn')].map((e) => {
      const b = e.getBoundingClientRect();
      const overflow = e.scrollWidth > e.clientWidth + 1 || e.scrollHeight > e.clientHeight + 1;
      return { id: e.id || e.dataset.view, text: (e.textContent || '').replace(/\s+/g, ' ').trim(), w: b.width, h: b.height, overflow,
        inView: b.left >= -1 && b.top >= -1 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1 };
    });
    return {
      w: innerWidth, h: innerHeight, scrollW: document.documentElement.scrollWidth,
      pz, plus, minus, zoom, tools, nav, tabs,
      inView: { pz: inView(pz), plus: inView(plus), minus: inView(minus), zoom: inView(zoom), nav: inView(nav) },
      clashPzPlus: clash(pz, plus), clashPzMinus: clash(pz, minus), clashPzZoom: clash(pz, zoom),
      clashToolsZoom: clash(tools, zoom), clashNavZoom: clash(nav, zoom),
      hitPz: pz && hits(mid(pz).x, mid(pz).y),
      hitPlus: plus && hits(mid(plus).x, mid(plus).y),
      hitMinus: minus && hits(mid(minus).x, mid(minus).y),
      href: document.querySelector('#btn-puzzle') && document.querySelector('#btn-puzzle').getAttribute('href'),
      text: document.querySelector('#btn-puzzle') && document.querySelector('#btn-puzzle').textContent,
      inTools: !!(document.querySelector('#map-tools #btn-puzzle')),
      inNav: !!(document.querySelector('#nav #btn-puzzle')),
    };`);
}

await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
await waitFor('window.__taxi', 20000);
await waitFor('document.querySelectorAll(".leaflet-tile-loaded").length > 2', 20000).catch(() => {});
await sleep(600);
await ev(`document.querySelector('#dlg-intro')?.open && document.querySelector('#dlg-intro .btn')?.click()`);
await closeIntro();

const VIEWS = [
  [412, 915, 3, '01-karte-hoch-412x915'],
  [915, 412, 2, '03-karte-quer-915x412'],
  [768, 1024, 2, '05-karte-ipad-768x1024'],
  [1024, 768, 2, '06-karte-ipad-1024x768'],
];

await step('Untere Leiste: Puzzle-Tab neben den anderen, alle Tabs lesbar und mind. 48 px, Zoom frei', async () => {
  for (const [w, h, dpr, shotName] of VIEWS) {
    await viewport(w, h, dpr);
    await ev(`window.dispatchEvent(new Event('resize'))`);
    await sleep(500);
    await closeIntro();
    const r = await layoutInfo();
    assert.equal(r.inTools, false, 'Puzzle darf nicht mehr in der rechten Spalte sein: ' + JSON.stringify(r));
    assert.equal(r.inNav, true, 'Puzzle-Tab muss in #nav liegen: ' + JSON.stringify(r));
    assert.match(r.href || '', /puzzle\.html/);
    assert.match(r.text || '', /Puzzle/);
    assert.ok(r.tabs && r.tabs.length >= 6, 'Es fehlen Tabs: ' + JSON.stringify(r.tabs));
    assert.ok(r.tabs.every((x) => x.inView), 'Tab ausserhalb des Bildes: ' + JSON.stringify(r.tabs));
    assert.ok(r.scrollW <= r.w + 1, 'horizontales Ueberlaufen: ' + JSON.stringify({ scrollW: r.scrollW, w: r.w }));
    const minH = 48;
    assert.ok(r.tabs.every((x) => x.h >= minH), 'Tab zu klein: ' + JSON.stringify(r.tabs));
    if (w === 412 && h === 915) {
      assert.ok(r.tabs.every((x) => !x.overflow), 'Tab-Text laeuft ueber: ' + JSON.stringify(r.tabs));
    }
    assert.ok(r.pz && r.pz.height >= 48, 'Puzzle-Tab zu klein: ' + JSON.stringify(r.pz));
    assert.ok(r.plus && r.plus.height >= 44 && r.minus && r.minus.height >= 44, 'Zoom-Knoepfe zu klein: ' + JSON.stringify({ plus: r.plus, minus: r.minus }));
    assert.ok(r.inView.pz && r.inView.plus && r.inView.minus && r.inView.nav, 'etwas liegt ausserhalb des Bildes: ' + JSON.stringify(r.inView));
    assert.equal(r.clashPzPlus, false, 'Puzzle ueberlappt Zoom-Plus: ' + JSON.stringify(r));
    assert.equal(r.clashPzMinus, false, 'Puzzle ueberlappt Zoom-Minus: ' + JSON.stringify(r));
    assert.equal(r.clashPzZoom, false, 'Puzzle ueberlappt Zoom-Leiste: ' + JSON.stringify(r));
    assert.equal(r.clashNavZoom, false, 'Leiste ueberlappt Zoom: ' + JSON.stringify(r));
    assert.equal(r.clashToolsZoom, false, 'rechte Spalte ueberlappt Zoom: ' + JSON.stringify(r));
    assert.ok(/btn-puzzle|Puzzle/.test(String(r.hitPz)), 'Puzzle-Tab ist verdeckt: ' + JSON.stringify(r.hitPz));
    assert.ok(/leaflet-control-zoom-in|zoom-in/.test(String(r.hitPlus)), 'Zoom-Plus ist verdeckt: ' + JSON.stringify(r.hitPlus));
    assert.ok(/leaflet-control-zoom-out|zoom-out/.test(String(r.hitMinus)), 'Zoom-Minus ist verdeckt: ' + JSON.stringify(r.hitMinus));
    await shot(shotName, 400);
  }
  await viewport(412, 915, 3);
  await ev(`window.dispatchEvent(new Event('resize'))`);
  await sleep(400);
  await closeIntro();
  await shot('02-karte-unten-412x915', 300);
});

await step('Zoom + und − sind klickbar und aendern die Kartenstufe', async () => {
  await viewport(412, 915, 3);
  await ev(`window.dispatchEvent(new Event('resize'))`);
  await sleep(400);
  await closeIntro();
  const before = await ev(`return __taxi.map.getZoom()`);
  assert.ok(typeof before === 'number', 'Kartenzoom nicht lesbar: ' + before);
  await click('.leaflet-control-zoom-in');
  await sleep(400);
  const mid = await ev(`return __taxi.map.getZoom()`);
  assert.ok(mid > before, `Zoom+ wirkte nicht: ${before} -> ${mid}`);
  await click('.leaflet-control-zoom-out');
  await sleep(400);
  const after = await ev(`return __taxi.map.getZoom()`);
  assert.ok(after < mid, `Zoom− wirkte nicht: ${mid} -> ${after}`);
});

await step('Bezirk-Horgen-Knopf und Filter ueberdecken weder Werkzeuge, Zoom noch untere Leiste (alle Ansichten)', async () => {
  for (const [w, h, dpr] of VIEWS) {
    await viewport(w, h, dpr);
    await ev(`window.dispatchEvent(new Event('resize'))`);
    await sleep(500);
    await closeIntro();
    const probe = `const R = (s) => { const e = document.querySelector(s); if (!e || e.hidden || getComputedStyle(e).display === 'none') return null; const b = e.getBoundingClientRect(); return { left: b.left, top: b.top, right: b.right, bottom: b.bottom, width: b.width, height: b.height }; };
      const clash = (a, b) => !!(a && b && a.left < b.right - 2 && a.right > b.left + 2 && a.top < b.bottom - 2 && a.bottom > b.top + 2);
      const btn = R('#btn-horgen'), f = R('#horgen-filter'), tools = R('#map-tools'), zoom = R('.leaflet-control-zoom'), nav = R('#nav');
      return { btn, f, nav, w: innerWidth, h: innerHeight, c: { bt: clash(btn, tools), bz: clash(btn, zoom), bn: clash(btn, nav), ft: clash(f, tools), fz: clash(f, zoom), fn: clash(f, nav) } };`;
    const a = await ev(probe);
    assert.ok(a.btn && a.btn.width >= 44 && a.btn.height >= 44, 'Horgen-Knopf fehlt/zu klein: ' + JSON.stringify(a));
    assert.ok(a.btn.left >= 0 && a.btn.right <= a.w && a.btn.bottom <= a.h, 'Horgen-Knopf ausserhalb: ' + JSON.stringify(a.btn));
    assert.ok(!a.c.bt && !a.c.bz && !a.c.bn, 'Horgen-Knopf ueberdeckt etwas: ' + JSON.stringify(a.c));
    await click('#btn-horgen'); await waitFor('!document.querySelector("#horgen-filter").hidden', 5000);
    const o = await ev(probe);
    assert.ok(o.f && o.f.left >= 0 && o.f.right <= o.w && o.f.bottom <= o.nav.top + 1, 'Filter ausserhalb/unter Leiste: ' + JSON.stringify(o));
    assert.ok(!o.c.ft && !o.c.fz && !o.c.fn, 'Filter ueberdeckt etwas ' + w + 'x' + h + ': ' + JSON.stringify(o.c));
    await click('#hf-close'); await sleep(200);
  }
  await viewport(412, 915, 3);
  await ev(`window.dispatchEvent(new Event('resize'))`);
  await sleep(300);
});

await step('Puzzle-Knopf oeffnet die eigenstaendige Puzzle-Seite (Manifest Taxi-Puzzle)', async () => {
  await viewport(412, 915, 3);
  await closeIntro();
  await click('#btn-puzzle');
  await waitFor('document.body.id === "puzzle" && window.__puzzle', 15000);
  const r = await ev(`return {
    path: location.pathname, title: document.title, bodyId: document.body.id,
    hasSelect: !!document.querySelector('#pz-map-select'),
    manifest: document.querySelector('link[rel=manifest]')?.getAttribute('href') || '',
    apple: document.querySelector('meta[name=apple-mobile-web-app-title]')?.content || '',
    back: document.querySelector('#pz-back')?.getAttribute('href') || ''
  }`);
  assert.equal(r.path, '/puzzle.html');
  assert.equal(r.bodyId, 'puzzle');
  assert.equal(r.hasSelect, true);
  assert.match(r.manifest, /puzzle\.webmanifest/);
  assert.equal(r.apple, 'Taxi-Puzzle');
  assert.match(r.back, /index\.html/);
  assert.match(r.title, /Puzzle/);
  await shot('04-puzzle-seite', 500);
});

await step('Keine JavaScript-Fehler in der Konsole', async () => {
  const bad = errors.filter((e) => !/favicon|tile\.openstreetmap|Failed to load resource/.test(String(e)));
  assert.deepEqual(bad, [], bad.join('\n'));
});

process.exit(finish(path.join(SHOTS, 'ergebnis-map-layout.txt')) ? 1 : 0);
