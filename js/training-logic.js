// Trainings-Seite (Testseite, training.html): reine Logik ohne Browser, mit "node --test" geprueft (tests/training.test.mjs).
// Eigener Lernstand nur fuer diese Seite: localStorage-Schluessel TRAIN_KEY. Der Lernstand der Haupt-App
// (taxi-lernkarte-v1, js/store.js, js/repeat.js) wird NICHT gelesen und NICHT veraendert.
// Daten: data/horgen.json (Ziele, Strassen, Verbindungen), data/horgen-geo.json (Strassen-Linien),
// data/horgen-hausnummern.json (Hausnummern), data/pz/zh-horgen.json (Gemeindegrenzen, Koordinaten [lng, lat]).
// Quelle: © OpenStreetMap-Mitwirkende (ODbL), © swisstopo. Lernhilfe, kein Navi.
import { buildSet, unpackHouses, distM, art, isUniqueStreet, conOptions } from './horgen.js?v=19';
import { shuffle } from './quiz.js?v=19';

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
export const THEMES = { orte: 'Orte', strassen: 'Strassen', haus: 'Hausnummern', alles: 'Gemischt' };
/** Treffer-Radien (Meter) beim Tippen. */
export const HIT = { str: 80, haus: 100, wo: 0 };
export const SNAP_PX = 34;

// ---------------------------------------------------------------- Speicher
export const DEFAULT_TRAIN = () => ({ v: 1, rep: {}, level: 'leicht', sat: false, theme: 'orte' });
export function readTrain(storage) {
  const s = DEFAULT_TRAIN();
  try {
    const d = JSON.parse(storage.getItem(TRAIN_KEY) || 'null');
    if (d && typeof d === 'object') {
      if (d.rep && typeof d.rep === 'object') s.rep = d.rep;
      if (LEVELS.includes(d.level)) s.level = d.level;
      if (THEMES[d.theme]) s.theme = d.theme;
      s.sat = d.sat === true;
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
export function needsSat(level, type) { return level !== 'leicht' || type === 'welcher'; }
