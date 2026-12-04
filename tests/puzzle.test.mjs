// Unit-Tests fuer das Regionen-Puzzle: Mischen, Einrasten, Fertig, Projektion, Daten.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { shuffle, canSnap, SNAP_TOL, startGame, tryPlace, isComplete, remaining, formatTime, mercatorY, project, makeView, unionBbox, padBbox, pointInRing, labelPoint, DIFFICULTY } from '../js/puzzle-logic.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/regions.json'), 'utf8'));

test('regions.json: wichtige Gemeinden und alle 12 Stadtkreise, geschlossene Ringe, Quelle OSM', () => {
  assert.match(data.source, /OpenStreetMap/);
  assert.match(data.attribution, /OpenStreetMap/);
  const ids = data.regions.map((r) => r.id);
  for (const id of ['waedenswil', 'horgen', 'thalwil', 'kilchberg', 'richterswil', 'rueschlikon', 'oberrieden']) {
    assert.ok(ids.includes(id), 'fehlt Gemeinde ' + id);
  }
  for (let i = 1; i <= 12; i++) assert.ok(ids.includes('kreis-' + i), 'fehlt Kreis ' + i);
  assert.ok(data.regions.length >= 19 && data.regions.length <= 30, 'Anzahl ' + data.regions.length);
  const seen = new Set();
  for (const r of data.regions) {
    assert.ok(r.name && r.short && r.rings?.length && r.bbox?.length === 4 && r.osm.startsWith('relation/'));
    assert.ok(!seen.has(r.id), 'doppelte id ' + r.id); seen.add(r.id);
    const a = r.rings[0], b = r.rings[0][r.rings[0].length - 1];
    assert.equal(a[0][0], b[0]); assert.equal(a[0][1], b[1]);
    assert.ok(r.rings[0].length >= 8, r.id + ' zu grob');
    // Schwerpunkt ungefähr im Rechteck der Region
    const [lng, lat] = labelPoint(r.rings);
    assert.ok(lng >= r.bbox[0] - 0.01 && lng <= r.bbox[2] + 0.01, r.id);
    assert.ok(lat >= r.bbox[1] - 0.01 && lat <= r.bbox[3] + 0.01, r.id);
  }
});

test('Mischen aendert die Reihenfolge, nicht die Menge', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  let i = 0; const rng = () => { i = (i * 17 + 3) % 100; return i / 100; };
  const a = shuffle(ids, rng);
  assert.notDeepEqual(a, ids);
  assert.deepEqual([...a].sort(), [...ids].sort());
  const b = shuffle(ids, rng);
  assert.notDeepEqual(a, b);
});

test('Einrasten nur innerhalb der Toleranz, sonst bleibt das Teil offen', () => {
  const ids = ['w', 't'];
  const targets = { w: { x: 100, y: 50 }, t: { x: 200, y: 80 } };
  let g = startGame(ids, () => 0.4);
  assert.deepEqual([...g.order].sort(), [...ids].sort());
  assert.equal(g.moves, 0);
  let r = tryPlace(g, 'w', 100 + SNAP_TOL + 2, 50, targets);
  assert.equal(r.snapped, false); assert.equal(r.complete, false);
  g = r.state; assert.equal(g.missed, 1); assert.ok(!g.placed.w);
  r = tryPlace(g, 'w', 100 + SNAP_TOL - 1, 50, targets);
  assert.equal(r.snapped, true); g = r.state; assert.equal(g.placed.w.x, 100);
  r = tryPlace(g, 't', 200, 80, targets);
  assert.equal(r.complete, true); assert.ok(isComplete(r.state, 2));
  assert.deepEqual(remaining(r.state, ids), []);
});

test('canSnap und formatTime', () => {
  assert.equal(canSnap(0, 0, 0, 0), true);
  assert.equal(canSnap(0, 0, SNAP_TOL, 0), true);
  assert.equal(canSnap(0, 0, SNAP_TOL + 1, 0), false);
  assert.equal(formatTime(0), '0:00');
  assert.equal(formatTime(59000), '0:59');
  assert.equal(formatTime(61500), '1:01');
  assert.equal(formatTime(125000), '2:05');
});

test('Web-Mercator: Norden ist oben, Zuerich liegt im projizierten Rechteck', () => {
  assert.ok(mercatorY(47.4) < mercatorY(47.2));
  const view = makeView([8.45, 47.17, 8.74, 47.40], 800, 600);
  const a = project(8.54, 47.37, view); // Zuerich
  const b = project(8.67, 47.23, view); // Waedenswil
  assert.ok(a.y < b.y, 'Zuerich muss weiter oben liegen');
  assert.ok(a.x > 0 && a.x < 800 && a.y > 0 && a.y < 600);
  const u = unionBbox(data.regions);
  const p = padBbox(u, 0.1);
  assert.ok(p[0] < u[0] && p[3] > u[3]);
});

test('Punkt-im-Polygon und Schwierigkeitsstufen', () => {
  const sq = [[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]];
  assert.equal(pointInRing([0.5, 0.5], sq), true);
  assert.equal(pointInRing([2, 2], sq), false);
  assert.equal(DIFFICULTY.easy.names && DIFFICULTY.easy.outlines, true);
  assert.equal(DIFFICULTY.hard.names || DIFFICULTY.hard.outlines, false);
});

import { MAPS, mapById, pieceLabel, readStore, emptyStore, bestKey, snapshotProgress } from '../js/puzzle-logic.js';

test('Karten-Katalog: Lerngebiet plus ZH, ZG, SG, SZ, Schweiz, Bezirk Horgen und Ortschafts-Puzzles', () => {
  assert.deepEqual(MAPS.filter((m) => !m.group).map((m) => m.id), ['lerngebiet', 'zh', 'zg', 'sg', 'sz', 'ch', 'horgen']);
  assert.deepEqual(MAPS.filter((m) => m.group === 'orte').map((m) => m.id), ['orte-waedenswil', 'orte-horgen', 'orte-richterswil', 'orte-thalwil']);
  assert.equal(mapById('zh').title, 'Kanton Zürich');
  assert.equal(mapById('ch').file, 'data/regions-ch.json');
  assert.equal(mapById('unbekannt').id, 'lerngebiet');
});

const EXPECT = {
  zh: { title: 'Kanton Zürich', n: 12, names: ['Zürich', 'Winterthur', 'Horgen', 'Meilen', 'Uster', 'Bülach', 'Dielsdorf', 'Dietikon', 'Affoltern', 'Andelfingen', 'Hinwil', 'Pfäffikon'] },
  zg: { title: 'Kanton Zug', n: 11, names: ['Zug', 'Baar', 'Cham', 'Hünenberg', 'Menzingen', 'Neuheim', 'Oberägeri', 'Unterägeri', 'Risch-Rotkreuz', 'Steinhausen', 'Walchwil'] },
  sg: { title: 'Kanton St. Gallen', n: 8, names: ['St. Gallen', 'Rorschach', 'Rheintal', 'Werdenberg', 'Sarganserland', 'See-Gaster', 'Toggenburg', 'Wil'] },
  sz: { title: 'Kanton Schwyz', n: 6, names: ['Schwyz', 'Einsiedeln', 'Gersau', 'Höfe', 'Küssnacht', 'March'] },
  ch: { title: 'Schweiz – Kantone', n: 26, names: ['Zürich', 'Bern', 'Luzern', 'Uri', 'Schwyz', 'Obwalden', 'Nidwalden', 'Glarus', 'Zug', 'Freiburg', 'Solothurn', 'Basel-Stadt', 'Basel-Landschaft', 'Schaffhausen', 'Appenzell Ausserrhoden', 'Appenzell Innerrhoden', 'St. Gallen', 'Graubünden', 'Aargau', 'Thurgau', 'Tessin', 'Waadt', 'Wallis', 'Neuenburg', 'Genf', 'Jura'], codes: ['ZH','BE','LU','UR','SZ','OW','NW','GL','ZG','FR','SO','BS','BL','SH','AR','AI','SG','GR','AG','TG','TI','VD','VS','NE','GE','JU'] },
};

for (const id of Object.keys(EXPECT)) {
  test(`regions-${id}.json: ${EXPECT[id].n} Teile, Namen und geschlossene Ringe`, () => {
    const file = path.join(ROOT, 'data/regions-' + id + '.json');
    const d = JSON.parse(fs.readFileSync(file, 'utf8'));
    const exp = EXPECT[id];
    assert.equal(d.title, exp.title);
    assert.match(d.source, /OpenStreetMap/);
    assert.equal(d.regions.length, exp.n, 'Anzahl ' + d.regions.length);
    const names = d.regions.map((r) => r.name);
    const shorts = d.regions.map((r) => r.short);
    for (const n of exp.names) assert.ok(names.includes(n) || shorts.includes(n), 'fehlt ' + n);
    if (exp.codes) {
      const codes = d.regions.map((r) => r.code);
      assert.deepEqual(codes, exp.codes);
    }
    const seen = new Set();
    for (const r of d.regions) {
      assert.ok(r.name && r.short && r.rings?.length && r.bbox?.length === 4 && r.osm.startsWith('relation/'));
      assert.ok(!seen.has(r.id), 'doppelte id ' + r.id); seen.add(r.id);
      const a = r.rings[0], b = r.rings[0][r.rings[0].length - 1];
      assert.equal(a[0][0], b[0]); assert.equal(a[0][1], b[1]);
      assert.ok(r.rings[0].length >= 6, r.id + ' zu grob');
      const [lng, lat] = labelPoint(r.rings);
      assert.ok(lng >= r.bbox[0] - 0.05 && lng <= r.bbox[2] + 0.05, r.id);
    }
    const st = startGame(d.regions.map((r) => r.id), () => 0.3);
    assert.equal(st.order.length, exp.n);
    const t = Object.fromEntries(d.regions.map((r, i) => [r.id, { x: i * 10, y: 0 }]));
    const first = st.order[0];
    const miss = tryPlace(st, first, 999, 999, t, 5);
    assert.equal(miss.snapped, false);
    const ok = tryPlace(miss.state, first, t[first].x, t[first].y, t, 5);
    assert.equal(ok.snapped, true);
  });
}

test('pieceLabel: Kantone Kuerzel, bei Platz mit Name; uebrige den Kurznamen', () => {
  assert.equal(pieceLabel({ short: 'Horgen' }), 'Horgen');
  assert.equal(pieceLabel({ code: 'ZH', short: 'ZH', name: 'Zürich', kind: 'kanton' }, { zoom: 7, width: 20, height: 20 }), 'ZH');
  assert.equal(pieceLabel({ code: 'ZH', short: 'ZH', name: 'Zürich', kind: 'kanton' }, { zoom: 9, width: 80, height: 80 }), 'ZH Zürich');
});

test('Speicher: Karte und Fortschritt merken, unbekannte Werte werden verworfen', () => {
  const empty = readStore(null);
  assert.equal(empty.mapId, 'lerngebiet');
  const s = readStore({ mapId: 'ch', diff: 'hard', hintOn: true, best: { 'ch-hard': 12000 }, progress: { ch: { placed: ['zh'], elapsed: 5000 } } });
  assert.equal(s.mapId, 'ch'); assert.equal(s.diff, 'hard'); assert.equal(s.best['ch-hard'], 12000);
  assert.equal(readStore({ mapId: 'mars' }).mapId, 'lerngebiet');
  const g = startGame(['a', 'b']);
  const snap = snapshotProgress({ ...g, placed: { a: { x: 1, y: 2 } }, moves: 3 }, { elapsed: 1500, finished: false });
  assert.deepEqual(snap.placed, ['a']);
  assert.equal(snap.elapsed, 1500);
  assert.equal(bestKey('zh', 'easy'), 'zh-easy');
});
