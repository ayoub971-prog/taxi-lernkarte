// Reine Puzzle-Logik (ohne Browser), damit Node-Tests sie pruefen koennen.
// Projektion: Web-Mercator, gleich wie die OSM-Karte in Leaflet.

import { INDEX } from './puzzle-index.js?v=21';
export const SNAP_TOL = 28;

export const DIFFICULTY = {
  easy: { id: 'easy', label: 'Leicht', names: true, outlines: true, slotNames: true, fadeMap: true },
  medium: { id: 'medium', label: 'Mittel', names: true, outlines: true, slotNames: false, fadeMap: true },
  hard: { id: 'hard', label: 'Schwer', names: false, outlines: false, slotNames: false, fadeMap: false },
};

export function mercatorX(lng) { return (lng + 180) / 360; }
export function mercatorY(lat) {
  const s = Math.sin((lat * Math.PI) / 180);
  const n = Math.max(-0.9999, Math.min(0.9999, s));
  return 0.5 - Math.log((1 + n) / (1 - n)) / (4 * Math.PI);
}

export function unionBbox(regions) {
  let w = 180, s = 90, e = -180, n = -90;
  for (const r of regions) {
    const b = r.bbox;
    if (b[0] < w) w = b[0];
    if (b[1] < s) s = b[1];
    if (b[2] > e) e = b[2];
    if (b[3] > n) n = b[3];
  }
  return [w, s, e, n];
}

/** Grenzen um den Anteil `pad` (0.04 = 4 %) erweitern. */
export function padBbox(b, pad = 0.04) {
  const dw = (b[2] - b[0]) * pad, dh = (b[3] - b[1]) * pad;
  return [b[0] - dw, b[1] - dh, b[2] + dw, b[3] + dh];
}

/** Merkt sich die Mercator-Box und die passende Skala, damit die Flaeche in (w x h) liegt. */
export function makeView(bbox, w, h, margin = 0) {
  const x0 = mercatorX(bbox[0]), x1 = mercatorX(bbox[2]);
  const y0 = mercatorY(bbox[3]), y1 = mercatorY(bbox[1]); // y waechst nach unten
  const bw = x1 - x0, bh = y1 - y0;
  const iw = Math.max(1, w - margin * 2), ih = Math.max(1, h - margin * 2);
  const scale = Math.min(iw / bw, ih / bh);
  const ox = (w - bw * scale) / 2, oy = (h - bh * scale) / 2;
  return { x0, y0, scale, ox, oy, w, h };
}

export function project(lng, lat, view) {
  return { x: view.ox + (mercatorX(lng) - view.x0) * view.scale, y: view.oy + (mercatorY(lat) - view.y0) * view.scale };
}

export function projectRings(rings, view) {
  return rings.map((ring) => ring.map(([lng, lat]) => project(lng, lat, view)));
}

export function pathBBox(ringsPx, pad = 2) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const ring of ringsPx) for (const p of ring) {
    if (p.x < minX) minX = p.x; if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x; if (p.y > maxY) maxY = p.y;
  }
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 };
}

export function pointInRing(pt, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < ((xj - xi) * (pt[1] - yi)) / ((yj - yi) || 1e-18) + xi)) c = !c;
  }
  return c;
}

/** Punkt im Innern (fuer die Beschriftung): Schwerpunkt, sonst ein Ringpunkt. */
export function labelPoint(rings) {
  const ring = rings.reduce((a, b) => (a.length >= b.length ? a : b), rings[0] || []);
  if (!ring.length) return [0, 0];
  let sx = 0, sy = 0, a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const t = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    a += t; sx += (ring[j][0] + ring[i][0]) * t; sy += (ring[j][1] + ring[i][1]) * t;
  }
  if (Math.abs(a) > 1e-12) {
    const c = [sx / (3 * a), sy / (3 * a)];
    if (pointInRing(c, ring)) return c;
  }
  const mid = ring[Math.floor(ring.length / 2)];
  if (pointInRing(mid, ring)) return mid;
  return ring[0];
}

export function shuffle(list, rng = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

export function canSnap(x, y, tx, ty, tol = SNAP_TOL) {
  const dx = x - tx, dy = y - ty;
  return dx * dx + dy * dy <= tol * tol;
}

export function startGame(ids, rng) {
  return { order: shuffle(ids, rng), placed: {}, moves: 0, missed: 0 };
}

export function tryPlace(state, id, x, y, targets, tol = SNAP_TOL) {
  if (state.placed[id]) return { state, snapped: true, already: true, complete: isComplete(state, Object.keys(targets).length) };
  const t = targets[id];
  if (!t) return { state, snapped: false, complete: false };
  const snapped = canSnap(x, y, t.x, t.y, tol);
  const placed = snapped ? { ...state.placed, [id]: { x: t.x, y: t.y } } : state.placed;
  const next = { ...state, placed, moves: state.moves + 1, missed: state.missed + (snapped ? 0 : 1) };
  return { state: next, snapped, already: false, complete: isComplete(next, Object.keys(targets).length) };
}

export function isComplete(state, n) { return Object.keys(state.placed).length >= n; }

export function remaining(state, ids) { return ids.filter((id) => !state.placed[id]); }

export function formatTime(ms) {
  const s = Math.max(0, Math.floor(Number(ms) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}


/** Verfuegbare Puzzle-Karten. Die JSON-Dateien werden erst beim Auswaehlen geladen. */
export const MAPS = [
  { id: 'lerngebiet', title: 'Lerngebiet', file: 'data/regions.json', kind: 'region', kindLabel: 'Regionen',
    intro: 'Schau dir die Karte an: die Teile sind die wichtigen Regionen (Gemeinden am linken Zürichseeufer und die Zürcher Stadtkreise). Wenn du soweit bist:' },
  { id: 'zh', title: 'Kanton Zürich', file: 'data/regions-zh.json', kind: 'bezirk', kindLabel: 'Bezirke',
    intro: 'Kanton Zürich, aufgeteilt in die 12 Bezirke. Schau dir die Lage an, dann setze die Karte zusammen.' },
  { id: 'zg', title: 'Kanton Zug', file: 'data/regions-zg.json', kind: 'gemeinde', kindLabel: 'Gemeinden',
    intro: 'Kanton Zug hat keine Bezirke: die Teile sind die 11 Gemeinden. Schau dir die Lage an, dann setze die Karte zusammen.' },
  { id: 'sg', title: 'Kanton St. Gallen', file: 'data/regions-sg.json', kind: 'wahlkreis', kindLabel: 'Wahlkreise',
    intro: 'Kanton St. Gallen, aufgeteilt in die 8 Wahlkreise. Schau dir die Lage an, dann setze die Karte zusammen.' },
  { id: 'sz', title: 'Kanton Schwyz', file: 'data/regions-sz.json', kind: 'bezirk', kindLabel: 'Bezirke',
    intro: 'Kanton Schwyz, aufgeteilt in die 6 Bezirke. Schau dir die Lage an, dann setze die Karte zusammen.' },
  { id: 'ch', title: 'Schweiz – Kantone', file: 'data/regions-ch.json', kind: 'kanton', kindLabel: 'Kantone',
    intro: 'Die Schweiz mit ihren 26 Kantonen. Schau dir die Lage an, dann setze die Karte zusammen.' },
];
// ---------------------------------------------------------------------------------------------
// Version 18: optionale Gebiete Kanton → Bezirk → Gemeinde (Zuerich, Zug, Schwyz).
// Das kleine Verzeichnis (js/puzzle-index.js) kennt alle Bezirke; die Flaechen eines Bezirks (data/pz/<kanton>-<bezirk>.json) werden erst
// beim Waehlen geladen. Karten-Ids: «gem-<kanton>-<bezirk>» (Gemeinden bzw. Kreise des Bezirks) und «orte-<kanton>-<bezirk>-<gemeinde>».
// ---------------------------------------------------------------------------------------------
export { INDEX };
export const GEBIETE_LABEL = 'Gemeinden, Orte …';
const CREDIT_OSM = 'Grenzen aus OSM (ODbL)';
const CREDIT_ORT = 'Ortschaften: swisstopo, Amtliches Ortschaftenverzeichnis (OGD) · Grenzen aus OSM (ODbL)';
const GEBIET = new Map();
/** Karten-Id des ersten Puzzles eines Bezirks: Gemeinden (bzw. Kreise), sonst die erste Gemeinde mit Ortschaften. */
export const firstMapOf = (k, b) => (b.n > 0 ? `gem-${k}-${b.id}` : `orte-${k}-${b.id}-${b.gemeinden[0].id}`);
for (const k of INDEX.kantone) {
  for (const b of k.bezirke) {
    if (!b.file) continue;
    const kreise = b.unit === 'Kreise';
    const label = k.id === 'zg' ? 'Kanton Zug' : (kreise ? 'Stadt ' + b.name : 'Bezirk ' + b.name);
    if (b.n > 0) {
      const note = b.ohne.length && !kreise ? ` Bei ${b.ohne.length} von ${b.alle} Gemeinden gibt es nur eine amtliche Ortschaft, dort fehlt das Orte-Puzzle.` : '';
      GEBIET.set(`gem-${k.id}-${b.id}`, { id: `gem-${k.id}-${b.id}`, group: 'gebiete', kanton: k.id, bezirk: b.id, title: b.title, short: label, label,
        file: b.file, kind: kreise ? 'kreis' : 'gemeinde', kindLabel: b.unit, calm: true, n: b.n, fitMax: 14,
        credit: kreise ? 'Kreise aus OSM (ODbL)' : CREDIT_OSM,
        intro: `${b.title.replace(' – ' + b.unit, '')} mit ${b.n} ${b.unit}. Schau dir die Lage an, dann setze die Karte zusammen.${note}` });
    }
    for (const g of b.gemeinden) {
      const gk = g.unit === 'Kreise';
      GEBIET.set(`orte-${k.id}-${b.id}-${g.id}`, { id: `orte-${k.id}-${b.id}-${g.id}`, group: 'gebiete', kanton: k.id, bezirk: b.id, gemeinde: g.id, title: g.name, short: g.name, label: g.name,
        file: b.file, part: g.id, kind: gk ? 'kreis' : 'ortschaft', kindLabel: g.unit, calm: true, n: g.n, fitMax: 14,
        credit: gk ? 'Kreise aus OSM (ODbL)' : CREDIT_ORT,
        intro: `${g.name}, aufgeteilt in ${g.n} ${gk ? (g.name === 'Winterthur' ? 'Stadtkreise' : 'Kreise') : 'Ortschaften'}. Schau dir die Lage an, dann setze die Karte zusammen.` });
    }
  }
}
/** Ids aus Version 17 (Bezirk Horgen) → neue Ids. */
const LEGACY = { horgen: 'gem-zh-horgen', 'orte-waedenswil': 'orte-zh-horgen-waedenswil', 'orte-horgen': 'orte-zh-horgen-horgen', 'orte-richterswil': 'orte-zh-horgen-richterswil', 'orte-thalwil': 'orte-zh-horgen-thalwil' };
export const GEBIET_IDS = [...GEBIET.keys()];
/** Gueltige Karten-Id oder null. */
export function resolveMapId(id) {
  if (MAPS.some((m) => m.id === id)) return id;
  if (GEBIET.has(id)) return id;
  return LEGACY[id] && GEBIET.has(LEGACY[id]) ? LEGACY[id] : null;
}
export function mapById(id) { const r = resolveMapId(id); return r ? (MAPS.find((m) => m.id === r) || GEBIET.get(r)) : MAPS[0]; }

/** Beschriftung: Kantone zeigen das Kuerzel, und den Namen wenn genug Platz ist. */
export function pieceLabel(region, { zoom = 10, width = 80, height = 40 } = {}) {
  if (region?.code) {
    const room = (zoom >= 8.5 && width >= 64) || width * height >= 7000;
    return room && region.name ? `${region.code} ${region.name}` : (region.code || region.short);
  }
  return region.short || region.name || '';
}

export const STORE_KEY = 'taxi-puzzle-v8';

export function emptyStore() { return { mapId: 'lerngebiet', diff: 'medium', hintOn: false, best: {}, progress: {} }; }

export function readStore(raw) {
  const base = emptyStore();
  let parsed = null;
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) parsed = raw;
  else if (typeof raw === 'string' && raw) { try { parsed = JSON.parse(raw); } catch { parsed = null; } }
  if (!parsed || typeof parsed !== 'object') return base;
  const mapId = resolveMapId(parsed.mapId) || 'lerngebiet';
  const diff = (parsed.diff === 'easy' || parsed.diff === 'hard') ? parsed.diff : 'medium';
  const best = (parsed.best && typeof parsed.best === 'object') ? parsed.best : {};
  const progress = (parsed.progress && typeof parsed.progress === 'object') ? parsed.progress : {};
  return { mapId, diff, hintOn: !!parsed.hintOn, best, progress };
}

export function bestKey(mapId, diffId) { return `${mapId}-${diffId}`; }

export function snapshotProgress(state, { elapsed = 0, hintOn = false, finished = false } = {}) {
  if (!state) return null;
  return {
    placed: Object.keys(state.placed || {}),
    order: (state.order || []).slice(),
    moves: state.moves || 0,
    missed: state.missed || 0,
    elapsed: Math.max(0, Math.round(elapsed)),
    hintOn: !!hintOn,
    finished: !!finished,
  };
}
