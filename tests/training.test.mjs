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
