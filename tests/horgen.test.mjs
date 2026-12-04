// Tests fuer den Bezirk Horgen: Datenintegritaet (Gemeinden, Ziele, Strassen, Verbindungen, POI), die Korrekturen an
// der Liste und die reine Logik (Ausduennen, Abstaende, Fragen, Auswahl).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { BOX, PLACES } from '../js/places.js?v=17';
import * as H from '../js/horgen.js?v=17';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const J = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const data = J('data/horgen.json'), geo = J('data/horgen-geo.json').ketten, poi = J('data/horgen-poi.json').poi;
const regions = J('data/regions.json').regions;
const set = H.buildSet(data, PLACES);
const gemName = set.gemName;
const seeded = (seed = 7) => () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);

const inRing = (lat, lng, ring) => { // ring: [[lng, lat], ...]
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
};
const distToRegion = (lat, lng, reg) => (reg.rings.some((r) => inRing(lat, lng, r)) ? 0
  : Math.min(...reg.rings.map((r) => H.distToLine(lat, lng, r.map(([x, y]) => [y, x])))));

test('Quelle und Lizenz sind angegeben (OSM, ODbL)', () => {
  assert.match(data.attribution, /OpenStreetMap/); assert.match(data.attribution, /ODbL/);
  assert.ok(data.fetched);
});

test('9 Gemeinden, Wädenswil zuerst, Reihenfolge lückenlos', () => {
  assert.equal(data.gemeinden.length, 9);
  const sorted = data.gemeinden.slice().sort((a, b) => a.order - b.order);
  assert.equal(sorted[0].id, 'waedenswil');
  assert.deepEqual(sorted.map((g) => g.order), sorted.map((_, i) => i + 1));
  assert.equal(new Set(data.gemeinden.map((g) => g.id)).size, 9);
  for (const g of data.gemeinden) assert.ok(regions.some((r) => r.id === g.id && r.kind === 'gemeinde'), 'keine Grenze für ' + g.id);
});

test('Ziele: eindeutige IDs, im Gebiet, in ihrer Gemeinde (oder höchstens 400 m davor am See), gültiger Status', () => {
  assert.ok(data.ziele.length >= 40);
  assert.equal(new Set(data.ziele.map((z) => z.id)).size, data.ziele.length);
  const gems = new Set(data.gemeinden.map((g) => g.id));
  for (const z of data.ziele) {
    assert.ok(gems.has(z.gem), z.id);
    assert.ok(z.lat > BOX.south - 0.1 && z.lat < BOX.north && z.lng > BOX.west && z.lng < BOX.east + 0.05, 'ausserhalb: ' + z.id);
    assert.ok(['ok', 'korrigiert', 'ergaenzt'].includes(z.status), z.id + ' ' + z.status);
    assert.ok(z.name && z.label);
    const d = distToRegion(z.lat, z.lng, regions.find((r) => r.id === z.gem));
    assert.ok(d <= 400, `${z.id} liegt ${Math.round(d)} m ausserhalb von ${z.gem}`);
    if (z.ref) assert.ok(PLACES.some((p) => p.id === z.ref), 'ref fehlt: ' + z.ref);
  }
  for (const g of data.gemeinden) assert.ok(data.ziele.some((z) => z.gem === g.id), 'Gemeinde ohne Ziel: ' + g.id);
});

test('Korrekturen an der Liste: Spitäler, Hirzelstrasse, Langnau-Gattikon, Burghalden', () => {
  const byName = (n) => data.ziele.find((z) => z.name.includes(n) || z.label.includes(n));
  assert.ok(!data.ziele.some((z) => /Spital Thalwil|Spital Wädenswil/.test(z.name)), 'es gibt kein Spital Thalwil/Wädenswil');
  assert.ok(data.gestrichen.includes('Spital Thalwil') && data.gestrichen.includes('Spital Wädenswil'));
  assert.ok(data.korrekturen.length >= 5);
  assert.ok(data.korrekturen.every((k) => k.was && k.text && k.art));
  assert.equal(set.gemOfPlace[byName('See-Spital').id], 'horgen');
  const hirz = data.strassen.find((s) => s.name === 'Hirzelstrasse');
  assert.equal(hirz.gem, 'waedenswil');
  const gat = data.ziele.find((z) => /Gattikon/.test(z.name));
  assert.equal(gat.gem, 'langnau');
  const burg = data.ziele.find((z) => /Burghalden/.test(z.name));
  assert.equal(burg.gem, 'richterswil');
  assert.ok(!data.ziele.some((z) => /Oberdorf/.test(z.name) && z.gem !== 'waedenswil' && z.gem !== 'horgen'));
});

test('Strassen: Geometrie vorhanden, Beschriftungspunkt und Länge plausibel, Gemeinde gültig', () => {
  assert.ok(data.strassen.length >= 30);
  assert.equal(new Set(data.strassen.map((s) => s.id)).size, data.strassen.length);
  const gems = new Set(data.gemeinden.map((g) => g.id));
  for (const s of data.strassen) {
    assert.ok(gems.has(s.gem) && s.name && s.laengeM > 50, s.id);
    const ch = geo[s.id]; assert.ok(ch && ch.length > 0, 'keine Geometrie: ' + s.id);
    assert.ok(ch.every((c) => c.length >= 2 && c.every(([la, lo]) => la > 47 && la < 47.5 && lo > 8.4 && lo < 8.8)), s.id);
    const [la, lo, deg] = s.lbl; assert.ok(deg >= -90 && deg <= 90, 'Winkel ' + s.id);
    assert.ok(H.distToChains(la, lo, ch) < 60, 'Beschriftung liegt nicht an der Strasse: ' + s.id);
    assert.ok(Array.isArray(s.auchIn));
  }
  // Dieselbe Seestrasse kommt in mehreren Gemeinden vor, getrennt
  const see = data.strassen.filter((s) => s.name === 'Seestrasse'); assert.ok(see.length >= 3);
  assert.equal(new Set(see.map((s) => s.gem)).size, see.length);
  for (const g of ['waedenswil', 'horgen', 'thalwil', 'richterswil', 'adliswil']) assert.ok(data.strassen.some((s) => s.gem === g), 'keine Strasse in ' + g);
});

test('Verbindungen: Antworten sind Strassen der genannten Gemeinden; Horgen–Hirzel = Zugerstrasse', () => {
  assert.ok(data.verbindungen.length >= 8);
  for (const c of data.verbindungen) {
    assert.ok(c.antwort.length >= 1 && c.gems.length >= 1, c.id);
    assert.ok(H.conStreetIds(data, c).length >= 1, 'keine Strasse zum Hervorheben: ' + c.id);
  }
  assert.deepEqual(data.verbindungen.find((c) => c.id === 'v-horgen-hirzel').antwort, ['Zugerstrasse']);
});

test('POI: gültige Kategorien, alle neun vertreten, Koordinaten im Bezirk, Namen nicht leer', () => {
  const ids = new Set(H.CATS.map((c) => c.id));
  assert.equal(H.CATS.length, 9);
  const count = {};
  for (const p of poi) {
    assert.ok(ids.has(p.c), p.c); count[p.c] = (count[p.c] || 0) + 1;
    assert.ok(p.n && p.n.length > 1, 'Name fehlt');
    assert.ok(p.la > 47.1 && p.la < 47.4 && p.lo > 8.4 && p.lo < 8.8, p.n);
  }
  for (const c of ids) assert.ok(count[c] > 0, 'keine POI in ' + c);
  assert.ok(count.altersheim >= 10 && count.hotel >= 8 && count.spital >= 2, JSON.stringify(count));
  for (const c of H.CATS) assert.ok(c.code && c.color && c.label, c.id);
  assert.ok(H.CAT_BY_ID.spital.code === 'H' && H.CAT_BY_ID.altersheim.code === 'AH');
  assert.equal(H.CAT_BY_ID.schule.on, false);
});

test('Strassenstil: 4–6 Pastelltöne, 6 px, Deckkraft 0.5, Nachbarn unterscheiden sich', () => {
  assert.ok(H.PALETTE.length >= 4 && H.PALETTE.length <= 6);
  assert.equal(H.STREET_WEIGHT, 6); assert.equal(H.STREET_OPACITY, 0.5);
  for (let g = 0; g < 9; g++) for (let s = 0; s < 10; s++) assert.notEqual(H.streetColor(g, s), H.streetColor(g, s + 1));
});

test('Abstände: Punkt-Linie, mehrere Linien', () => {
  const line = [[47.25, 8.6], [47.25, 8.61]];
  assert.ok(H.distToLine(47.25, 8.605, line) < 0.5);
  const d = H.distToLine(47.2509, 8.605, line); assert.ok(d > 95 && d < 105, 'ca. 100 m: ' + d);
  assert.ok(H.distToChains(47.2509, 8.605, [[[47.3, 8.6], [47.3, 8.61]], line]) < 105);
  assert.equal(H.distToLine(47.25, 8.6, [[47.25, 8.6]]), Infinity);
});

test('Ausdünnen: wichtige zuerst, Mindestabstand, Limit; Abstand wächst mit dem Zoom nach unten', () => {
  const items = [{ x: 0, y: 0, prio: 2 }, { x: 10, y: 0, prio: 1 }, { x: 100, y: 0, prio: 3 }, { x: 105, y: 0, prio: 0 }];
  const k = H.thin(items, 30);
  assert.deepEqual(k.map((i) => i.prio).sort(), [0, 1]); // 105/100 und 10/0: je der Wichtigere bleibt
  assert.equal(H.thin(items, 30, 1).length, 1);
  assert.equal(H.thin(items, 1).length, 4);
  assert.ok(H.badgeSpacing(14) > H.badgeSpacing(16) && H.badgeSpacing(16) > H.badgeSpacing(18));
  assert.ok(H.BADGE_ZOOM >= 13 && H.STREET_ZOOM <= H.BADGE_ZOOM && H.LABEL_ZOOM >= H.STREET_ZOOM);
});

test('Auswahl: parseSel, poolFor, Wädenswil zuerst, bestehende Orte wiederverwendet', () => {
  assert.deepEqual(H.parseSel('horgen'), { horgen: true, gem: null });
  assert.deepEqual(H.parseSel('horgen:thalwil'), { horgen: true, gem: 'thalwil' });
  assert.equal(H.parseSel('stufe1').horgen, false); assert.deepEqual(H.poolFor(set, 'alle'), []);
  assert.equal(H.poolFor(set, 'horgen').length, data.ziele.length);
  assert.ok(H.poolFor(set, 'horgen:horgen').every((p) => set.gemOfPlace[p.id] === 'horgen'));
  assert.equal(set.gemOfPlace[set.pool[0].id], 'waedenswil');
  const ref = data.ziele.find((z) => z.ref); assert.ok(set.pool.includes(PLACES.find((p) => p.id === ref.ref)));
  const neu = data.ziele.find((z) => !z.ref); assert.equal(set.pool.find((p) => p.id === neu.id).horgen, true);
});

test('Artikel und Titel: der Auweg, die Seestrasse; mehrdeutige Namen mit Gemeinde', () => {
  assert.equal(H.art('Auweg'), 'der'); assert.equal(H.art('Auweg', 'akk'), 'den'); assert.equal(H.art('Seestrasse'), 'die');
  const see = data.strassen.find((s) => s.name === 'Seestrasse' && s.gem === 'horgen');
  assert.equal(H.isUniqueStreet(see), false);
  assert.equal(H.streetTitle(see, gemName), 'Seestrasse (Horgen)');
  const q = H.strItems(data, gemName).find((i) => i.s.id === see.id); assert.match(q.text, /Seestrasse in Horgen/);
});

test('Gemeinde-Fragen: nur eindeutige Strassen, richtige Antwort immer unter genau 4 Optionen', () => {
  const items = H.gemItems(data, set); assert.ok(items.length >= 20);
  for (const it of items) {
    if (it.kind === 'strasse') assert.ok(H.isUniqueStreet(it.s));
    for (let i = 0; i < 5; i++) {
      const o = H.gemOptions(data, it.gem, seeded(i + 1));
      assert.equal(o.length, 4); assert.equal(new Set(o.map((x) => x.id)).size, 4); assert.ok(o.some((x) => x.id === it.gem));
    }
  }
  assert.ok(!items.some((i) => i.kind === 'ziel' && /Horgen/.test(i.p.name + i.p.label) && i.gem === 'horgen'), 'Name verrät Gemeinde');
});

test('Verbindungsfragen: 4 Optionen, mindestens eine richtige, Hirzel → Zugerstrasse', () => {
  for (const it of H.conItems(data)) {
    for (let i = 0; i < 5; i++) {
      const o = H.conOptions(data, it.c, seeded(i + 3));
      assert.equal(o.length, 4); assert.equal(new Set(o.map((x) => x.id)).size, 4);
      assert.equal(o.filter((x) => x.right).length, 1);
      assert.ok(o.filter((x) => !x.right).every((x) => !it.c.antwort.includes(x.id)));
    }
  }
  const hz = H.conItems(data).find((i) => i.c.id === 'v-horgen-hirzel');
  assert.equal(hz.text, 'Horgen nach Hirzel: über welche Strasse?');
  assert.equal(H.conOptions(data, hz.c).find((o) => o.right).id, 'Zugerstrasse');
});

test('Fortschritt: Lernobjekte mit eigenen Schlüsseln, kollidieren nicht mit bestehenden Orten', () => {
  const all = H.learnItems(data, set);
  assert.equal(all.length, data.ziele.length + data.strassen.length);
  assert.equal(H.learnItems(data, set, 'horgen').length, data.ziele.filter((z) => z.gem === 'horgen').length + data.strassen.filter((s) => s.gem === 'horgen').length);
  assert.equal(new Set(all.map((i) => i.id)).size, all.length);
  assert.equal(H.KEY.str('a'), 'str:a'); assert.equal(H.KEY.gem('a'), 'gem:a'); assert.equal(H.KEY.con('a'), 'con:a');
});


test('Strassennamen: wiederholt entlang der Linie, Winkel lesbar, Abstand wächst mit Zoom nach unten', () => {
  const line = [[47.26, 8.59], [47.26, 8.62]]; // ~2.3 km ostwärts
  const pts = H.sampleAlong([line], 400);
  assert.ok(pts.length >= 4, 'alle 400 m: ' + pts.length);
  for (let i = 1; i < pts.length; i++) {
    const d = H.distM([pts[i - 1].lat, pts[i - 1].lng], [pts[i].lat, pts[i].lng]);
    assert.ok(d > 350 && d < 450, 'Abstand ' + d);
  }
  assert.ok(pts.every((p) => Math.abs(p.deg) <= 20)); // fast waagrecht
  const short = H.sampleAlong([[[47.25, 8.6], [47.2504, 8.6]]], 400);
  assert.equal(short.length, 1); // kurze Kette: ein Punkt in der Mitte
  assert.deepEqual(H.sampleAlong([[]], 400), []);
  assert.ok(H.labelSpacingM(14) > H.labelSpacingM(16));
  assert.ok(H.labelSpacingM(14) >= 280 && H.LABEL_ZOOM === 14 && H.HOUSE_ZOOM === 17);
});

test('Textrahmen ohne Überlappung (thinBoxes)', () => {
  const items = [
    { x: 0, y: 0, w: 80, h: 16, deg: 0, prio: 2, id: 'a' },
    { x: 10, y: 0, w: 80, h: 16, deg: 0, prio: 1, id: 'b' }, // überlappt a, wichtiger
    { x: 200, y: 0, w: 80, h: 16, deg: 0, prio: 3, id: 'c' },
  ];
  const k = H.thinBoxes(items, 4);
  assert.deepEqual(k.map((i) => i.id).sort(), ['b', 'c']);
  const box = H.labelBox(0, 0, 100, 20, 90);
  assert.ok(box.t < -40 && box.b > 40 && box.r - box.l < 25); // hochkant
});

test('Hausnummern-Datei: Lizenz, 9 Gemeinden, im Gebiet, Anfang/Ende markiert, Asylstrasse 19', () => {
  const raw = J('data/horgen-hausnummern.json');
  assert.match(raw.attribution, /OpenStreetMap/); assert.match(raw.attribution, /ODbL/);
  assert.ok(raw.fetched && raw.str.length > 50 && raw.gem.length === 9);
  const hs = H.unpackHouses(raw);
  assert.equal(hs.length, raw.h.length); assert.ok(hs.length >= 4000);
  const gems = new Set(hs.map((h) => h.gem));
  for (const g of data.gemeinden) assert.ok(gems.has(g.id), 'keine Nummern in ' + g.id);
  for (const h of hs) {
    assert.ok(h.n && h.str && h.la > BOX.south - 0.01 && h.la < BOX.north && h.lo > BOX.west && h.lo < BOX.east + 0.05, h.str + ' ' + h.n);
  }
  assert.ok(hs.filter((h) => h.end).length >= 20);
  assert.ok(hs.some((h) => h.str === 'Asylstrasse' && h.n === '19' && h.gem === 'horgen'));
  // bekannte Lücken: OSM ist unvollständig; Datei darf nicht leer an einer wichtigen Strasse sein
  for (const name of ['Seestrasse', 'Zugerstrasse', 'Bahnhofstrasse']) {
    assert.ok(hs.filter((h) => h.str === name).length >= 20, name);
  }
});

test('Hausnummern-Index: nur sichtbarer Ausschnitt, nächste Nummer', () => {
  const hs = H.unpackHouses(J('data/horgen-hausnummern.json'));
  const at = H.houseIndex(hs);
  const see = hs.filter((h) => h.str === 'Asylstrasse' && h.n === '19' && h.gem === 'horgen')[0];
  const box = at(see.la - 0.001, see.lo - 0.001, see.la + 0.001, see.lo + 0.001);
  assert.ok(box.length >= 1 && box.length < hs.length / 5);
  const n = H.nearestHouse(at, see.la, see.lo, 20);
  assert.ok(n && n.n === '19' && n.str === 'Asylstrasse');
  assert.equal(H.nearestHouse(at, 47.0, 8.0, 40), null);
  assert.equal(H.houseText(n, 'Horgen'), 'Asylstrasse 19 · Horgen');
});
