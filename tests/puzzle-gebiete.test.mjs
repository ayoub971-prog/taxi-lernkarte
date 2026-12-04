// Tests fuer die Puzzle-Gebiete (Version 18): Kanton Zuerich (12 Bezirke), Zug (ohne Bezirke), Schwyz (6 Bezirke);
// Bezirk → Gemeinden-Puzzle und Gemeinde → Ortschaften-Puzzle. Prueft Verzeichnis, Dateien, Ringe, Lizenz, Regeln und Groessen.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { MAPS, INDEX, GEBIET_IDS, GEBIETE_LABEL, mapById, resolveMapId, firstMapOf, readStore } from '../js/puzzle-logic.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const J = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const KM = 111.32, COS = Math.cos(47.25 * Math.PI / 180);
const areaDeg = (r) => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return s / 2; };
const outerKm2 = (rings) => rings.reduce((a, r) => a + Math.abs(areaDeg(r)), 0) * KM * KM * COS;
const closed = (r) => r.length >= 4 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1];
const kanton = (id) => INDEX.kantone.find((k) => k.id === id);
const bezirk = (k, b) => kanton(k).bezirke.find((x) => x.id === b);
const BEZIRKE = INDEX.kantone.flatMap((k) => k.bezirke.map((b) => ({ k: k.id, b })));

test('Verzeichnis: Kanton Zürich 12 Bezirke und 160 Gemeinden, Zug 11 Gemeinden ohne Bezirke, Schwyz 6 Bezirke und 30 Gemeinden', () => {
  assert.deepEqual(INDEX.kantone.map((k) => k.id), ['zh', 'zg', 'sz']);
  const count = (k) => kanton(k).bezirke.reduce((a, b) => a + b.alle, 0);
  assert.equal(kanton('zh').bezirke.length, 12); assert.equal(count('zh'), 160);
  assert.equal(kanton('zg').bezirke.length, 1); assert.equal(count('zg'), 11);
  assert.equal(kanton('sz').bezirke.length, 6); assert.equal(count('sz'), 30);
  const expectZH = { affoltern: 14, andelfingen: 20, bulach: 22, dielsdorf: 22, dietikon: 11, hinwil: 11, horgen: 9, meilen: 11, pfaffikon: 10, uster: 10, winterthur: 19, zurich: 1 };
  for (const [id, n] of Object.entries(expectZH)) assert.equal(bezirk('zh', id).alle, n, id);
  const expectSZ = { einsiedeln: 1, gersau: 1, hofe: 3, kussnacht: 1, march: 9, schwyz: 15 };
  for (const [id, n] of Object.entries(expectSZ)) assert.equal(bezirk('sz', id).alle, n, id);
});

test('Bezirk Horgen geht im Verzeichnis auf (nicht doppelt): 9 Gemeinden, Orte-Puzzles Wädenswil 4, Horgen 5, Richterswil 2, Thalwil 2', () => {
  const b = bezirk('zh', 'horgen');
  assert.equal(b.n, 9); assert.equal(b.title, 'Bezirk Horgen – Gemeinden');
  assert.deepEqual(Object.fromEntries(b.gemeinden.map((g) => [g.id, g.n])), { horgen: 5, richterswil: 2, thalwil: 2, waedenswil: 4 });
  assert.deepEqual(b.ohne.slice().sort(), ['Adliswil', 'Kilchberg', 'Langnau a.A.', 'Oberrieden', 'Rüschlikon']);
  assert.equal(GEBIET_IDS.filter((id) => id.includes('horgen') && id.startsWith('gem-')).length, 1);
});

test('Stadt Zürich: 12 Kreise statt Gemeinden; Winterthur: 7 Stadtkreise; Bezirke ohne Puzzle (Gersau) haben keine Datei', () => {
  const z = bezirk('zh', 'zurich');
  assert.equal(z.n, 12); assert.equal(z.unit, 'Kreise'); assert.equal(z.title, 'Stadt Zürich – Kreise'); assert.deepEqual(z.gemeinden, []);
  const w = bezirk('zh', 'winterthur').gemeinden.find((g) => g.id === 'winterthur');
  assert.deepEqual(w, { id: 'winterthur', name: 'Winterthur', n: 7, unit: 'Kreise' });
  assert.equal(bezirk('sz', 'gersau').file, null); assert.ok(!fs.existsSync(path.join(ROOT, 'data/pz/sz-gersau.json')));
  // Bezirke mit nur einer Gemeinde (Einsiedeln, Küssnacht) haben kein Gemeinden-Puzzle, aber ihr Orte-Puzzle
  for (const id of ['einsiedeln', 'kussnacht']) { const b = bezirk('sz', id); assert.equal(b.n, 0); assert.equal(b.gemeinden.length, 1); assert.match(firstMapOf('sz', b), /^orte-sz-/); }
});

test('Dateien: je Bezirk eine, Ringe geschlossen (auch kurze Ways), Farben 0–5, Lizenz und Quellen', () => {
  let n = 0;
  for (const { k, b } of BEZIRKE) {
    if (!b.file) continue;
    assert.equal(b.file, `data/pz/${k}-${b.id}.json`);
    const d = J(b.file); n++;
    assert.match(d.licence, /OpenStreetMap/); assert.match(d.licence, /ODbL/); assert.match(d.licence, /swisstopo/); assert.match(d.licence, /Open Government Data/);
    assert.match(d.attribution, /swisstopo/); assert.match(d.attribution, /OpenStreetMap/); assert.ok(d.fetched);
    assert.equal(d.regions.length, b.n, b.id);
    const lists = [d.regions, ...Object.values(d.orte)];
    for (const list of lists) for (const r of list) {
      assert.ok(r.id && r.name && r.short && r.kind, b.id + ' ' + r.id);
      assert.ok(r.rings.length >= 1 && r.rings.every(closed), `Ring offen/kurz: ${b.id} ${r.id}`);
      assert.ok(Number.isInteger(r.c) && r.c >= 0 && r.c <= 5, `Farbe ${r.id}`);
      assert.ok(!/\s\((ZH|ZG|SZ)\)|\sZH$|\sSZ$|\sZG$/.test(r.name), r.name);
      assert.ok(r.bbox.length === 4 && r.bbox[0] < r.bbox[2]);
    }
    for (const list of lists) assert.equal(new Set(list.map((r) => r.id)).size, list.length, 'doppelte Ids ' + b.id);
  }
  assert.equal(n, 18);
});

test('Regel «nur eine Ortschaft → kein Orte-Puzzle»: Orte-Puzzles haben mindestens 2 Teile, Teile mindestens 0,35 km², Fläche ≈ Gemeinde', () => {
  let orte = 0;
  for (const { k, b } of BEZIRKE) {
    if (!b.file) continue;
    const d = J(b.file);
    assert.deepEqual(d.gemeinden.map((g) => g.id).sort(), Object.keys(d.orte).sort());
    assert.deepEqual(b.gemeinden.map((g) => g.id).sort(), Object.keys(d.orte).sort());
    for (const [gid, list] of Object.entries(d.orte)) {
      orte++;
      assert.ok(list.length >= 2, `${b.id}/${gid} hat nur ${list.length} Teil(e)`);
      assert.equal(b.gemeinden.find((g) => g.id === gid).n, list.length);
      for (const r of list) assert.ok(r.flaecheKm2 >= 0.34, `${b.id}/${r.id} zu klein: ${r.flaecheKm2}`);
      const gem = d.regions.find((r) => r.id === gid);
      if (gem && list[0].kind === 'ortschaft') {
        const sum = list.reduce((a, r) => a + r.flaecheKm2, 0);
        assert.ok(Math.abs(sum - gem.flaecheKm2) / gem.flaecheKm2 < 0.06, `${gid}: Teile ${sum.toFixed(1)} km² gegen Gemeinde ${gem.flaecheKm2} km²`);
      }
    }
    for (const [gid, why] of Object.entries(d.ausgelassen)) { assert.ok(!d.orte[gid]); assert.match(why, /Ortschaft/); }
    assert.equal(b.ohne.length, Object.keys(d.ausgelassen).length);
    assert.equal(Object.keys(d.orte).length + b.ohne.length, b.alle - (b.unit === 'Kreise' ? b.alle : 0), b.id);
  }
  assert.equal(orte, 86);
});

test('Gemeinden-Puzzle: Gemeinde-Namen, Beschriftung, Fläche plausibel (Beispiele)', () => {
  const d = J('data/pz/zh-meilen.json');
  assert.deepEqual(d.regions.map((r) => r.short).sort((a, b) => a.localeCompare(b, 'de')), ['Erlenbach', 'Herrliberg', 'Hombrechtikon', 'Küsnacht', 'Männedorf', 'Meilen', 'Oetwil a.S.', 'Stäfa', 'Uetikon a.S.', 'Zollikon', 'Zumikon']);
  const meilen = d.regions.find((r) => r.id === 'meilen'); assert.ok(meilen.flaecheKm2 > 10 && meilen.flaecheKm2 < 25);
  const zg = J('data/pz/zg-zug.json');
  assert.equal(zg.regions.length, 11); assert.equal(zg.title, 'Kanton Zug – Gemeinden');
  const zh = J('data/pz/zh-zurich.json');
  assert.deepEqual(zh.regions.map((r) => r.short), Array.from({ length: 12 }, (_, i) => 'Kreis ' + (i + 1)));
  assert.ok(outerKm2(zh.regions.flatMap((r) => r.rings.slice(0, 1))) > 85 && outerKm2(zh.regions.flatMap((r) => r.rings.slice(0, 1))) < 100, 'Stadt Zürich ca. 92 km²');
  const wi = J('data/pz/zh-winterthur.json').orte.winterthur;
  assert.deepEqual(wi.map((r) => r.short).sort(), ['Mattenbach', 'Oberwinterthur', 'Seen', 'Stadt', 'Töss', 'Veltheim', 'Wülflingen']);
  const wae = J('data/pz/zh-horgen.json').orte.waedenswil;
  assert.deepEqual(wae.map((r) => r.name).sort(), ['Au', 'Hütten', 'Schönenberg', 'Wädenswil']);
});

test('Dateigrösse schlank: lazy je Bezirk, kein Bezirk über 200 KB (gzip unter 45 KB), alles zusammen unter 1,4 MB (gzip unter 350 KB)', () => {
  let raw = 0, gz = 0, maxRaw = 0, maxGz = 0;
  for (const { b } of BEZIRKE) {
    if (!b.file) continue;
    const buf = fs.readFileSync(path.join(ROOT, b.file)); const z = zlib.gzipSync(buf, { level: 9 }).length;
    raw += buf.length; gz += z; maxRaw = Math.max(maxRaw, buf.length); maxGz = Math.max(maxGz, z);
    assert.equal(b.size, buf.length, 'Index kennt die Dateigrösse ' + b.id);
  }
  assert.ok(maxRaw < 200 * 1024 && maxGz < 45 * 1024, `grösste Datei ${maxRaw} / gzip ${maxGz}`);
  assert.ok(raw < 1.4 * 1024 * 1024 && gz < 350 * 1024, `gesamt ${raw} / gzip ${gz}`);
  assert.ok(fs.statSync(path.join(ROOT, 'js/puzzle-index.js')).size < 16 * 1024);
});

test('Katalog: Gebiete sind separat (nur auf Wunsch), bestehende Karten bleiben, alte Ids aus Version 17 werden übersetzt', () => {
  assert.deepEqual(MAPS.map((m) => m.id), ['lerngebiet', 'zh', 'zg', 'sg', 'sz', 'ch']);
  assert.equal(GEBIET_IDS.length, 16 + 86);          // 16 Gemeinden-/Kreise-Puzzles + 86 Orte-/Kreise-Puzzles
  assert.match(GEBIETE_LABEL, /Orte/);
  assert.ok(GEBIETE_LABEL.length <= 18, 'kurz genug fürs Handy');
  const g = mapById('gem-zh-meilen');
  assert.equal(g.file, 'data/pz/zh-meilen.json'); assert.equal(g.n, 11); assert.ok(g.calm); assert.equal(g.group, 'gebiete'); assert.match(g.credit, /OSM/);
  const o = mapById('orte-zh-horgen-waedenswil');
  assert.equal(o.part, 'waedenswil'); assert.equal(o.n, 4); assert.equal(o.file, 'data/pz/zh-horgen.json'); assert.match(o.credit, /swisstopo/);
  assert.equal(mapById('horgen').id, 'gem-zh-horgen'); assert.equal(mapById('orte-thalwil').id, 'orte-zh-horgen-thalwil');
  assert.equal(resolveMapId('gem-xx-yy'), null); assert.equal(mapById('gem-xx-yy').id, 'lerngebiet');
  assert.equal(readStore(JSON.stringify({ mapId: 'orte-sz-schwyz-arth' })).mapId, 'orte-sz-schwyz-arth');
  assert.equal(readStore(JSON.stringify({ mapId: 'horgen' })).mapId, 'gem-zh-horgen');
  assert.equal(readStore(JSON.stringify({ mapId: 'orte-zh-nix-nix' })).mapId, 'lerngebiet');
  for (const id of GEBIET_IDS) { const m = mapById(id); assert.equal(m.id, id); assert.ok(fs.existsSync(path.join(ROOT, m.file)), m.file); }
});

test('Service Worker kennt das Verzeichnis und merkt gewählte Bezirke (data/pz) für offline', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.match(sw, /js\/puzzle-index\.js\?v=\d+/); assert.match(sw, /\/data\/pz\//);
  assert.ok(!/data\/pz\/[a-z-]+\.json/.test(sw), 'Bezirksdateien nicht vorab laden');
});

test('Build-Werkzeug: Ways ab 2 Punkten (kein Ring-Fehler), Quellen und Lizenz genannt', () => {
  const t = fs.readFileSync(path.join(ROOT, 'tools/build-puzzle-gebiete.mjs'), 'utf8');
  assert.match(t, /geometry\.length >= 2/); assert.ok(!/geometry\.length < 4/.test(t)); assert.match(t, /nicht geschlossen/);
  assert.match(t, /ODbL/); assert.match(t, /swisstopo/);
});
