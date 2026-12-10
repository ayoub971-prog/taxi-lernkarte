// Browser-Test «Bezirk Horgen»: Liste je Gemeinde, Abzeichen (Zoom, Ausduennen, Filter, Name per Tipp), hervorgehobene Strassen
// (Pastellfarben, 6 px, Deckkraft 0.5, Name wiederholt entlang der Linie ab Zoom 14, Hausnummern ab Zoom 17, Filter), alle Quizarten, Lernstand in localStorage.
// Start: node tests/browser-horgen.mjs      Screenshots: /workspace/taxi-shots/horgen (oder SHOTS_DIR), Format 412x915.
import assert from 'node:assert/strict';
import { launch, sleep } from './cdp.mjs';

const PORT = 18781, DBG = 19351;
const SHOTS = process.env.SHOTS_DIR || '/workspace/taxi-shots/horgen';
const b = await launch({ port: PORT, dbg: DBG, shots: SHOTS, width: 412, height: 915 });
const { ev, waitFor, shot, click, clickAt, center, viewport, step, send, errors, finish } = b;

const T = '__taxi';
const view = (lat, lng, z) => ev(`${T}.map.setView([${lat}, ${lng}], ${z}, { animate: false }); await new Promise((r) => setTimeout(r, 900)); return ${T}.map.getZoom()`);
const rectsOf = (sel) => ev(`return [...document.querySelectorAll(${JSON.stringify(sel)})].map((e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height, c: e.dataset.c, txt: (e.textContent || '').trim() }; })`);
const overlap = (a, c, m = 1) => Math.min(a.r, c.r) - Math.max(a.l, c.l) > m && Math.min(a.b, c.b) - Math.max(a.t, c.t) > m;
const pageOf = (lat, lng) => ev(`const p = ${T}.map.latLngToContainerPoint([${lat}, ${lng}]); const r = ${T}.map.getContainer().getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }`);
const progressKeys = () => ev(`return Object.keys(JSON.parse(localStorage.getItem('taxi-lernkarte-v1')).progress)`);
const cardText = () => ev(`return document.querySelector('#quiz-card').innerText`);

await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` });
await waitFor('window.__taxi', 20000);
await waitFor('document.querySelector("#dlg-intro").open', 10000); await click('#dlg-intro .btn'); await waitFor('!document.querySelector("#dlg-intro").open');
await waitFor(`${T}.horgen.isLoaded()`, 10000);

// ------------------------------------------------------------ Liste, Reihenfolge, Korrekturen
await step('Üben: Knopf «Bezirk Horgen lernen» gross; Panel mit 9 Gemeinden, Wädenswil zuerst und offen', async () => {
  await click('#nav [data-view=quiz]');
  const btn = await center('#btn-horgen-open'); assert.ok(btn.h >= 48, 'Knopf zu klein');
  await shot('01-ueben-menue', 300);
  await click('#btn-horgen-open'); await waitFor('!document.querySelector("#panel-horgen").hidden');
  const r = await ev(`const ds = [...document.querySelectorAll('#hg-list details.hg-gem')];
    return { n: ds.length, first: ds[0].querySelector('summary b').textContent, open: ds[0].open, second: ds[1].querySelector('summary b').textContent, names: ds.map((d) => d.querySelector('summary b').textContent),
      ziele: ds[0].querySelectorAll('ul.list')[0].children.length, str: ds[0].querySelectorAll('ul.list')[1].children.length,
      fs: parseFloat(getComputedStyle(ds[0].querySelector('.item .name')).fontSize), h: ds[0].querySelector('.item').getBoundingClientRect().height, scrollW: document.documentElement.scrollWidth, w: innerWidth,
      nav: document.querySelector('#nav .nav-btn[data-view=quiz]').matches('#app[data-view=horgen] .nav-btn') };`);
  assert.equal(r.n, 10, JSON.stringify(r)); // 9 Gemeinden + Verbindungen
  assert.match(r.first, /1\. Wädenswil/); assert.equal(r.open, true); assert.match(r.second, /2\. Horgen/);
  assert.ok(r.ziele >= 10 && r.str >= 8, JSON.stringify(r)); assert.ok(r.fs >= 16 && r.h >= 56, JSON.stringify(r)); assert.ok(r.scrollW <= r.w + 1);
  assert.ok(r.names.slice(0, 9).join('|').includes('9. Rüschlikon'));
  await shot('02-horgen-panel', 400);
  await ev(`document.querySelector('#panel-horgen').scrollTo(0, 600)`); await shot('03-horgen-liste-waedenswil', 300);
});

await step('Korrekturen an Ayoubs Liste sind sichtbar (Spital Thalwil gestrichen, Bahnhof Gattikon → Langnau, Burghalden → Richterswil)', async () => {
  await ev(`document.querySelector('#hg-kor').open = true; document.querySelector('#hg-kor').scrollIntoView()`);
  const t = await ev(`return document.querySelector('#hg-kor').innerText`);
  assert.match(t, /Spital Thalwil/); assert.match(t, /Gattikon/); assert.match(t, /Burghalden/); assert.match(t, /Hirzelstrasse/); assert.match(t, /Spital Wädenswil/);
  await shot('04-horgen-korrekturen', 300);
  const d = await ev(`const D = ${T}.horgen.data(); const z = Object.fromEntries(D.ziele.map((x) => [x.id, x.gem])); return { gat: z['l-bahnhof'], burg: z['r-burghalden'], sih: z['l-sihlwald'], oberd: z['w-oberdorf'], gemeinden: D.gemeinden.length, hirzelstr: D.strassen.find((s) => s.name === 'Hirzelstrasse')?.gem, thalSpital: D.ziele.some((x) => /Spital/.test(x.name) && x.gem === 'thalwil') }`);
  assert.deepEqual(d, { gat: 'langnau', burg: 'richterswil', sih: 'horgen', oberd: 'waedenswil', gemeinden: 9, hirzelstr: 'waedenswil', thalSpital: false });
});

// ------------------------------------------------------------ Karte: Pins, Knopf, Filter, Legende
await step('Karte: Gemeinde Wädenswil lernen → 13 Pins, Strassen gefärbt; Horgen-Knopf links oben ohne Überdeckung', async () => {
  await ev(`document.querySelector('#hg-gem').value = 'waedenswil'; document.querySelector('#hg-gem').dispatchEvent(new Event('change'))`);
  await ev(`document.querySelector('#panel-horgen').scrollTo(0, 0)`);
  await click('#hg-lernen'); await waitFor(`${T}.map.getZoom() >= 12 && document.querySelectorAll('#map path.hg-street').length > 3`, 15000);
  await sleep(2000);
  const inView = await ev(`const m = document.querySelector('#map').getBoundingClientRect(); return [...document.querySelectorAll('#map path.hg-street')].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 4 && b.right > m.left && b.left < m.right && b.bottom > m.top && b.top < m.bottom; }).length`);
  assert.ok(inView >= 3, 'Strassen im Bild: ' + inView);
  const r = await ev(`const R = (s) => { const e = document.querySelector(s); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
    return { pins: document.querySelectorAll('#map .pin').length, btn: R('#btn-horgen'), tools: R('#map-tools'), zoom: R('.leaflet-control-zoom'), nav: R('#nav'), chip: document.querySelector('#chips .chip[data-f=horgen]').className, z: ${T}.map.getZoom() };`);
  assert.equal(r.pins, 13, JSON.stringify(r)); assert.ok(r.btn && r.btn.w >= 48 && r.btn.h >= 48 && r.btn.l < 30 && r.btn.t < 30, JSON.stringify(r.btn));
  assert.ok(!overlap(r.btn, r.tools) && !overlap(r.btn, r.zoom) && !overlap(r.btn, r.nav));
  await shot('05-karte-waedenswil-strassen', 500);
});

await step('Filter + Legende: 9 Kategorien mit Abzeichen, im Bild, keine Überdeckung mit Werkzeugen und Navigation', async () => {
  await click('#btn-horgen'); await waitFor('!document.querySelector("#horgen-filter").hidden');
  const r = await ev(`const R = (e) => { const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
    const f = document.querySelector('#horgen-filter'), cats = [...document.querySelectorAll('#horgen-cats .hg-cat')];
    return { f: R(f), tools: R(document.querySelector('#map-tools')), nav: R(document.querySelector('#nav')), n: cats.length, small: cats.filter((c) => c.getBoundingClientRect().height < 44).length,
      names: cats.map((c) => c.textContent.trim()), codes: cats.map((c) => c.querySelector('.hbadge').textContent), w: innerWidth, h: innerHeight, pressed: cats.map((c) => c.getAttribute('aria-pressed')) };`);
  assert.equal(r.n, 9); assert.equal(r.small, 0); assert.ok(r.f.l >= 0 && r.f.r <= r.w && r.f.b <= r.nav.t, JSON.stringify(r.f)); assert.ok(!overlap(r.f, r.tools), 'Filter überdeckt Werkzeuge');
  assert.equal(await ev(`return document.querySelector('#hf-housenr').checked`), true, 'Hausnummern standardmässig an');
  for (const nm of ['Spital', 'Bahnhof', 'Altersheim', 'Hotel', 'Gemeindehaus', 'Schule', 'Einkauf', 'Polizei', 'Fähre']) assert.ok(r.names.some((x) => x.includes(nm)), nm);
  assert.ok(r.codes.includes('H') && r.codes.includes('AH'));
  await shot('06-filter-legende', 400);
  await click('#hf-close'); assert.equal(await ev(`return document.querySelector('#horgen-filter').hidden`), true);
});

// ------------------------------------------------------------ Abzeichen
await step('Abzeichen: erst ab Zoom 14, dann runde Badges (H, AH, Hotel …) mit dezenten Farben', async () => {
  await ev(`${T}.setFilter('alle', false)`);
  await view(47.2625, 8.5930, 13); await ev(`await ${T}.horgen.loadPoi(); ${T}.horgen.render()`); await sleep(500);
  assert.equal((await rectsOf('#map .hbadge')).length, 0, 'bei Zoom 13 keine Abzeichen');
  await view(47.2625, 8.5930, 14.5); await sleep(500);
  const at14 = await rectsOf('#map .hbadge'); assert.ok(at14.length >= 3, 'ab Zoom 14.5 Abzeichen: ' + at14.length);
  const r = await ev(`const e = document.querySelector('#map .hbadge'); const cs = getComputedStyle(e); return { w: e.getBoundingClientRect().width, br: cs.borderRadius, bg: cs.backgroundColor, bd: cs.borderTopColor, fs: parseFloat(getComputedStyle(e.querySelector('span')).fontSize) };`);
  assert.ok(r.w >= 24 && r.w <= 32, JSON.stringify(r)); assert.ok(parseFloat(r.br) >= 12); assert.ok(r.fs >= 12);
  await shot('07-abzeichen-horgen-zoom14', 300);
  await view(47.2625, 8.5930, 16); await sleep(500); await shot('08-abzeichen-horgen-zoom16', 300);
});

await step('Abzeichen werden bei Dichte ausgedünnt: nie überlappend; weit weg weniger als vorhanden, nah dran alle', async () => {
  const stat = {};
  for (const z of [14, 15, 16, 17.5]) {
    if (z === 17.5) await view(47.3223, 8.5506, z); else await view(47.2625, 8.5930, z); await sleep(400);
    const rs = await rectsOf('#map .hbadge');
    stat[z] = await ev(`const bnd = ${T}.map.getBounds(); const avail = ${T}.horgen.poi().filter((p) => bnd.contains([p.la, p.lo]) && p.c !== 'schule').length; return { avail, shown: document.querySelectorAll('#map .hbadge').length }`);
    for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) assert.ok(!overlap(rs[i], rs[j], 4), `Zoom ${z}: Abzeichen überlappen ${rs[i].c}/${rs[j].c}`);
  }
  assert.ok(stat[14].shown < stat[14].avail, 'Zoom 14: ausgedünnt ' + JSON.stringify(stat));
  assert.ok(stat[14].shown <= 90 && stat[17.5].shown >= 1 && stat[17.5].shown <= stat[17.5].avail, JSON.stringify(stat));
  await view(47.3, 8.55, 14); await sleep(500); await shot('09a-abzeichen-dicht-zoom14', 300);
});

await step('Abzeichen und Pins kollidieren nicht (Pins gesetzt: See-Spital-Gegend)', async () => {
  await ev(`${T}.setFilter('horgen', false)`);
  await view(47.2625, 8.5930, 16); await sleep(500);
  const badges = await rectsOf('#map .hbadge'), pins = await rectsOf('#map .pin .pin-dot');
  assert.ok(pins.length >= 3);
  for (const bd of badges) for (const p of pins) assert.ok(!overlap(bd, p, 2), `Abzeichen ${bd.c} überdeckt einen Pin`);
  await shot('09-abzeichen-mit-pins', 300);
  await ev(`${T}.setFilter('alle', false)`);
});

await step('Abzeichen antippen zeigt den Namen; Kategorien lassen sich ausschalten', async () => {
  await view(47.3223, 8.5506, 16.5); await sleep(600);
  const hp = await ev(`const e = [...document.querySelectorAll('#map .hbadge')].find((x) => x.dataset.c === 'spital'); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }`);
  assert.ok(hp, 'Spital-Abzeichen sichtbar'); await clickAt(hp.x, hp.y); await waitFor('document.querySelector(".leaflet-popup-content")');
  const t = await ev(`return document.querySelector('.leaflet-popup-content').innerText`); assert.match(t, /Klinik|Sanatorium/); assert.match(t, /Spital · Kilchberg/);
  await shot('10-abzeichen-popup-spital', 300);
  await ev(`${T}.map.closePopup()`);
  await click('#btn-horgen'); await click('#horgen-cats [data-c=spital]'); await sleep(300);
  assert.equal((await rectsOf('#map .hbadge')).filter((x) => x.c === 'spital').length, 0);
  assert.equal(await ev(`return JSON.parse(localStorage.getItem('taxi-lernkarte-v1')).settings.hgCats.spital`), false);
  await shot('11-filter-spital-aus', 300);
  await click('#horgen-cats [data-c=spital]'); await click('#hf-close');
});

await step('Filter: Altersheime, Spitäler und Hotels aus OSM im ganzen Bezirk vorhanden', async () => {
  const c = await ev(`const p = ${T}.horgen.poi(); const n = {}; for (const x of p) n[x.c] = (n[x.c] || 0) + 1; return { n, gem: [...new Set(p.filter((x) => x.c === 'altersheim').map((x) => x.g))].length, hotelG: [...new Set(p.filter((x) => x.c === 'hotel').map((x) => x.g))].length }`);
  assert.ok(c.n.altersheim >= 15 && c.n.hotel >= 8 && c.n.spital >= 1 && c.n.bahnhof >= 15 && c.n.gemeindehaus >= 8 && c.n.polizei >= 5 && c.n.schule >= 20 && c.n.einkauf >= 2 && c.n.faehre >= 1, JSON.stringify(c));
  assert.ok(c.gem >= 5 && c.hotelG >= 5, JSON.stringify(c));
});

// ------------------------------------------------------------ Strassen
await step('Strassen: Pastelltöne, 6 px, Deckkraft 0.5, mehrere Farben; erst ab Zoom 12', async () => {
  await view(47.2625, 8.6, 11); await sleep(300);
  assert.equal(await ev(`return document.querySelectorAll('#map path.hg-street').length`), 0, 'bei Zoom 11 keine Strassen');
  await view(47.2625, 8.5930, 15); await waitFor(`document.querySelectorAll('#map path.hg-street').length > 3`, 10000); await sleep(400);
  const r = await ev(`const ps = [...document.querySelectorAll('#map path.hg-street')].map((p) => ({ w: parseFloat(p.getAttribute('stroke-width')), o: parseFloat(p.getAttribute('stroke-opacity')), c: p.getAttribute('stroke') }));
    return { n: ps.length, ws: [...new Set(ps.map((p) => p.w))], os: [...new Set(ps.map((p) => p.o))], cols: [...new Set(ps.map((p) => p.c))] };`);
  assert.deepEqual(r.ws, [6]); assert.deepEqual(r.os, [0.5]); assert.ok(r.cols.length >= 3 && r.cols.length <= 6, JSON.stringify(r));
  const pal = ['#d9737a', '#5b8fd0', '#6fae6a', '#d9a441', '#9b7cc4', '#3fa7a0'];
  assert.ok(r.cols.every((c) => pal.includes(c)), JSON.stringify(r));
  const d = await ev(`const D = ${T}.horgen.data(); const cols = {}; for (const g of D.gemeinden) { const ss = D.strassen.filter((s) => s.gem === g.id); for (let i = 1; i < ss.length; i++) if (ss[i].color === ss[i - 1].color) return 'gleiche Farbe nebeneinander in ' + g.id; } return 'ok'`);
  assert.equal(d, 'ok');
  await shot('12-strassen-horgen-zoom15', 300);
});

await step('Strassen-Namen: ab Zoom 14, wiederholt entlang der Linie, gross, lesbar, nicht überlappend', async () => {
  await view(47.2625, 8.5930, 13); await sleep(400);
  assert.equal(await ev(`return document.querySelectorAll('#map .hg-lbl').length`), 0, 'bei Zoom 13 keine Namen');
  await view(47.2595, 8.6000, 14.2); await sleep(600);
  const at14 = await ev(`const ls = [...document.querySelectorAll('#map .hg-lbl')].map((e) => { const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { t: e.textContent.trim(), w: b.width, h: b.height, fs: parseFloat(cs.fontSize), sh: cs.textShadow !== 'none', l: b.left, tp: b.top, r: b.right, b: b.bottom }; }); return ls;`);
  assert.ok(at14.length >= 2, 'ab Zoom 14 Namen: ' + at14.length);
  assert.ok(at14.every((x) => x.fs >= 15 && x.sh), JSON.stringify(at14.slice(0, 3)));
  const counts = {}; for (const x of at14) counts[x.t] = (counts[x.t] || 0) + 1;
  assert.ok(Object.values(counts).some((n) => n >= 2) || at14.filter((x) => /Seestrasse|Alte Landstrasse/.test(x.t)).length >= 2, 'Namen nicht wiederholt: ' + JSON.stringify(counts));
  for (let i = 0; i < at14.length; i++) for (let j = i + 1; j < at14.length; j++) assert.ok(!(Math.min(at14[i].r, at14[j].r) - Math.max(at14[i].l, at14[j].l) > 6 && Math.min(at14[i].b, at14[j].b) - Math.max(at14[i].tp, at14[j].tp) > 6), `Namen überlappen: ${at14[i].t}/${at14[j].t}`);
  await shot('13-strassen-namen-wiederholt-zoom14', 400);
  await view(47.2625, 8.5930, 16); await sleep(500);
  const r = await ev(`const ls = [...document.querySelectorAll('#map .hg-lbl')].map((e) => { const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { t: e.textContent.trim(), w: b.width, h: b.height, fs: parseFloat(cs.fontSize), sh: cs.textShadow !== 'none', l: b.left, tp: b.top, r: b.right, b: b.bottom }; }); return ls;`);
  assert.ok(r.length >= 3, 'bei Zoom 16 mehr Namen: ' + r.length);
  assert.ok(r.every((x) => x.fs >= 15 && x.sh));
  const c2 = {}; for (const x of r) c2[x.t] = (c2[x.t] || 0) + 1;
  assert.ok(Object.values(c2).some((n) => n >= 2), 'bei Zoom 16 wiederholt: ' + JSON.stringify(c2));
  for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) assert.ok(!(Math.min(r[i].r, r[j].r) - Math.max(r[i].l, r[j].l) > 6 && Math.min(r[i].b, r[j].b) - Math.max(r[i].tp, r[j].tp) > 6), `Namen überlappen: ${r[i].t}/${r[j].t}`);
  await shot('13b-strassen-namen-zoom16', 300);
});

await step('Tippen auf eine Strasse zeigt Name und Gemeinde', async () => {
  const s = await ev(`const D = ${T}.horgen.data(); const s = D.strassen.find((x) => x.gem === 'horgen' && x.name === 'Asylstrasse'); const ch = ${T}.horgen.geo().ketten[s.id][0]; const m = ch[Math.floor(ch.length / 2)]; return { lat: m[0], lng: m[1] }`);
  await view(s.lat, s.lng, 16); await sleep(500);
  const p = await pageOf(s.lat, s.lng); await clickAt(p.x, p.y); await waitFor('document.querySelector(".leaflet-popup-content")');
  const t = await ev(`return document.querySelector('.leaflet-popup-content').innerText`);
  assert.match(t, /Asylstrasse/); assert.match(t, /Horgen/);
  await shot('14-strasse-popup', 300); await ev(`${T}.map.closePopup()`);
});

await step('Filter «Strassen färben» schaltet die Linien und Namen aus und wieder ein', async () => {
  await click('#btn-horgen'); await click('#hf-streets'); await sleep(400);
  assert.equal(await ev(`return document.querySelectorAll('#map path.hg-street').length + document.querySelectorAll('#map .hg-lbl').length`), 0);
  await shot('15-strassen-aus', 300);
  await click('#hf-streets'); await sleep(500);
  assert.ok((await ev(`return document.querySelectorAll('#map path.hg-street').length`)) > 3);
  await click('#hf-close');
});


await step('Hausnummern: erst ab Zoom 17, klein und lesbar; Anfang/Ende hervorgehoben; Antippen zeigt die Adresse', async () => {
  await ev(`${T}.horgen.loadHouses()`); await waitFor(`${T}.horgen.houses() && ${T}.horgen.houses().length > 100`, 15000);
  await view(47.2627, 8.5900, 16); await sleep(400);
  assert.equal(await ev(`return document.querySelectorAll('#map .hg-nr').length`), 0, 'bei Zoom 16 keine Hausnummern');
  await view(47.2627, 8.5900, 17.4); await sleep(800);
  const r = await ev(`const ns = [...document.querySelectorAll('#map .hg-nr')].map((e) => { const b = e.getBoundingClientRect(); const cs = getComputedStyle(e); return { t: e.textContent.trim(), end: e.classList.contains('end'), fs: parseFloat(cs.fontSize), sh: cs.textShadow !== 'none' || cs.backgroundColor !== 'rgba(0, 0, 0, 0)', l: b.left, tp: b.top, r: b.right, b: b.bottom, fw: cs.fontWeight }; });
    return { n: ns.length, ends: ns.filter((x) => x.end).length, fs: ns.map((x) => x.fs), all: ns, total: ${T}.horgen.houses().length };`);
  assert.ok(r.n >= 8, 'Nummern sichtbar: ' + JSON.stringify({ n: r.n, ends: r.ends, total: r.total }));
  assert.ok(r.all.every((x) => x.fs >= 11 && x.t.length > 0));
  assert.ok(r.total >= 4000);
  for (let i = 0; i < r.all.length; i++) for (let j = i + 1; j < r.all.length; j++) {
    const a = r.all[i], c = r.all[j];
    assert.ok(!(Math.min(a.r, c.r) - Math.max(a.l, c.l) > 3 && Math.min(a.b, c.b) - Math.max(a.tp, c.tp) > 3), `Nummern überlappen: ${a.t}/${c.t}`);
  }
  await shot('30-hausnummern-zoom17', 400);
  // eine Nummer in der Kartenmitte antippen
  const tgt = await ev(`const mapR = document.querySelector('#map').getBoundingClientRect(), navT = document.querySelector('#nav').getBoundingClientRect().top;
    const ns = [...document.querySelectorAll('#map .hg-nr')].map((e) => { const b = e.getBoundingClientRect(); return { e, t: e.textContent.trim(), x: (b.left+b.right)/2, y: (b.top+b.bottom)/2, b }; })
      .filter((x) => x.y > mapR.top + 80 && x.y < navT - 20 && x.x > mapR.left + 20 && x.x < mapR.right - 20);
    const mid = ns.sort((a, b) => Math.hypot(a.x - innerWidth/2, a.y - innerHeight/2) - Math.hypot(b.x - innerWidth/2, b.y - innerHeight/2))[0];
    return mid ? { x: mid.x, y: mid.y, t: mid.t } : null;`);
  assert.ok(tgt, 'keine tippbare Nummer im Bild');
  await clickAt(tgt.x, tgt.y); await waitFor('document.querySelector(".leaflet-popup-content")', 5000);
  const pop = await ev(`return document.querySelector('.leaflet-popup-content').innerText`);
  assert.match(pop, new RegExp(tgt.t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
  assert.match(pop, /Horgen|Wädenswil|Thalwil|Richterswil|Adliswil|Oberrieden|Kilchberg|Rüschlikon|Langnau/);
  await ev(`${T}.map.closePopup()`);
});

await step('Filter «Hausnummern» schaltet die Nummern aus und wieder ein (standardmässig an)', async () => {
  await view(47.2627, 8.5900, 17.4); await sleep(400);
  await click('#btn-horgen'); await waitFor('!document.querySelector("#horgen-filter").hidden');
  assert.equal(await ev(`return document.querySelector('#hf-housenr').checked`), true);
  await shot('31-filter-hausnummern', 400);
  await click('#hf-housenr'); await sleep(400);
  assert.equal(await ev(`return document.querySelectorAll('#map .hg-nr').length`), 0, 'ausgeschaltet');
  await click('#hf-housenr'); await sleep(500);
  assert.ok((await ev(`return document.querySelectorAll('#map .hg-nr').length`)) >= 8, 'wieder an');
  await click('#hf-close');
});

// ------------------------------------------------------------ Quiz
const startFromPanel = async (btn, gem = '') => {
  await ev(`document.querySelector('#hg-gem').value = ${JSON.stringify(gem)}; document.querySelector('#hg-count').value = '5';`);
  await click('#nav [data-view=quiz]'); await click('#btn-horgen-open'); await waitFor('!document.querySelector("#panel-horgen").hidden');
  await ev(`document.querySelector('#hg-gem').value = ${JSON.stringify(gem)}; document.querySelector('#hg-gem').dispatchEvent(new Event('change')); document.querySelector('#panel-horgen').scrollTo(0, 0)`);
  await click(btn); await waitFor('!document.querySelector("#quiz-card").hidden');
};
const finishRound = async () => {
  for (let i = 0; i < 6; i++) { if ((await cardText()).includes('richtig (')) return; const nx = await ev(`return [...document.querySelectorAll('#quiz-card .btn.primary')].map((e) => e.textContent)`); if (nx.length) await click('#quiz-card .btn.primary'); await sleep(250); }
};

await step('Quiz «Wo ist …?» auf der Karte (Bezirk Horgen), Lernstand wird gespeichert', async () => {
  await startFromPanel('#hg-wo', 'horgen');
  assert.match(await ev(`return document.querySelector('#banner').innerText`), /Wo ist /);
  for (let i = 0; i < 5; i++) {
    await waitFor('!document.querySelector("#quiz-card").hidden');
    const t = await ev(`const q = ${T}.quiz.state().q.items[${T}.quiz.state().q.i].place; return { lat: q.lat, lng: q.lng, id: q.id, horgen: !!q.horgen }`);
    const p = await pageOf(t.lat, t.lng); await clickAt(p.x, p.y);
    await waitFor('document.querySelector("#quiz-card .qfb")'); if (i === 0) await shot('16-quiz-wo-feedback', 300);
    await click('#quiz-card .btn.primary'); await sleep(300);
  }
  const k = await progressKeys(); assert.ok(k.length >= 3); assert.ok(await ev(`return ${T}.horgen.poolFor('horgen').some((p) => ${JSON.stringify(k)}.includes(p.id))`));
  await ev(`${T}.quiz.stop()`);   // Fokus: untere Leiste ist waehrend der Quiz-Runde ausgeblendet -> Runde zuerst beenden
});

await step('Quiz «Welcher Ort?» im Bezirk: Optionen nur aus dem Bezirk', async () => {
  await startFromPanel('#hg-name', 'horgen');
  const r = await ev(`const pool = ${T}.horgen.poolFor('horgen').map((p) => p.label || p.name); return { opts: [...document.querySelectorAll('#quiz-card .opt')].map((o) => o.textContent), pool }`);
  assert.equal(r.opts.length, 4); assert.ok(r.opts.every((o) => r.pool.includes(o)), JSON.stringify(r.opts));
  await shot('17-quiz-welcher-ort', 300); await ev(`${T}.quiz.stop()`);
});

await step('Quiz «In welcher Gemeinde …?»: Strassen und Ziele, richtige und falsche Antwort', async () => {
  await startFromPanel('#hg-gemq', '');
  const qt = await ev(`return document.querySelector('#quiz-card .qtext').innerText`); assert.match(qt, /In welcher Gemeinde/);
  await shot('18-quiz-gemeinde-frage', 300);
  for (let i = 0; i < 5; i++) {
    const it = await ev(`const h = ${T}.horgen.state().run; return { gem: h.items[h.i].gem, i: h.i }`);
    const wrongI = i === 1;   // eine Frage bewusst falsch
    const opts = await ev(`return [...document.querySelectorAll('#quiz-card .opt')].map((o) => o.dataset.id)`);
    assert.equal(opts.length, 4); assert.ok(opts.includes(it.gem));
    await click(`#quiz-card .opt[data-id="${wrongI ? opts.find((o) => o !== it.gem) : it.gem}"]`);
    await waitFor('document.querySelector("#quiz-card .qfb")');
    const fb = await ev(`return document.querySelector('#quiz-card .qfb').className`); assert.match(fb, wrongI ? /bad/ : /good/);
    assert.equal(await ev(`return document.querySelectorAll('#quiz-card .opt.right').length`), 1);
    if (i === 0) await shot('19-quiz-gemeinde-richtig', 300);
    await click('#quiz-card .btn.primary'); await sleep(250);
  }
  assert.match(await cardText(), /von 5 richtig/); await shot('20-quiz-gemeinde-ergebnis', 300);
  assert.ok((await progressKeys()).some((k) => k.startsWith('gem:')));
  await ev(`${T}.quiz.stop()`);
});

await step('Quiz «Zeig mir die Strasse»: Treffer wird rot markiert (mit Name), Fehltipp zeigt Abstand', async () => {
  await startFromPanel('#hg-str', 'horgen');
  const banner = await ev(`return document.querySelector('#banner').innerText`); assert.match(banner, /Zeig mir (die|den) /);
  const it = await ev(`const h = ${T}.horgen.state().run; const s = h.items[h.i].s; const ch = ${T}.horgen.geo().ketten[s.id].slice().sort((a, b) => b.length - a.length)[0]; const m = ch[Math.floor(ch.length / 2)]; return { lat: m[0], lng: m[1], name: s.name }`);
  await shot('21-quiz-strasse-frage', 300);
  const p = await pageOf(it.lat, it.lng); await clickAt(p.x, p.y);
  await waitFor('document.querySelector("#quiz-card .qfb")');
  const r = await ev(`return { fb: document.querySelector('#quiz-card .qfb').className + ' ' + document.querySelector('#quiz-card .qfb').innerText, hi: document.querySelectorAll('#map path.hg-hi').length, lbl: document.querySelectorAll('#map .hg-lbl.hi').length, stroke: document.querySelector('#map path.hg-hi')?.getAttribute('stroke') }`);
  assert.match(r.fb, /good/); assert.match(r.fb, /Treffer/); assert.ok(r.hi >= 1 && r.lbl >= 1, JSON.stringify(r)); assert.equal(r.stroke, '#e53935');
  await shot('22-quiz-strasse-markiert', 400);
  await click('#quiz-card .btn.primary'); await sleep(300);
  // Fehltipp: weit weg (Zürichsee-Mitte)
  const q2 = await ev(`const h = ${T}.horgen.state().run; return h.items[h.i].s.name`);
  const far = await pageOf(47.30, 8.62); await clickAt(far.x, far.y);
  await waitFor('document.querySelector("#quiz-card .qfb")');
  const fb2 = await ev(`return document.querySelector('#quiz-card .qfb').className + ' ' + document.querySelector('#quiz-card .qfb').innerText`);
  assert.match(fb2, /bad/); assert.match(fb2, /Daneben/);
  assert.equal(await ev(`return document.querySelectorAll('#map path.hg-hi').length > 0`), true, 'Strasse wird auch bei falschem Tipp gezeigt');
  await shot('23-quiz-strasse-daneben', 400);
  assert.ok((await progressKeys()).some((k) => k.startsWith('str:')), q2);
  await ev(`${T}.quiz.stop()`);
});

await step('Quiz Verbindung «Horgen nach Hirzel – über welche Strasse?»: Optionen, Lösung, Strasse markiert', async () => {
  await startFromPanel('#hg-con', '');
  await ev(`const h = ${T}.horgen.state().run; const i = h.items.findIndex((x) => x.c.id === 'v-horgen-hirzel'); if (i > 0) { h.i = i; }`);   // gezielt diese Frage zeigen
  await ev(`document.querySelector('#quiz-card .head, #quiz-card')`);
  const run = await ev(`return ${T}.horgen.state().run.items.map((x) => x.c.id)`);
  if (run.includes('v-horgen-hirzel')) { /* Zielfrage ist in der Auswahl */ }
  const info = await ev(`const h = ${T}.horgen.state().run; return { q: h.items[h.i].text, opts: [...document.querySelectorAll('#quiz-card .opt')].map((o) => ({ t: o.textContent, r: !!o.dataset.right })) }`);
  assert.match(info.q, /über welche Strasse/); assert.equal(info.opts.length, 4); assert.ok(info.opts.some((o) => o.r) && info.opts.filter((o) => o.r).length >= 1);
  await shot('24-quiz-verbindung-frage', 300);
  await click('#quiz-card .opt[data-right="1"]'); await waitFor('document.querySelector("#quiz-card .qfb")');
  const r = await ev(`return { fb: document.querySelector('#quiz-card .qfb').className, hi: document.querySelectorAll('#map path.hg-hi').length, note: document.querySelector('#quiz-card .hint').innerText }`);
  assert.match(r.fb, /good/); assert.ok(r.hi >= 1, JSON.stringify(r)); assert.ok(r.note.length > 10);
  await shot('25-quiz-verbindung-markiert', 400);
  assert.ok((await progressKeys()).some((k) => k.startsWith('con:')));
  await ev(`${T}.quiz.stop()`);
});

await step('Direkte Prüfung der Hirzel-Frage: Zugerstrasse ist richtig, Hirzelstrasse nicht', async () => {
  const r = await ev(`const D = ${T}.horgen.data(); const c = D.verbindungen.find((x) => x.id === 'v-horgen-hirzel'); return { antwort: c.antwort, hirzelstr: c.antwort.includes('Hirzelstrasse'), von: c.von, nach: c.nach }`);
  assert.deepEqual(r.antwort, ['Zugerstrasse']); assert.equal(r.hirzelstr, false);
});

await step('Lernstand bleibt nach Neuladen (localStorage) und erscheint im Panel und in der Orte-Liste', async () => {
  const before = await progressKeys(); assert.ok(before.some((k) => k.startsWith('str:') || k.startsWith('gem:') || k.startsWith('con:')));
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}/` }); await waitFor('window.__taxi', 20000); await waitFor(`${T}.horgen.isLoaded()`, 10000);
  await ev(`document.querySelector('#dlg-intro').open && document.querySelector('#dlg-intro').close()`);
  assert.deepEqual((await progressKeys()).sort(), before.sort());
  const s = await ev(`return ${T}.horgen.summary()`); assert.ok(s.n > 60 && (s.rot + s.gelb + s.gruen) === s.n);
  await click('#nav [data-view=orte]'); await click('#chips .chip[data-f=horgen]'); await sleep(300);
  const r = await ev(`return { n: document.querySelectorAll('#place-list li').length, first: document.querySelector('#place-list .name').textContent, sub: document.querySelector('#place-list .sub').textContent, bars: [...document.querySelectorAll('#progress-bars .lab')].map((e) => e.textContent) }`);
  assert.equal(r.n, 55); assert.match(r.first, /Wädenswil/); assert.match(r.sub, /Wädenswil/); assert.ok(r.bars.some((x) => /Bezirk Horgen/.test(x)));
  await shot('26-orte-liste-horgen', 300);
});

await step('Querformat 915x412: Horgen-Knopf und Filter sichtbar, nichts überdeckt', async () => {
  await viewport(915, 412, 2); await click('#nav [data-view=karte]'); await sleep(600);
  await ev(`${T}.setFilter('alle', false)`);
  await click('#btn-horgen'); await waitFor('!document.querySelector("#horgen-filter").hidden');
  const r = await ev(`const R = (s) => { const e = document.querySelector(s); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
    return { btn: R('#btn-horgen'), f: R('#horgen-filter'), tools: R('#map-tools'), nav: R('#nav'), w: innerWidth, h: innerHeight };`);
  assert.ok(r.btn.w >= 48 && r.btn.h >= 48); assert.ok(r.f.b <= r.nav.t + 1 && r.f.r <= r.w, JSON.stringify(r)); assert.ok(!overlap(r.f, r.tools));
  await shot('27-querformat-filter', 400); await click('#hf-close');
  await viewport(412, 915, 2);
});

await step('Keine Konsolenfehler', async () => { assert.deepEqual(errors.filter((e) => !/tile|Failed to load|net::/.test(e)), []); });

process.exit(finish('/tmp/browser-horgen-result.txt') ? 1 : 0);
