// Lernset «Bezirk Horgen»: reine Logik ohne Browser (wird mit "node --test" geprueft).
// Daten: data/horgen.json (Ziele, Strassen, Verbindungen), data/horgen-geo.json (Strassen-Linien), data/horgen-poi.json (Abzeichen).
// Quelle aller Daten: © OpenStreetMap-Mitwirkende, ODbL 1.0. Gebaut mit tools/build-horgen.mjs.
import { shuffle } from './quiz.js?v=15';

/** Kategorien der kleinen runden Abzeichen auf der Karte. prio: kleiner = wichtiger (bleibt bei Gedraenge sichtbar). */
export const CATS = [
  { id: 'spital', code: 'H', label: 'Spital', color: '#b71c1c', bg: '#fde8e8', prio: 1, on: true },
  { id: 'bahnhof', code: '🚆', label: 'Bahnhof', color: '#0d47a1', bg: '#e3effc', prio: 2, on: true },
  { id: 'altersheim', code: 'AH', label: 'Altersheim', color: '#6a1b9a', bg: '#f1e6f8', prio: 3, on: true },
  { id: 'hotel', code: '🛏', label: 'Hotel', color: '#00695c', bg: '#dff3ef', prio: 4, on: true },
  { id: 'gemeindehaus', code: '🏛', label: 'Gemeindehaus', color: '#37474f', bg: '#e8edf0', prio: 5, on: true },
  { id: 'polizei', code: 'P', label: 'Polizei', color: '#1a237e', bg: '#e6e8f7', prio: 6, on: true },
  { id: 'einkauf', code: '🛒', label: 'Einkauf', color: '#2e7d32', bg: '#e5f3e6', prio: 7, on: true },
  { id: 'faehre', code: '⛴', label: 'Fähre', color: '#006064', bg: '#dff2f4', prio: 8, on: true },
  { id: 'schule', code: 'Sch', label: 'Schule', color: '#8d5a00', bg: '#fbefd6', prio: 9, on: false },
];
export const CAT_BY_ID = Object.fromEntries(CATS.map((c) => [c.id, c]));
/** Abzeichen erst ab diesem Kartenzoom, Strassen ab STREET_ZOOM, Strassennamen ab LABEL_ZOOM. */
export const BADGE_ZOOM = 14, STREET_ZOOM = 12, LABEL_ZOOM = 15;
/** Gedaempfte Pastelltoene (mit Deckkraft 0.5 auf der Karte); benachbarte Strassen bekommen verschiedene Toene. */
export const PALETTE = ['#d9737a', '#5b8fd0', '#6fae6a', '#d9a441', '#9b7cc4', '#3fa7a0'];
export const STREET_WEIGHT = 6, STREET_OPACITY = 0.5;
/** Treffer beim Tippen auf eine Strasse: hoechstens so weit daneben (Meter). */
export const STREET_HIT_M = 80;

export const streetColor = (gemIndex, streetIndex) => PALETTE[(gemIndex * 2 + streetIndex) % PALETTE.length];

// ---------------------------------------------------------------- Geometrie
const COS = Math.cos(47.25 * Math.PI / 180);
const toM = (lat, lng) => [lng * 111320 * COS, lat * 111320];

/** Abstand (Meter) eines Punktes zu einer Linie [[lat,lng],...]. */
export function distToLine(lat, lng, line) {
  const P = toM(lat, lng);
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const A = toM(line[i - 1][0], line[i - 1][1]), B = toM(line[i][0], line[i][1]);
    const dx = B[0] - A[0], dy = B[1] - A[1], len2 = dx * dx + dy * dy;
    const t = len2 ? Math.max(0, Math.min(1, ((P[0] - A[0]) * dx + (P[1] - A[1]) * dy) / len2)) : 0;
    best = Math.min(best, Math.hypot(P[0] - (A[0] + t * dx), P[1] - (A[1] + t * dy)));
  }
  return best;
}
/** Abstand zu mehreren Linien (alle Wege einer Strasse in einer Gemeinde). */
export function distToChains(lat, lng, chains) {
  let best = Infinity;
  for (const c of chains) best = Math.min(best, distToLine(lat, lng, c));
  return best;
}

/**
 * Dichte ausduennen: items = [{x, y, prio}] (Bildschirmpunkte). Wichtige zuerst; ein Punkt bleibt nur, wenn kein
 * schon gewaehlter naeher als minDist (Pixel) liegt. Gibt die behaltenen Punkte zurueck (max `limit`).
 */
export function thin(items, minDist, limit = Infinity) {
  const keep = [];
  const d2 = minDist * minDist;
  for (const it of items.slice().sort((a, b) => a.prio - b.prio)) {
    if (keep.length >= limit) break;
    if (keep.every((k) => (k.x - it.x) ** 2 + (k.y - it.y) ** 2 >= d2)) keep.push(it);
  }
  return keep;
}
/** Mindestabstand der Abzeichen in Pixel je Zoom: weit weg gross (wenige), nah klein (alle). */
export const badgeSpacing = (zoom) => (zoom >= 17 ? 24 : zoom >= 16 ? 32 : zoom >= 15 ? 40 : 52);

// ---------------------------------------------------------------- Daten aufbereiten
/** Ziele als Orte der App: bestehende Orte (ref) werden wiederverwendet, neue bekommen stufe 4. */
export function buildSet(data, places) {
  const byId = Object.fromEntries(places.map((p) => [p.id, p]));
  const gemName = Object.fromEntries(data.gemeinden.map((g) => [g.id, g.name]));
  const order = Object.fromEntries(data.gemeinden.map((g) => [g.id, g.order]));
  const gemOfPlace = {};
  const pool = [];
  for (const z of data.ziele) {
    gemOfPlace[z.id] = z.gem;
    if (z.ref && byId[z.ref]) { pool.push(byId[z.ref]); continue; }
    const generic = /^(Gemeindehaus|Stadthaus|Bahnhof)$/.test(z.label);
    pool.push({
      id: z.id, stufe: 4, type: z.type, name: z.name, label: generic ? `${z.label} ${gemName[z.gem]}` : z.label,
      address: [z.address, gemName[z.gem]].filter(Boolean).join(', '), note: z.note || '',
      lat: z.lat, lng: z.lng, osm: z.osm, horgen: true, gem: z.gem, status: z.status,
    });
  }
  pool.sort((a, b) => order[gemOfPlace[a.id]] - order[gemOfPlace[b.id]]);
  return { pool, gemOfPlace, gemName, order };
}

/** Auswahl-Text: 'horgen' (alle) oder 'horgen:<gemeindeId>'. */
export function parseSel(sel) {
  const m = /^horgen(?::([a-z]+))?$/.exec(String(sel || ''));
  return m ? { horgen: true, gem: m[1] || null } : { horgen: false, gem: null };
}
export function poolFor(set, sel) {
  const s = parseSel(sel);
  if (!s.horgen) return [];
  return s.gem ? set.pool.filter((p) => set.gemOfPlace[p.id] === s.gem) : set.pool;
}

/** Strasse eindeutig in genau einer Gemeinde? (andere Gemeinden nur mit Mini-Stuecken unter 150 m) */
/** Artikel zum Strassennamen: «der Auweg», «die Seestrasse» (Fall: 'nom' oder 'akk'). */
export const art = (name, fall = 'nom') => (/(weg|rain|bach)$/i.test(name) ? (fall === 'akk' ? 'den' : 'der') : 'die');
export const isUniqueStreet = (s) => s.auchIn.every((a) => a.m < 150);
/** Beschriftung einer Strasse mit Gemeinde, wenn der Name mehrfach vorkommt. */
export const streetTitle = (s, gemName) => (isUniqueStreet(s) ? s.name : `${s.name} (${gemName[s.gem]})`);

// ---------------------------------------------------------------- Fortschritt (Schluessel im bestehenden progress-Objekt)
export const KEY = { str: (id) => 'str:' + id, gem: (id) => 'gem:' + id, con: (id) => 'con:' + id };

/** Lernobjekte einer Gemeinde fuer die Ampel: ihre Ziele und ihre Strassen. */
export function learnItems(data, set, gem = null) {
  const items = [];
  for (const p of set.pool) if (!gem || set.gemOfPlace[p.id] === gem) items.push({ id: p.id });
  for (const s of data.strassen) if (!gem || s.gem === gem) items.push({ id: KEY.str(s.id) });
  return items;
}

// ---------------------------------------------------------------- Fragen
/** «In welcher Gemeinde …?»: Strassen mit eindeutiger Gemeinde und Ziele, deren Name die Gemeinde nicht verraet. */
export function gemItems(data, set) {
  const out = [];
  for (const s of data.strassen) if (isUniqueStreet(s)) out.push({ id: KEY.gem(s.id), kind: 'strasse', s, gem: s.gem, text: `In welcher Gemeinde ist ${art(s.name)} ${s.name}?` });
  for (const p of set.pool) {
    const g = set.gemOfPlace[p.id], gn = set.gemName[g];
    if ((p.name + ' ' + (p.label || '')).includes(gn.split(' ')[0])) continue;
    out.push({ id: KEY.gem(p.id), kind: 'ziel', p, gem: g, text: `In welcher Gemeinde liegt ${p.name}?` });
  }
  return out;
}
/** Vier Gemeinden zur Auswahl: die richtige plus drei zufaellige. */
export function gemOptions(data, correctGem, rng = Math.random) {
  const others = shuffle(data.gemeinden.filter((g) => g.id !== correctGem), rng).slice(0, 3);
  return shuffle([data.gemeinden.find((g) => g.id === correctGem), ...others], rng).map((g) => ({ id: g.id, label: g.name }));
}

/** «Zeig mir die Strasse»-Aufgaben. Mehrdeutige Namen bekommen die Gemeinde in die Frage. */
export function strItems(data, gemName, gem = null) {
  return data.strassen.filter((s) => !gem || s.gem === gem).map((s) => ({
    id: KEY.str(s.id), s, text: isUniqueStreet(s) ? `Zeig mir ${art(s.name, 'akk')} ${s.name}` : `Zeig mir ${art(s.name, 'akk')} ${s.name} in ${gemName[s.gem]}`,
  }));
}

/** Verbindungsfragen. Antworten: alle Namen in `antwort` zaehlen als richtig. Auswahl: 1 richtige + 3 falsche Strassennamen. */
export function conItems(data) {
  return data.verbindungen.map((c) => ({ id: KEY.con(c.id), c, text: `${c.von} nach ${c.nach}: über welche Strasse?` }));
}
export function conOptions(data, c, rng = Math.random) {
  const right = c.antwort[Math.floor(rng() * c.antwort.length)];
  const names = [...new Set(data.strassen.map((s) => s.name))].filter((n) => !c.antwort.includes(n));
  // zuerst Namen aus den beteiligten Gemeinden (schwerer), dann beliebige
  const near = [...new Set(data.strassen.filter((s) => c.gems.includes(s.gem)).map((s) => s.name))].filter((n) => !c.antwort.includes(n));
  const wrong = shuffle(near, rng).slice(0, 3);
  for (const n of shuffle(names, rng)) { if (wrong.length >= 3) break; if (!wrong.includes(n)) wrong.push(n); }
  return shuffle([right, ...wrong], rng).map((n) => ({ id: n, label: n, right: c.antwort.includes(n) }));
}
/** Strassen (ids), die zu einer Verbindung hervorgehoben werden: alle Antwort-Namen in den genannten Gemeinden. */
export function conStreetIds(data, c) {
  return data.strassen.filter((s) => c.gems.includes(s.gem) && c.antwort.includes(s.name)).map((s) => s.id);
}
