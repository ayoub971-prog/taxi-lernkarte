// Testseite Training: Fragenauswahl, Stufen, Wiederhol-Abstaende, eigener Speicher. Start: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PLACES } from '../js/places.js?v=19';
import * as H from '../js/horgen.js?v=19';
import * as R from '../js/repeat.js?v=19';
import * as T from '../js/training-logic.js?v=19';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const json = (f) => JSON.parse(read(f));
const data = json('data/horgen.json');
const houses = H.unpackHouses(json('data/horgen-hausnummern.json'));
const items = T.buildItems(data, PLACES, houses);
const MIN = 60e3, DAY = 24 * 3600e3;
const seeded = (s = 1) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

test('Abstaende: 2 Min, 10 Min, 1, 3, 7, 14, 30, 90 Tage', () => {
  assert.deepEqual(T.INTERVALS_MS, [2 * MIN, 10 * MIN, DAY, 3 * DAY, 7 * DAY, 14 * DAY, 30 * DAY, 90 * DAY]);
  assert.equal(T.MAX_BOX, 7);
});

test('Die Wiederholung der Haupt-App (repeat.js) bleibt unveraendert', () => {
  assert.deepEqual(R.INTERVALS_MS, [2 * MIN, 10 * MIN, DAY, 3 * DAY, 7 * DAY]);
  assert.notEqual(T.TRAIN_KEY, 'taxi-lernkarte-v1');
});

test('Stufen: richtig = naechste Stufe (nur wenn faellig), falsch = Stufe 0 und in 2 Minuten wieder faellig', () => {
  const rep = {}; let now = 1e12;
  T.record(rep, 'ort:a', true, now);
  assert.equal(rep['ort:a'].box, 1); assert.equal(rep['ort:a'].due, now + 10 * MIN);
  T.record(rep, 'ort:a', true, now + MIN);                        // noch nicht faellig: Stufe bleibt
  assert.equal(rep['ort:a'].box, 1); assert.equal(rep['ort:a'].right, 2);
  now += 10 * MIN; T.record(rep, 'ort:a', true, now);
  assert.equal(rep['ort:a'].box, 2); assert.equal(rep['ort:a'].due, now + DAY);
  assert.equal(T.isSicher(rep, 'ort:a'), true);
  T.record(rep, 'ort:a', false, now);
  assert.equal(rep['ort:a'].box, 0); assert.equal(rep['ort:a'].due, now + 2 * MIN); assert.equal(rep['ort:a'].wrong, 1);
  assert.equal(T.isSicher(rep, 'ort:a'), false);
  for (let i = 0; i < 20; i++) { now = rep['ort:a'].due; T.record(rep, 'ort:a', true, now); }
  assert.equal(rep['ort:a'].box, 7, 'oberste Stufe: 90 Tage, Eintrag bleibt (gelernt)');
  assert.equal(rep['ort:a'].due, now + 90 * DAY);
  const rep2 = {}; T.record(rep2, 'x', false, 5); assert.deepEqual([rep2.x.box, rep2.x.due], [0, 5 + 2 * MIN]);
});

test('Fragenauswahl: zuerst faellige (aelteste zuerst), dann neue, zuletzt noch nicht faellige', () => {
  const now = 1e12;
  const rep = { c: { box: 1, due: now - 5 }, d: { box: 1, due: now - 50 }, e: { box: 3, due: now + 1000 }, f: { box: 2, due: now + 10 } };
  assert.deepEqual(T.pickQueue(['a', 'b', 'c', 'd', 'e', 'f'], rep, 10, now), ['d', 'c', 'a', 'b', 'f', 'e']);
  assert.deepEqual(T.pickQueue(['a', 'b', 'c', 'd', 'e', 'f'], rep, 3, now), ['d', 'c', 'a']);
  assert.equal(T.pickQueue(items.orte.map((i) => i.key), {}, T.SESSION_N).length, 10);
});

test('Ampel: rot unter 30 %, gelb ab 30 %, gruen ab 80 %', () => {
  assert.equal(T.ampel(0), 'rot'); assert.equal(T.ampel(0.29), 'rot'); assert.equal(T.ampel(0.3), 'gelb');
  assert.equal(T.ampel(0.79), 'gelb'); assert.equal(T.ampel(0.8), 'gruen'); assert.equal(T.ampel(1), 'gruen');
  const rep = {}; T.record(rep, 'a', true, 0); T.record(rep, 'a', true, 10 * MIN); // a sicher
  assert.equal(T.share(['a', 'b'], rep), 0.5);
});

test('Lernobjekte aus den echten Daten: 55 Orte, 35 Strassen, 11 Verbindungen, Hausnummern', () => {
  assert.equal(items.orte.length, 55); assert.equal(items.strassen.length, 35); assert.equal(items.con.length, 11);
  assert.ok(items.haus.length >= 100, 'Hausnummern: ' + items.haus.length);
  assert.equal(new Set(items.all.map((i) => i.key)).size, items.all.length, 'Schluessel eindeutig');
  for (const h of items.haus) { assert.equal(h.h.str, h.s.name); assert.equal(h.h.gem, h.s.gem); }
  // Gemeinde-Frage nur, wenn der Name die Gemeinde nicht verraet
  for (const o of items.orte) if (o.types.includes('gemeinde')) assert.ok(!o.p.name.includes(items.set.gemName[o.gem].split(' ')[0]), o.p.name);
  assert.equal(T.themeItems(items, 'orte', 'thalwil').every((i) => i.gem === 'thalwil'), true);
  const mix = T.themeItems(items, 'alles');
  assert.deepEqual(mix.slice(0, 4).map((i) => i.kind), ['ort', 'str', 'haus', 'con']);
});

test('Gemeindegrenzen aus data/pz/zh-horgen.json passen zu den Gemeinden', () => {
  const pz = json('data/pz/zh-horgen.json');
  assert.equal(pz.regions.length, 9);
  const gems = pz.regions.map((r) => T.regionGem(r.id, items.gemIds));
  assert.deepEqual([...gems].sort(), [...items.gemIds].sort());
  for (const r of pz.regions) {
    const [lat, lng] = T.ringCenter(T.mainRing(r.rings));
    assert.ok(lat > r.bbox[1] && lat < r.bbox[3] && lng > r.bbox[0] && lng < r.bbox[2], r.id);
  }
});

test('Fragearten wechseln, Antworten: 4 Stueck, genau eine richtig, moeglichst gleiche Gemeinde', () => {
  const o = items.orte.find((i) => i.types.length === 3);
  const rep = {};
  const seen = [];
  for (let i = 0; i < 3; i++) { seen.push(T.ortType(o, rep)); T.record(rep, o.key, true, i * DAY); }
  assert.deepEqual(seen, ['wo', 'welcher', 'gemeinde']);
  for (const it of items.orte) {
    const opts = T.ortOptions(items.orte, it, seeded(7));
    assert.equal(opts.length, 4); assert.equal(opts.filter((x) => x.right).length, 1);
    assert.equal(new Set(opts.map((x) => x.label)).size, 4);
    const sameCount = items.orte.filter((x) => x.gem === it.gem && x.key !== it.key).length;
    const sameInOpts = opts.filter((x) => !x.right && items.orte.find((y) => y.key === x.id).gem === it.gem).length;
    assert.equal(sameInOpts, Math.min(3, sameCount), it.key);
  }
  const g = T.gemChoices(data, 'thalwil', seeded(3));
  assert.equal(g.length, 4); assert.equal(g.filter((x) => x.right).length, 1);
  for (const c of items.con) { const opts = T.conChoices(data, c.c, seeded(2)); assert.equal(opts.length, 4); assert.ok(opts.some((x) => x.right)); }
});

test('Antippen: naechster Punkt im Umkreis, sonst nichts', () => {
  const pts = [{ key: 'a', x: 100, y: 100 }, { key: 'b', x: 130, y: 100 }];
  assert.equal(T.snapTap(pts, 118, 100).key, 'b');
  assert.equal(T.snapTap(pts, 300, 300), null);
});

test('Eigener Speicher: lesen, schreiben, kaputte Daten', () => {
  const mem = new Map(); const s = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const a = T.readTrain(s); assert.deepEqual(a, T.DEFAULT_TRAIN());
  a.level = 'schwer'; a.theme = 'haus'; T.record(a.rep, 'ort:x', true, 1); T.writeTrain(s, a);
  assert.deepEqual([...mem.keys()], [T.TRAIN_KEY]);
  const b = T.readTrain(s); assert.equal(b.level, 'schwer'); assert.equal(b.theme, 'haus'); assert.equal(b.rep['ort:x'].box, 1);
  mem.set(T.TRAIN_KEY, '{kaputt'); assert.deepEqual(T.readTrain(s), T.DEFAULT_TRAIN());
  mem.set(T.TRAIN_KEY, JSON.stringify({ level: 'xx', theme: 'yy' })); assert.equal(T.readTrain(s).level, 'leicht');
});

test('Seite: Lernhilfe-Hinweis, Quellen, Leaflet lokal, Satellit ueber SAT_URL, Version, Service Worker', () => {
  const html = read('training.html'), js = read('js/training.js'), sw = read('sw.js');
  const v = sw.match(/const VERSION = '(\d+)'/)[1];
  assert.match(html, /kein Navi/); assert.match(html, /OpenStreetMap/); assert.match(html, /swisstopo/);
  assert.match(html, /vendor\/leaflet\/leaflet\.js/); assert.ok(!/(unpkg|jsdelivr|cdnjs|googleapis)/.test(html + js));
  assert.match(js, /SAT_URL/); assert.ok(!/taxi-lernkarte-v1/.test(js), 'kein Zugriff auf den Lernstand der Haupt-App');
  for (const f of ['training.html', 'training.css', 'js/training.js', 'js/training-logic.js']) {
    for (const m of read(f).matchAll(/\?v=(\d+)/g)) assert.equal(m[1], v, f);
    assert.ok(!/ß/.test(read(f)), f + ' enthält ß');
  }
  for (const a of ['training.html', `training.css?v=${v}`, `js/training.js?v=${v}`, `js/training-logic.js?v=${v}`]) assert.ok(sw.includes(`'${a}'`), a);
  assert.match(sw, /training\\\.html\$\/\.test\(path\)\) return 'training\.html'/);
  assert.match(read('tools/bump-version.mjs'), /'training\.html', 'training\.css'/);
});

test('Namen auf der Karte: keine Ueberdeckung, wichtige zuerst, gefragtes Ziel immer', () => {
  const size = { w: 400, h: 300 };
  const items = Array.from({ length: 30 }, (_, i) => ({ id: 'a' + i, x: 40 + (i % 6) * 60, y: 40 + Math.floor(i / 6) * 50, text: 'Ort ' + i, prio: i % 5 }));
  const pl = T.placeLabels(items, [], size);
  assert.ok(pl.length > 3 && pl.length <= 30);
  for (let i = 0; i < pl.length; i++) for (let j = i + 1; j < pl.length; j++) {
    const a = pl[i].box, b = pl[j].box;
    assert.ok(!(a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h), 'Ueberdeckung ' + pl[i].id + ' ' + pl[j].id);
  }
  for (const p of pl) assert.ok(p.box.x >= 0 && p.box.y >= 0 && p.box.x + p.box.w <= size.w && p.box.y + p.box.h <= size.h);
  // dichter Haufen: wichtigster zuerst, force bleibt auch ohne Platz
  const heap = [{ id: 'x', x: 200, y: 150, text: 'Spital', prio: 1 }, { id: 'y', x: 201, y: 150, text: 'Bahnhof', prio: 2 }, { id: 'z', x: 202, y: 151, text: 'Gefragt', prio: 0, force: true }];
  const hp = T.placeLabels(heap, [], size);
  assert.equal(hp[0].id, 'z'); assert.ok(hp.some((p) => p.id === 'x'));
  const tiny = T.placeLabels([{ id: 'f', x: 5, y: 5, text: 'Sehr langer Name am Rand', prio: 0, force: true }], [], { w: 100, h: 60 });
  assert.equal(tiny.length, 1);
  // Hindernisse (z. B. Gemeindenamen) werden gemieden
  const ob = T.placeLabels([{ id: 'o', x: 100, y: 100, text: 'Ort', prio: 1 }], [{ x: 105, y: 88, w: 120, h: 24 }], size);
  assert.ok(ob.length === 0 || !(ob[0].box.x < 225 && 105 < ob[0].box.x + ob[0].box.w && ob[0].box.y < 112 && 88 < ob[0].box.y + ob[0].box.h));
});

test('Namen: Kurztext, Nachbarn, Luftbild-Regel je Stufe', () => {
  assert.equal(T.shortName('Wädenswil (Bahnhof)'), 'Wädenswil Bhf'); assert.equal(T.shortName('Schloss Wädenswil'), 'Schloss Wädenswil');
  const o = items.orte.find((x) => x.p.name === 'Wädenswil (Bahnhof)');
  const near = T.nearestOrte(items.orte, o, 5);
  assert.equal(near.length, 5); assert.ok(!near.some((n) => n.key === o.key));
  const d = (n) => T.dist(n.p, o.p); for (let i = 1; i < near.length; i++) assert.ok(d(near[i]) >= d(near[i - 1]));
  assert.equal(T.nearestOrte(items.orte, o, 0).length, 0);
  assert.equal(T.needsSat('leicht', 'wo'), false); assert.equal(T.needsSat('leicht', 'welcher'), true);
  assert.equal(T.needsSat('mittel', 'wo'), true); assert.equal(T.needsSat('schwer', 'str'), true);
});

test('Seite: Startkarte mit Namen, Namen werden bei jeder Frage ausgeblendet', () => {
  const js = read('js/training.js');
  assert.match(js, /setLabels\(null\)/); assert.match(js, /setLabels\(answerLabels\(\)\)/); assert.match(js, /Alle Ziele mit Namen/);
  assert.match(js, /gemFocus/);
});

// ---------------------------------------------------------------- Gemeinden, Ortschaften, Kantone (data/gem)
const GEM = { zh: json('data/gem/zh.json'), sz: json('data/gem/sz.json'), sg: json('data/gem/sg.json'), zg: json('data/gem/zg.json') };
const ORTE = { zh: json('data/gem/zh-orte.json'), sz: json('data/gem/sz-orte.json'), sg: json('data/gem/sg-orte.json'), zg: json('data/gem/zg-orte.json') };
const GIDX = json('data/gem/index.json');

test('Gemeindegrenzen: alle Gemeinden von ZH (160), SZ (30), SG (75), ZG (11), eindeutige Ids, Rahmen passt zu den Ringen', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(GEM).map(([k, d]) => [k, d.gemeinden.length])), { zh: 160, sz: 30, sg: 75, zg: 11 });
  const all = new Set();
  for (const [k, d] of Object.entries(GEM)) for (const g of d.gemeinden) {
    assert.ok(!all.has(g.id), 'doppelte Id ' + g.id); all.add(g.id);
    assert.ok(g.rings.length >= 1 && g.rings.every((r) => r.length >= 4), g.id);
    assert.ok(g.name && g.short && g.bezirk && g.km2 > 0, g.id);
    const xs = g.rings.flat().map((p) => p[0]), ys = g.rings.flat().map((p) => p[1]);
    assert.ok(Math.abs(Math.min(...xs) - g.bbox[0]) < 1e-3 && Math.abs(Math.max(...ys) - g.bbox[3]) < 1e-3, g.id);
    if (k !== 'zh') assert.ok(g.id.startsWith(k + '-'), g.id);
    assert.ok(Number.isInteger(g.c) && g.c >= 0 && g.c <= 5);
  }
});

test('Die 9 Gemeinden von Horgen haben dieselben Ids wie horgen.json (Lernstand bleibt gueltig)', () => {
  const ids = GEM.zh.gemeinden.filter((g) => g.bezirk === 'Horgen').map((g) => g.id).sort();
  assert.deepEqual(ids, [...items.gemIds].sort());
});

test('Ortschaften: Hirzel in Horgen, Au in Waedenswil, Samstagern in Richterswil; Stadt Zuerich mit 12 Kreisen; Ortsteile als Punkte', () => {
  const hz = ORTE.zh.orte.horgen.map((o) => o.name); assert.ok(hz.includes('Hirzel') && hz.includes('Sihlwald'));
  assert.ok(ORTE.zh.orte.waedenswil.some((o) => o.name === 'Au'));
  assert.ok(ORTE.zh.orte.richterswil.some((o) => o.name === 'Samstagern'));
  assert.equal(ORTE.zh.orte.zuerich.length, 12);
  for (const [k, d] of Object.entries(ORTE)) {
    const ids = new Set(GEM[k].gemeinden.map((g) => g.id));
    for (const [gid, list] of Object.entries(d.orte)) { assert.ok(ids.has(gid), 'Ortschaften ohne Gemeinde: ' + gid); for (const o of list) assert.ok(o.rings.length && o.name && o.id, o.id); }
    for (const [gid, arr] of Object.entries(d.plaetze)) { assert.ok(ids.has(gid)); for (const [nm, lng, lat, t] of arr) assert.ok(nm && lng > 6 && lng < 11 && lat > 46 && lat < 48 && [1, 2, 3].includes(t)); }
  }
  assert.ok(ORTE.zh.plaetze.horgen.length >= 5 && Object.keys(ORTE.sg.orte).length >= 40);
});

test('Kantonsgrenzen: 4 Kantone, dickere Linie noetig, Rahmen schliesst die Gemeinden ein', () => {
  assert.deepEqual(GIDX.kantone.map((k) => k.id), ['zh', 'sz', 'sg', 'zg']);
  for (const k of GIDX.kantone) {
    assert.ok(k.grenze.length >= 1 && k.n === GEM[k.id].gemeinden.length);
    for (const g of GEM[k.id].gemeinden) assert.ok(g.bbox[0] >= k.bbox[0] - 0.02 && g.bbox[2] <= k.bbox[2] + 0.02 && g.bbox[1] >= k.bbox[1] - 0.02 && g.bbox[3] <= k.bbox[3] + 0.02, k.id + ' ' + g.id);
  }
  assert.match(GIDX.quellen.gemeinden, /ODbL/); assert.match(GIDX.quellen.ortschaften, /swisstopo/);
});

test('Dateigroessen: je Kanton Gemeinden und Ortschaften getrennt, klein genug fuers Handy (gzip)', async () => {
  const { gzipSync } = await import('node:zlib');
  let total = 0;
  for (const k of ['zh', 'sz', 'sg', 'zg']) for (const f of [`data/gem/${k}.json`, `data/gem/${k}-orte.json`]) {
    const gz = gzipSync(fs.readFileSync(path.join(ROOT, f)), { level: 9 }).length; total += gz;
    assert.ok(gz < 130e3, `${f}: ${gz} B gzip`);
  }
  assert.ok(total < 450e3, 'alles zusammen ' + total + ' B gzip');
});

test('Namen nach Zoomstufe: weit nur Kantone, dann grosse Gemeinden, ganz nah alle; Horgen immer', () => {
  assert.equal(T.gemShown(9, 100), false); assert.equal(T.gemShown(10, 30), true); assert.equal(T.gemShown(10, 5), false);
  assert.equal(T.gemShown(11, 9), true); assert.equal(T.gemShown(11, 3), false); assert.equal(T.gemShown(12, 3), true); assert.equal(T.gemShown(13, 0.5), true);
  assert.equal(T.gemShown(10, 1, true), true); assert.equal(T.gemShown(9, 100, true), false);
  assert.ok(T.gemMinKm2(10) > T.gemMinKm2(11) && T.gemMinKm2(11) > T.gemMinKm2(12) && T.gemMinKm2(12) > T.gemMinKm2(13));
});

test('Namen setzen: wichtige (Horgen) werden notfalls verschoben, nichts ueberdeckt sich', () => {
  const sq = (x, y, s = 60) => [[{ x: x - s, y: y - s }, { x: x + s, y: y - s }, { x: x + s, y: y + s }, { x: x - s, y: y + s }]];
  const its = [0, 1, 2, 3, 4].map((i) => ({ id: 'a' + i, text: 'Langname' + i, rings: sq(150 + i * 12, 200), prio: 0, size: T.gemLabelSize('Langname0'), rank: -i }));
  const out = T.placeRegionLabels(its, { w: 412, h: 700 });
  assert.equal(out.length, 5, 'alle fuenf wichtigen Namen finden einen Platz');
  for (let i = 0; i < out.length; i++) for (let j = i + 1; j < out.length; j++) assert.ok(Math.abs(out[i].x - out[j].x) >= (out[i].w + out[j].w) / 2 || Math.abs(out[i].y - out[j].y) >= (out[i].h + out[j].h) / 2);
});

test('Gebiete ueben: Lernstoff je Kanton und Gemeinde, Fragetyp nach Lernstand, 4 Antworten, Treffer-Test', () => {
  const gems = GEM.sz.gemeinden, orte = ORTE.sz.orte;
  const all = T.areaScope('sz', gems, orte, null);
  assert.equal(all.length, 30); assert.ok(all.every((i) => i.key.startsWith('g:') && i.level === 'gem' && i.kind === 'gebiet'));
  const gid = Object.entries(orte).find(([, l]) => l.length >= 2)[0];
  const ort = T.areaScope('sz', gems, orte, gid);
  assert.ok(ort.length >= 2 && ort.every((i) => i.key.startsWith('o:') && i.level === 'ort' && i.gem === gid));
  const klein = gems.find((g) => !(orte[g.id]?.length >= 2));
  const nb = T.areaScope('sz', gems, orte, klein.id);
  assert.equal(nb[0].id, klein.id); assert.ok(nb.length >= 2, 'ohne Ortschaften: die Gemeinde plus Nachbarn, damit eine Runde moeglich ist');
  assert.equal(T.areaScope('sz', gems, orte, 'gibt-es-nicht').length, 0);
  const rep = {};
  assert.equal(T.areaType(all[0], rep), 'whichG'); assert.equal(T.areaType(ort[0], rep), 'whichO');
  T.record(rep, all[0].key, true, 1); T.record(rep, all[0].key, true, 1e12); T.record(rep, all[0].key, true, 2e12);
  assert.equal(T.areaType(all[0], rep), 'tapG');
  const ch = T.areaChoices(all[0], all, seeded(3));
  assert.equal(ch.length, 4); assert.equal(ch.filter((c) => c.right).length, 1); assert.equal(new Set(ch.map((c) => c.label)).size, 4);
  const g0 = gems[0];
  assert.equal(T.areaAt(gems, 0, 0), null);
  assert.equal(T.neighbourGems(gems, g0).every((g) => g.id !== g0.id), true);
});

test('Speicher: Kanton und Gemeinde, alter Stand (ohne Kanton/Gemeinde) geht nicht verloren', () => {
  const mem = new Map(); const s = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  mem.set(T.TRAIN_KEY, JSON.stringify({ v: 1, rep: { 'ort:x': { box: 3, due: 1, right: 2, wrong: 0, last: 1 } }, level: 'mittel', sat: true, theme: 'strassen' }));
  const a = T.readTrain(s);
  assert.equal(a.kanton, 'zh'); assert.equal(a.gem, null); assert.equal(a.rep['ort:x'].box, 3); assert.equal(a.level, 'mittel'); assert.equal(a.theme, 'strassen');
  a.kanton = 'sg'; a.gem = 'sg-rapperswil-jona'; a.theme = 'gebiete'; T.writeTrain(s, a);
  const b = T.readTrain(s); assert.equal(b.kanton, 'sg'); assert.equal(b.gem, 'sg-rapperswil-jona'); assert.equal(b.theme, 'gebiete'); assert.equal(b.rep['ort:x'].box, 3);
  mem.set(T.TRAIN_KEY, JSON.stringify({ kanton: 'xx', gem: '<b>', theme: 'gebiete' })); const c = T.readTrain(s); assert.equal(c.kanton, 'zh'); assert.equal(c.gem, null);
  assert.deepEqual(T.KANTONE, ['zh', 'sz', 'sg', 'zg']);
});

test('Seite: Kantonswahl, Suchfeld, Flaechen-Thema, Quellen fuer Gemeinden und Ortschaften, Service Worker kennt data/gem', () => {
  const html = read('training.html'), js = read('js/training.js'), sw = read('sw.js');
  for (const id of ['tr-gemsel', 'tr-gempick', 'tr-kt', 'tr-gemfilter', 'tr-gems']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(html, /data-theme="gebiete"/); assert.match(html, /Ortschaftenverzeichnis/); assert.match(html, /ODbL/);
  assert.match(js, /data\/gem\/\$\{id\}/);
  const v = sw.match(/const VERSION = '(\d+)'/)[1];
  for (const a of [`data/gem/index.json?v=${v}`, `data/gem/zh.json?v=${v}`, `data/gem/zh-orte.json?v=${v}`]) assert.ok(sw.includes(`'${a}'`), a);
  assert.ok(!sw.includes("'data/gem/sg"), 'andere Kantone werden erst bei Bedarf geladen');
  assert.match(sw, /\/data\/gem\//);
  assert.ok(!/data\/pz\/zh-horgen/.test(js), 'Trainieren braucht die Puzzle-Datei nicht mehr');
});
