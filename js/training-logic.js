// Trainings-Seite (Testseite, training.html): reine Logik ohne Browser, mit "node --test" geprueft (tests/training.test.mjs).
// Eigener Lernstand nur fuer diese Seite: localStorage-Schluessel TRAIN_KEY. Der Lernstand der Haupt-App
// (taxi-lernkarte-v1, js/store.js, js/repeat.js) wird NICHT gelesen und NICHT veraendert.
// Daten: data/horgen.json (Ziele, Strassen, Verbindungen), data/horgen-geo.json (Strassen-Linien),
// data/horgen-hausnummern.json (Hausnummern), data/pz/zh-horgen.json (Gemeindegrenzen, Koordinaten [lng, lat]).
// Quelle: © OpenStreetMap-Mitwirkende (ODbL), © swisstopo. Lernhilfe, kein Navi.
import { buildSet, unpackHouses, distM, art, isUniqueStreet, conOptions } from './horgen.js?v=21';
import { shuffle } from './quiz.js?v=21';

export const TRAIN_KEY = 'taxi-lernkarte-training-v1';
const MIN = 60e3, DAY = 24 * 3600e3;
/** Wiederhol-Abstaende nur fuer die Trainingsseite: Stufe 0 bis 7. */
export const INTERVALS_MS = [2 * MIN, 10 * MIN, DAY, 3 * DAY, 7 * DAY, 14 * DAY, 30 * DAY, 90 * DAY];
export const MAX_BOX = INTERVALS_MS.length - 1;
/** «Sicher» ab Stufe 2: zweimal richtig, mit mindestens 10 Minuten Pause dazwischen. */
export const SICHER_BOX = 2;
/** «Gelernt»: oberste Stufe erreicht (90 Tage). Der Eintrag bleibt stehen (anders als repeat.js). */
export const GELERNT_BOX = MAX_BOX;
export const SESSION_N = 10;
export const LEVELS = ['leicht', 'mittel', 'schwer'];
export const THEMES = { orte: 'Orte', strassen: 'Strassen', haus: 'Hausnummern', alles: 'Gemischt', gebiete: 'Gemeinden & Ortschaften' };
/** Kantone, fuer die es Gemeinde- und Ortschaftsgrenzen gibt (data/gem/<kanton>.json). */
export const KANTONE = ['zh', 'sz', 'sg', 'zg'];
/** Treffer-Radien (Meter) beim Tippen. */
export const HIT = { str: 80, haus: 100, wo: 0 };
export const SNAP_PX = 34;

// ---------------------------------------------------------------- Speicher
export const DEFAULT_TRAIN = () => ({ v: 2, rep: {}, level: 'leicht', sat: false, theme: 'orte', gem: null, kanton: 'zh' });
export function readTrain(storage) {
  const s = DEFAULT_TRAIN();
  try {
    const d = JSON.parse(storage.getItem(TRAIN_KEY) || 'null');
    if (d && typeof d === 'object') {
      if (d.rep && typeof d.rep === 'object') s.rep = d.rep;
      if (LEVELS.includes(d.level)) s.level = d.level;
      if (THEMES[d.theme]) s.theme = d.theme;
      s.sat = d.sat === true;
      // v2: gewaehlte Gemeinde (null = alle). Aeltere Staende (v1) haben das Feld nicht: dann alle Gemeinden, der Lernstand (rep) bleibt unveraendert.
      if (KANTONE.includes(d.kanton)) s.kanton = d.kanton;   // v2: gewaehlter Kanton (Standard Zuerich)
      if (typeof d.gem === 'string' && /^[a-z][a-z-]{0,40}$/.test(d.gem)) s.gem = d.gem;
    }
  } catch { /* kaputt: neu anfangen */ }
  return s;
}
export function writeTrain(storage, s) { try { storage.setItem(TRAIN_KEY, JSON.stringify(s)); return true; } catch { return false; } }

// ---------------------------------------------------------------- Wiederholung
/** Antwort eintragen. Richtig: naechste Stufe (nur wenn faellig oder neu). Falsch: Stufe 0, in 2 Minuten wieder faellig. */
export function record(rep, key, ok, now = Date.now()) {
  const e = rep[key];
  if (!ok) {
    rep[key] = { box: 0, due: now + INTERVALS_MS[0], right: e?.right ?? 0, wrong: (e?.wrong ?? 0) + 1, last: now };
    return rep[key];
  }
  if (!e) { rep[key] = { box: 1, due: now + INTERVALS_MS[1], right: 1, wrong: 0, last: now }; return rep[key]; }
  if (e.due <= now) { e.box = Math.min(e.box + 1, MAX_BOX); e.due = now + INTERVALS_MS[e.box]; }
  e.right = (e.right ?? 0) + 1; e.last = now;
  return e;
}
export const boxOf = (rep, key) => rep[key]?.box ?? -1;
export const isSicher = (rep, key) => boxOf(rep, key) >= SICHER_BOX;
export const isDue = (rep, key, now = Date.now()) => !!rep[key] && rep[key].due <= now;

/** Fragen-Reihenfolge: zuerst faellige (aelteste zuerst), dann neue (in der gegebenen Reihenfolge), zuletzt noch nicht faellige (bald faellig zuerst). */
export function pickQueue(keys, rep, n = SESSION_N, now = Date.now()) {
  const due = [], fresh = [], later = [];
  for (const k of keys) { const e = rep[k]; if (!e) fresh.push(k); else if (e.due <= now) due.push(k); else later.push(k); }
  due.sort((a, b) => rep[a].due - rep[b].due);
  later.sort((a, b) => rep[a].due - rep[b].due);
  return [...due, ...fresh, ...later].slice(0, n);
}

/** Anteil sicherer Eintraege (0..1). */
export function share(keys, rep) { return keys.length ? keys.filter((k) => isSicher(rep, k)).length / keys.length : 0; }
/** Ampel: rot unter 30 %, gelb ab 30 %, gruen ab 80 %. */
export const ampel = (p) => (p >= 0.8 ? 'gruen' : p >= 0.3 ? 'gelb' : 'rot');

/** Wann wieder? Fuer die Rueckmeldung: «in 10 Min.», «in 3 Tagen». */
export function whenText(ms) {
  if (ms < 3600e3) return `in ${Math.round(ms / MIN)} Minuten`;
  const d = Math.round(ms / DAY);
  return d <= 1 ? 'morgen' : `in ${d} Tagen`;
}

// ---------------------------------------------------------------- Lernobjekte
/** Gemeinde-Id im Puzzle (zh-horgen.json) -> Id in horgen.json (z. B. langnau-am-albis -> langnau). */
export function regionGem(regionId, gemIds) {
  if (gemIds.includes(regionId)) return regionId;
  return gemIds.find((g) => regionId.startsWith(g + '-')) || null;
}

/** Hausnummern als Lernobjekte: pro Lernstrasse 4 Nummern (kleinste, zwei dazwischen, groesste). So lernt man, wie die Nummern laufen. */
export function housePicks(houses, strassen, per = 4) {
  const out = [];
  for (const s of strassen) {
    const own = houses.filter((h) => h.str === s.name && h.gem === s.gem && /^\d+[a-z]?$/i.test(h.n));
    const byNr = new Map();
    for (const h of own) { const k = h.n.toLowerCase(); if (!byNr.has(k)) byNr.set(k, h); }
    const list = [...byNr.values()].sort((a, b) => parseInt(a.n, 10) - parseInt(b.n, 10) || a.n.localeCompare(b.n));
    if (list.length < 2) continue;
    const idx = [...new Set(Array.from({ length: Math.min(per, list.length) }, (_, i) => Math.round(i * (list.length - 1) / (Math.min(per, list.length) - 1))))];
    const range = `${list[0].n}–${list[list.length - 1].n}`;
    for (const i of idx) out.push({ key: `haus:${s.id}:${list[i].n}`, kind: 'haus', gem: s.gem, gems: [s.gem], s, h: list[i], range });
  }
  return out;
}

/** Alle Lernobjekte der Seite. houses darf fehlen (dann keine Hausnummer-Fragen). */
export function buildItems(data, places, houses = []) {
  const set = buildSet(data, places);
  const gemIds = data.gemeinden.map((g) => g.id);
  const orte = set.pool.map((p) => {
    const gem = set.gemOfPlace[p.id];
    const gn = set.gemName[gem];
    const nameHasGem = (p.name + ' ' + (p.label || '')).includes(gn.split(' ')[0]);
    return { key: 'ort:' + p.id, kind: 'ort', gem, gems: [gem], p, types: nameHasGem ? ['wo', 'welcher'] : ['wo', 'welcher', 'gemeinde'] };
  });
  const strassen = data.strassen.map((s) => ({
    key: 'str:' + s.id, kind: 'str', gem: s.gem, gems: [s.gem], s,
    text: isUniqueStreet(s) ? `Zeig mir ${art(s.name, 'akk')} ${s.name}` : `Zeig mir ${art(s.name, 'akk')} ${s.name} in ${set.gemName[s.gem]}`,
  }));
  const con = data.verbindungen.map((c) => ({ key: 'con:' + c.id, kind: 'con', gem: c.gems[0], gems: c.gems, c, text: `Von ${c.von} nach ${c.nach}: über welche Strasse?` }));
  const haus = housePicks(houses, data.strassen);
  return { set, gemIds, orte, strassen, con, haus, all: [...orte, ...strassen, ...con, ...haus] };
}

/** Lernobjekte eines Themas, optional nur eine Gemeinde. Gemischt: abwechselnd Ort, Strasse, Hausnummer, Verbindung. */
export function themeItems(items, theme, gem = null) {
  const f = (l) => (gem ? l.filter((i) => i.gems.includes(gem)) : l);
  if (theme === 'gebiete') return [];   // Flaechen (Gemeinden/Ortschaften) kommen aus areaScope, nicht aus den Zielen
  if (theme === 'orte') return f(items.orte);
  if (theme === 'strassen') return interleave([f(items.strassen), f(items.con)]);
  if (theme === 'haus') return f(items.haus);
  return interleave([f(items.orte), f(items.strassen), f(items.haus), f(items.con)]);
}
export function interleave(lists) {
  const out = []; const max = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < max; i++) for (const l of lists) if (i < l.length) out.push(l[i]);
  return out;
}

/** Frageart fuer einen Ort: wechselt mit jeder Antwort (Wo liegt? / Welcher Ort? / Welche Gemeinde?). */
export function ortType(item, rep) {
  const e = rep[item.key]; const n = (e?.right ?? 0) + (e?.wrong ?? 0);
  return item.types[n % item.types.length];
}

/** Vier Antworten fuer «Welcher Ort ist markiert?»: wenn moeglich aus derselben Gemeinde. */
export function ortOptions(orte, item, rng = Math.random) {
  const same = shuffle(orte.filter((o) => o.key !== item.key && o.gem === item.gem), rng);
  const other = shuffle(orte.filter((o) => o.key !== item.key && o.gem !== item.gem), rng);
  const names = new Set([item.p.name]); const wrong = [];
  for (const o of [...same, ...other]) { if (wrong.length >= 3) break; if (!names.has(o.p.name)) { names.add(o.p.name); wrong.push(o); } }
  return shuffle([item, ...wrong], rng).map((o) => ({ id: o.key, label: o.p.name, right: o.key === item.key }));
}
/** Vier Gemeinden: die richtige und drei andere (zuerst Nachbarn in der Liste, damit es nicht zu leicht ist). */
export function gemChoices(data, gem, rng = Math.random) {
  const others = shuffle(data.gemeinden.filter((g) => g.id !== gem), rng).slice(0, 3);
  return shuffle([data.gemeinden.find((g) => g.id === gem), ...others], rng).map((g) => ({ id: g.id, label: g.name, right: g.id === gem }));
}
export const conChoices = (data, c, rng) => conOptions(data, c, rng);

/** Getippter Punkt: naechster Ort im Umkreis von SNAP_PX Bildschirm-Pixeln (pts = [{key, x, y}]) oder null. */
export function snapTap(pts, x, y, maxPx = SNAP_PX) {
  let best = null, bd = maxPx;
  for (const p of pts) { const d = Math.hypot(p.x - x, p.y - y); if (d <= bd) { bd = d; best = p; } }
  return best;
}
export const dist = (a, b) => distM([a.lat, a.lng], [b.lat, b.lng]);

/** Beschriftungspunkt eines Rings [[lng,lat],...]: Flaechenschwerpunkt; [lat, lng]. */
export function ringCenter(ring) {
  let a = 0, x = 0, y = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    a += f; x += (ring[j][0] + ring[i][0]) * f; y += (ring[j][1] + ring[i][1]) * f;
  }
  if (!a) return [ring[0][1], ring[0][0]];
  return [y / (3 * a), x / (3 * a)];
}
/** Groesster Ring einer Region (fuer die Beschriftung). */
export function mainRing(rings) {
  let best = rings[0], ba = -1;
  for (const r of rings) { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; if (Math.abs(a) > ba) { ba = Math.abs(a); best = r; } }
  return best;
}

// ---------------------------------------------------------------- Gemeinde- und Ortschaftsgrenzen, Namen in jeder Zoomstufe
/** Ab dieser Zoomstufe zeigt die Karte die gestrichelten Ortschaftsgrenzen mit ihren kleineren Namen. */
export const ORT_ZOOM = 12;
/** Ist der Punkt (lng, lat) in einem Ring [[lng, lat], ...]? (Strahlverfahren) */
export function pointInRing(lng, lat, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** Vorzeichenbehaftete Flaeche eines Polygons [{x, y}, ...]. */
export function polyArea(p) { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j].x * p[i].y - p[i].x * p[j].y; return a / 2; }
/** Schwerpunkt eines Polygons [{x, y}, ...] (bei Flaeche 0: Mittel der Punkte). */
export function polyCentroid(p) {
  const A = polyArea(p);
  if (!p.length) return null;
  if (Math.abs(A) < 1e-9) return { x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length };
  let x = 0, y = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const f = p[j].x * p[i].y - p[i].x * p[j].y; x += (p[j].x + p[i].x) * f; y += (p[j].y + p[i].y) * f; }
  return { x: x / (6 * A), y: y / (6 * A) };
}
/** Polygon auf ein Rechteck {x0, y0, x1, y1} zuschneiden (Sutherland-Hodgman). */
export function clipPoly(poly, r) {
  const edges = [
    [(q) => q.x >= r.x0, (a, b) => { const t = (r.x0 - a.x) / (b.x - a.x); return { x: r.x0, y: a.y + t * (b.y - a.y) }; }],
    [(q) => q.x <= r.x1, (a, b) => { const t = (r.x1 - a.x) / (b.x - a.x); return { x: r.x1, y: a.y + t * (b.y - a.y) }; }],
    [(q) => q.y >= r.y0, (a, b) => { const t = (r.y0 - a.y) / (b.y - a.y); return { x: a.x + t * (b.x - a.x), y: r.y0 }; }],
    [(q) => q.y <= r.y1, (a, b) => { const t = (r.y1 - a.y) / (b.y - a.y); return { x: a.x + t * (b.x - a.x), y: r.y1 }; }],
  ];
  let out = poly;
  for (const [inside, cut] of edges) {
    const inp = out; out = [];
    for (let i = 0; i < inp.length; i++) {
      const a = inp[i], b = inp[(i + 1) % inp.length];
      if (inside(b)) { if (!inside(a)) out.push(cut(a, b)); out.push(b); } else if (inside(a)) out.push(cut(a, b));
    }
    if (!out.length) break;
  }
  return out;
}
/** Groesse eines Gemeindenamens (Schrift 17 px fett) und eines Ortschaftsnamens (13 px) auf dem Bildschirm. */
export const gemLabelSize = (text, scale = 1) => ({ w: Math.round((String(text).length * 9.6 + 18) * scale), h: Math.round(28 * scale) });
export const ortLabelSize = (text) => ({ w: Math.round(String(text).length * 7.2 + 12), h: 20 });
/**
 * Namen von Gemeinden (und Ortschaften) so setzen, dass sie in JEDER Zoomstufe sichtbar sind, solange ein Teil der Flaeche im Bild ist:
 * die Flaeche wird auf das Bild (abzueglich halber Namensgroesse) zugeschnitten und der Schwerpunkt des sichtbaren Teils genommen.
 * regions = [{id, text, rings: [[{x, y}, ...], ...] (Bildschirmpunkte), prio, size: {w, h}}], view = {w, h}.
 * Ohne Ueberdeckung: kleinere Flaechen zuerst, groessere weichen aus (Versatz nach oben/unten/seitlich); wer nirgends Platz hat, bleibt weg.
 * Gibt [{id, x, y, w, h}] zurueck (x, y = Mitte des Namens).
 */
export function placeRegionLabels(regions, view, minArea = 600) {
  const cands = [];
  for (const r of regions) {
    const { w, h } = r.size;
    const rect = { x0: 3 + w / 2, y0: 3 + h / 2, x1: view.w - 3 - w / 2, y1: view.h - 3 - h / 2 };
    if (rect.x1 <= rect.x0 || rect.y1 <= rect.y0) continue;
    let best = null;
    for (const ring of r.rings) {
      const c = clipPoly(ring, rect);
      if (c.length < 3) continue;
      const a = Math.abs(polyArea(c));
      if (a >= ((r.prio ?? 0) <= 0 ? 20 : minArea) && (!best || a > best.a)) best = { a, c: polyCentroid(c), clip: c };   // wichtige Namen auch bei kleinen Flaechen
    }
    if (best) cands.push({ ...r, a: best.a, cx: best.c.x, cy: best.c.y, rect });
  }
  const placed = [], out = [];
  const overlap = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2;
  for (const r of cands.sort((p, q) => (p.prio ?? 0) - (q.prio ?? 0) || (p.rank ?? p.a) - (q.rank ?? q.a))) {
    const { w, h } = r.size;
    let offs = [[0, 0], [0, -h], [0, h], [-w / 2, 0], [w / 2, 0], [0, -2 * h], [0, 2 * h], [-w / 2, -h], [w / 2, -h], [-w / 2, h], [w / 2, h]];
    if ((r.prio ?? 0) <= 0) {   // wichtige Namen (Bezirk Horgen, gewaehlte Gemeinde, Kantone): notfalls weiter weg suchen, nach Abstand sortiert
      for (let dy = -3.5 * h; dy <= 3.5 * h; dy += h / 2) for (const dx of [-w, -w * 0.75, -w / 2, 0, w / 2, w * 0.75, w]) offs.push([dx, dy]);
      offs = offs.filter((o, i) => i < 11 || true).sort((a, b) => Math.hypot(a[0], a[1] * 1.6) - Math.hypot(b[0], b[1] * 1.6));
    }
    for (const [dx, dy] of offs) {
      const x = Math.min(r.rect.x1, Math.max(r.rect.x0, r.cx + dx)), y = Math.min(r.rect.y1, Math.max(r.rect.y0, r.cy + dy));
      const box = { x, y, w, h };
      if (placed.some((p) => overlap(p, box))) continue;
      placed.push(box); out.push({ id: r.id, ...box }); break;
    }
  }
  return out;
}
/**
 * Welche Gemeindenamen zeigt die Karte bei dieser Zoomstufe? Weit weg nur Kantone, dann nur grosse Gemeinden, ganz nah alle.
 * Die 9 Horgener Gemeinden (always) sind immer dabei, sobald sie im Bild sind (und der Zoom fuer Gemeinden reicht).
 */
export function gemMinKm2(zoom) { return zoom < 9.5 ? Infinity : zoom < 10.5 ? 25 : zoom < 11.5 ? 8 : zoom < 12.5 ? 2.5 : 0; }
export const gemShown = (zoom, km2, always = false) => (always ? zoom >= 9.5 : km2 >= gemMinKm2(zoom));
/** Ab dieser Zoomstufe: Ortsteile (OSM-Punkte) mit Namen. */
export const PLACE_ZOOM = 13.5;
export const bboxHit = (a, b, m = 0) => a[0] <= b[2] + m && b[0] <= a[2] + m && a[1] <= b[3] + m && b[1] <= a[3] + m;
export const bboxUnion = (list) => list.reduce((u, b) => [Math.min(u[0], b[0]), Math.min(u[1], b[1]), Math.max(u[2], b[2]), Math.max(u[3], b[3])], [180, 90, -180, -90]);
/** Nachbargemeinden: Gemeinden desselben Kantons, deren Rahmen den der Gemeinde beruehrt (grob, genug zum Ueben). */
export const neighbourGems = (gems, g) => gems.filter((x) => x.id !== g.id && bboxHit(x.bbox, g.bbox, 0.002));

// ---------------------------------------------------------------- Gebiete ueben (Gemeinden und Ortschaften als Flaechen)
/**
 * Lernstoff fuer «Gemeinden & Ortschaften»: ohne gewaehlte Gemeinde alle Gemeinden des Kantons; mit gewaehlter Gemeinde ihre Ortschaften
 * (mindestens 2, sonst die Gemeinde selbst plus ihre Nachbarn, damit auch kleine Gemeinden eine Runde ergeben).
 * gems = Gemeinden des Kantons, orte = {gemeindeId: [Ortschaft, ...]}. Schluessel «g:<id>» und «o:<id>» (eigener Lernstand je Flaeche).
 */
export function areaScope(kanton, gems, orte, gem = null) {
  const mk = (g) => ({ key: 'g:' + g.id, kind: 'gebiet', level: 'gem', id: g.id, name: g.name, short: g.short || g.name, gem: g.id, kanton, gems: [g.id], rings: g.rings, bbox: g.bbox });
  if (!gem) return gems.map(mk);
  const g = gems.find((x) => x.id === gem);
  if (!g) return [];
  const list = (orte?.[gem] || []);
  if (list.length >= 2) return list.map((o) => ({ key: 'o:' + o.id, kind: 'gebiet', level: 'ort', id: o.id, name: o.name, short: o.short || o.name, gem, kanton, gems: [gem], rings: o.rings, bbox: o.bbox, ortKind: o.kind }));
  return [g, ...neighbourGems(gems, g)].map(mk);
}
/** Fragetyp einer Flaeche nach Lernstand: neu/unsicher «Welche … ist das?» (Antwort waehlen), danach «Tippe auf …» (aus dem Kopf zeigen). */
export const areaType = (it, rep) => ((boxOf(rep, it.key) < 2) ? 'which' : 'tap') + (it.level === 'ort' ? 'O' : 'G');
/** 4 Antworten fuer «Welche Gemeinde/Ortschaft ist das?»: die richtige und 3 aus der Nachbarschaft (gleiche Art), gemischt. */
export function areaChoices(it, pool, rng = Math.random) {
  const same = pool.filter((x) => x.id !== it.id && x.level === it.level && x.name !== it.name);
  const near = shuffle(same.filter((x) => bboxHit(x.bbox, it.bbox, 0.03)), rng), far = shuffle(same.filter((x) => !bboxHit(x.bbox, it.bbox, 0.03)), rng);
  const others = [...near, ...far].slice(0, 3);
  return shuffle([it, ...others], rng).map((x) => ({ id: x.id, label: x.name, right: x.id === it.id }));
}
/** Welche Flaeche (Gemeinde/Ortschaft) liegt am Punkt? list = Flaechen mit rings und bbox. */
export function areaAt(list, lng, lat) {
  for (const a of list) if (a.bbox[0] <= lng && lng <= a.bbox[2] && a.bbox[1] <= lat && lat <= a.bbox[3] && a.rings.some((r) => pointInRing(lng, lat, r))) return a;
  return null;
}

/** Verraet ein Name (Ortschaft) die gestellte Frage? Dann bleibt er waehrend der Frage weg. Ohne Gross-/Kleinschreibung und Umlaute. */
export function revealsName(questionText, name) {
  const n = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ae|oe|ue/g, (m) => m[0]);
  const q = n(questionText), x = n(name).trim();
  return x.length > 1 && q.includes(x);
}

// ---------------------------------------------------------------- Namen auf der Karte
/** Kurzer Kartentext: «Wädenswil (Bahnhof)» -> «Wädenswil Bhf». */
export const shortName = (name) => String(name).replace(/\s*\(Bahnhof\)/, ' Bhf');
/** Gedraenge: wichtige Typen zuerst (kleiner = wichtiger). */
export const TYPE_PRIO = { Spital: 1, Bahnhof: 2, Hafen: 3, Ort: 3, Platz: 3, Amt: 4, Einkauf: 5 };
export const labelSize = (text) => ({ w: Math.round(String(text).length * 8.2 + 14), h: 24 });
const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Beschriftungen ohne Ueberdeckung platzieren. items = [{id, x, y, text, prio, force?}] (Bildschirmpunkte),
 * obstacles = [{x, y, w, h, id?}] (Boxen: Punkte, Gemeindenamen). Probiert rechts, links, oben, unten vom Punkt.
 * Wichtige zuerst (prio klein). Wer nirgends frei Platz hat, bleibt weg (erscheint beim Zoomen), ausser force (gefragtes Ziel).
 * Gibt [{id, box:{x,y,w,h}}] zurueck.
 */
export function placeLabels(items, obstacles, size, gap = 12) {
  const placed = [], out = [];
  const inside = (b) => b.x >= 2 && b.y >= 2 && b.x + b.w <= size.w - 2 && b.y + b.h <= size.h - 2;
  for (const it of [...items].sort((a, b) => (a.prio ?? 9) - (b.prio ?? 9))) {
    const { w, h } = labelSize(it.text);
    const cands = [
      { x: it.x + gap, y: it.y - h / 2 }, { x: it.x - gap - w, y: it.y - h / 2 },
      { x: it.x - w / 2, y: it.y - gap - h }, { x: it.x - w / 2, y: it.y + gap },
    ].map((c) => ({ ...c, w, h }));
    const free = (b) => inside(b) && !placed.some((p) => hit(p, b)) && !obstacles.some((o) => o.id !== it.id && hit(o, b));
    let box = cands.find(free);
    if (!box && it.force) box = cands.find((b) => inside(b) && !placed.some((p) => hit(p, b))) || cands.find(inside) || cands[0];
    if (!box) continue;
    placed.push(box); out.push({ id: it.id, box });
  }
  return out;
}
/** Die n naechsten Orte (Luftlinie) zu einem Ort, ohne ihn selbst. */
export function nearestOrte(orte, it, n = 5, maxM = 3000) {
  return orte.filter((o) => o.key !== it.key).map((o) => ({ o, d: distM([o.p.lat, o.p.lng], [it.p.lat, it.p.lng]) }))
    .filter((x) => x.d <= maxM).sort((a, b) => a.d - b.d).slice(0, n).map((x) => x.o);
}
/** Hintergrundkarte: Luftbild (ohne Beschriftung) erzwingen? Leicht darf die beschriftete Karte als Hilfe nutzen (ausser bei «Welcher Ort ist markiert?», da stuende der Name daneben). */
export function needsSat(level, type) { return level !== 'leicht' || type === 'welcher' || /^(tap|which)[GO]$/.test(type); }   // Flaechen-Fragen: die Karte truege die Namen
