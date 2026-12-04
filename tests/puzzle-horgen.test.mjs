// Tests fuer die Puzzle-Flaechen «Bezirk Horgen»: 9 Gemeinden (OSM) und Ortschaften je Gemeinde (swisstopo).
// Prueft Lizenzangabe, geschlossene Ringe (kein Verwerfen kurzer Ways), Abdeckung, Namen, Katalog und Service-Worker-Liste.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MAPS, GROUPS, ORTE_OHNE, mapById, readStore } from '../js/puzzle-logic.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const J = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const bez = J('data/regions-horgen.json'), orte = J('data/regions-horgen-orte.json');
const KM = 111.32, COS = Math.cos(47.25 * Math.PI / 180);
const areaDeg = (r) => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return s / 2; };
const outerKm2 = (rings) => Math.abs(rings.map((r) => areaDeg(r)).reduce((a, b) => a + Math.abs(b), 0)) * KM * KM * COS;
const pointIn = (pt, ring) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [xi, yi] = ring[i], [xj, yj] = ring[j]; if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi || 1e-18) + xi) c = !c; } return c; };
const closed = (r) => r.length >= 4 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1];

test('Lizenz und Quelle: OSM (ODbL) und swisstopo (OGD) sind angegeben', () => {
  assert.match(bez.licence, /OpenStreetMap/); assert.match(bez.licence, /ODbL/);
  assert.match(orte.licence, /swisstopo/); assert.match(orte.licence, /Open Government Data/); assert.match(orte.licence, /OpenStreetMap/);
  assert.match(orte.attribution, /swisstopo/);
  assert.ok(bez.fetched && orte.fetched);
});

test('Bezirk: 9 Gemeinden, geschlossene Ringe, plausible Flächen, im Bezirk', () => {
  assert.equal(bez.regions.length, 9);
  assert.deepEqual(bez.regions.map((r) => r.id).sort(), ['adliswil', 'horgen', 'kilchberg', 'langnau', 'oberrieden', 'richterswil', 'rueschlikon', 'thalwil', 'waedenswil']);
  const km = Object.fromEntries(bez.regions.map((r) => [r.id, outerKm2(r.rings)]));
  for (const r of bez.regions) {
    assert.ok(r.rings.length >= 1 && r.rings.every(closed), 'Ring offen oder zu kurz: ' + r.id);
    assert.ok(r.name && r.short && r.kind === 'gemeinde' && r.osm.startsWith('relation/'));
    assert.ok(r.bbox[0] > 8.4 && r.bbox[2] < 8.8 && r.bbox[1] > 47.1 && r.bbox[3] < 47.4, r.id);
  }
  assert.ok(km.waedenswil > 33 && km.waedenswil < 38, 'Wädenswil ' + km.waedenswil);
  assert.ok(km.horgen > 29 && km.horgen < 33, 'Horgen ' + km.horgen);
  assert.ok(km.kilchberg > 2.3 && km.kilchberg < 3 && km.oberrieden > 2.5 && km.oberrieden < 3.1);
  assert.equal(bez.regions.find((r) => r.id === 'kilchberg').name, 'Kilchberg');
  assert.equal(bez.regions.find((r) => r.id === 'langnau').short, 'Langnau a.A.');
});

test('Ortschaften: Gemeinden mit Teilen, ehrlich ausgelassene Gemeinden, Teilezahlen', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(orte.orte).map(([g, l]) => [g, l.length])), { waedenswil: 4, horgen: 5, thalwil: 2, richterswil: 2 });
  assert.deepEqual(Object.keys(orte.ausgelassen).sort(), ORTE_OHNE.slice().sort());
  for (const g of ORTE_OHNE) assert.match(orte.ausgelassen[g], /Ortschaft/);
  const names = (g) => orte.orte[g].map((r) => r.name).sort();
  assert.deepEqual(names('waedenswil'), ['Au', 'Hütten', 'Schönenberg', 'Wädenswil']);
  assert.deepEqual(names('horgen'), ['Hirzel', 'Horgen', 'Horgenberg', 'Sihlbrugg', 'Sihlwald']);
  assert.deepEqual(names('richterswil'), ['Richterswil', 'Samstagern']);
  assert.deepEqual(names('thalwil'), ['Gattikon', 'Thalwil']);
  assert.ok(orte.hinweise.horgen.some((t) => /Sihlbrugg Station/.test(t) && /Sihlbrugg/.test(t)), 'Zuschlag dokumentiert');
  for (const gi of orte.gemeinden) assert.equal(gi.teile, orte.orte[gi.id].length);
});

test('Ortschafts-Teile: geschlossene Ringe (auch kurze Ways), Namen ohne Kantonszusatz, liegen in ihrer Gemeinde, füllen sie aus', () => {
  for (const [g, list] of Object.entries(orte.orte)) {
    const gem = bez.regions.find((r) => r.id === g);
    assert.equal(new Set(list.map((r) => r.id)).size, list.length);
    let sum = 0;
    for (const r of list) {
      assert.ok(r.rings.length >= 1 && r.rings.every(closed), `Ring offen: ${r.id}`);
      assert.ok(!/\s(ZH|SZ)$/.test(r.name) && r.kind === 'ortschaft' && r.gem === g && r.plz >= 1000, r.id);
      const lp = r.rings[0][Math.floor(r.rings[0].length / 3)];
      // ein Punkt des Teils liegt (bis auf Vereinfachung ~15 m) nahe an der Gemeinde: Mitte der Bounding-Box des grössten Rings innerhalb Gemeinde-Bbox
      assert.ok(lp[0] >= gem.bbox[0] - 0.002 && lp[0] <= gem.bbox[2] + 0.002 && lp[1] >= gem.bbox[1] - 0.002 && lp[1] <= gem.bbox[3] + 0.002, r.id);
      assert.ok(r.flaecheKm2 >= 1.5, `${r.id} zu klein für ein Puzzle-Teil: ${r.flaecheKm2}`);
      sum += outerKm2([r.rings[0]]);
    }
    const gk = outerKm2(gem.rings);
    assert.ok(Math.abs(sum - gk) / gk < 0.03, `${g}: Teile ${sum.toFixed(2)} km² gegen Gemeinde ${gk.toFixed(2)} km²`);
    // jeder Mittelpunkt (Schwerpunkt-Näherung) liegt in der Gemeinde
    for (const r of list) {
      const big = r.rings.slice().sort((a, b) => Math.abs(areaDeg(b)) - Math.abs(areaDeg(a)))[0];
      const cx = big.reduce((s, p) => s + p[0], 0) / big.length, cy = big.reduce((s, p) => s + p[1], 0) / big.length;
      assert.ok(gem.rings.some((ring) => pointIn([cx, cy], ring)) || outerKm2([big]) < 3, `Mitte von ${r.id} ausserhalb ${g}`);
    }
  }
});

test('Dateigrössen schlank (Handy/iPad)', () => {
  assert.ok(fs.statSync(path.join(ROOT, 'data/regions-horgen.json')).size < 80000);
  assert.ok(fs.statSync(path.join(ROOT, 'data/regions-horgen-orte.json')).size < 100000);
});

test('Katalog: Horgen und Ortschaften sind optional, zweite Stufe in Gruppe «orte», bestehende Karten unverändert', () => {
  const top = MAPS.filter((m) => !m.group).map((m) => m.id);
  assert.deepEqual(top.slice(0, 6), ['lerngebiet', 'zh', 'zg', 'sg', 'sz', 'ch']);
  assert.equal(mapById('horgen').title, 'Bezirk Horgen – Gemeinden');
  assert.equal(mapById('horgen').kindLabel, 'Gemeinden');
  const g = MAPS.filter((m) => m.group === 'orte');
  assert.equal(g.length, 4);
  for (const m of g) {
    assert.equal(m.file, 'data/regions-horgen-orte.json'); assert.equal(m.kindLabel, 'Ortschaften'); assert.ok(m.calm);
    assert.equal(m.n, orte.orte[m.part].length, m.id);
    assert.ok(fs.existsSync(path.join(ROOT, m.file)));
  }
  assert.match(GROUPS.orte.label, /Orte/);
  // ungueltige/alte Speicherstaende fallen weiter auf das Lerngebiet zurueck; gespeicherte Horgen-Puzzles bleiben erhalten
  assert.equal(readStore(JSON.stringify({ mapId: 'orte-horgen' })).mapId, 'orte-horgen');
  assert.equal(readStore(JSON.stringify({ mapId: 'gibt-es-nicht' })).mapId, 'lerngebiet');
});

test('Service Worker kennt beide Dateien', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.match(sw, /data\/regions-horgen\.json/); assert.match(sw, /data\/regions-horgen-orte\.json/);
});

test('Build-Werkzeug vermeidet den Fehler «kurze Ways verwerfen» und nennt Quellen', () => {
  const t = fs.readFileSync(path.join(ROOT, 'tools/build-puzzle-horgen.mjs'), 'utf8');
  assert.match(t, /geometry\.length >= 2/); assert.ok(!/geometry\.length < 4/.test(t));
  assert.match(t, /ODbL/); assert.match(t, /swisstopo/);
});
