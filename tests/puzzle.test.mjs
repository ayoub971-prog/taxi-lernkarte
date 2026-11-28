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
