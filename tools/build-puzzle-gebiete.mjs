// Baut die Puzzle-Flaechen fuer Kanton Zuerich (12 Bezirke), Kanton Zug (ohne Bezirke) und Kanton Schwyz (6 Bezirke):
//   data/pz/<kanton>-<bezirk>.json   je Bezirk eine Datei (wird in der App erst beim Waehlen geladen):
//        regions  = Gemeinden des Bezirks (OSM, admin_level 8); Stadt Zuerich: die 12 Kreise (OSM, admin_level 9)
//        orte     = je Gemeinde die Ortschaften (amtliches Ortschaftenverzeichnis, swisstopo); Zuerich/Winterthur: Kreise (OSM, admin_level 9)
//   js/puzzle-index.js               kleines Verzeichnis (Kantone, Bezirke, Gemeinden mit Teilezahl), fuer die Auswahl in der App
// Benutzung:  PC_DIR=/tmp/pzbuild node tools/build-puzzle-gebiete.mjs [zh|zg|sz] [bezirk-id]
//   (einmalig vorher: mkdir /tmp/pzbuild && cd /tmp/pzbuild && npm i polygon-clipping — nur Build-Werkzeug, nicht Teil der App)
//
// Quellen und Lizenz
//  * Gemeinde- und Kreisgrenzen: © OpenStreetMap-Mitwirkende, ODbL 1.0, ueber Overpass (overpass.openstreetmap.fr).
//  * Ortschaften: swisstopo, «Amtliches Ortschaftenverzeichnis» (Layer ch.swisstopo-vd.ortschaftenverzeichnis_plz), Open Government Data,
//    freie Nutzung mit Quellenangabe, abgerufen ueber api3.geo.admin.ch (Identify, Rechteck des Bezirks).
//    Die Ortschaftsflaechen sind auf die Gemeindegrenzen zugeschnitten: Ortschaft ∩ Gemeinde (planar in Laengen-/Breitengrad).
// Ehrlich dokumentiert:
//  * Es gibt nur echte, amtliche Flaechen. Es wird nichts erfunden (kein Voronoi, keine Schaetzung).
//  * Gemeinden mit nur einer Ortschaft bekommen kein Ortschafts-Puzzle; Bezirke mit nur einer Gemeinde kein Gemeinden-Puzzle.
//  * Stadt Zuerich und Winterthur: statt Ortschaften (alle heissen «Zuerich»/«Winterthur») die amtlichen Kreise (OSM admin_level 9).
//  * Gleichnamige Ortschaften (mehrere PLZ) werden vereint; Kleinstflaechen (unter 8 % der Gemeinde und unter 0,6 km²) werden der
//    angrenzenden Ortschaft mit gleichem Namensanfang, sonst der laengsten gemeinsamen Grenze zugeschlagen. Steht in `hinweise`.
//  * Ringe aus OSM werden aus ALLEN Ways zusammengesetzt, auch aus sehr kurzen (>= 2 Punkte); nicht geschlossene Ringe brechen den Bau ab.
//    (Der fruehere Fehler «Ways unter 4 Punkten verworfen» ist hier nicht enthalten.)
//  * Farben: jedes Teil bekommt eine von 6 ruhigen Farben (Feld c), Nachbarn moeglichst verschieden.
// Die App fragt nie selber einen Server; sie liest nur diese Dateien.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CACHE = process.env.PZ_CACHE || '/tmp/pz-cache';
fs.mkdirSync(CACHE, { recursive: true });
const require = createRequire(process.env.PC_DIR ? path.resolve(process.env.PC_DIR) + '/' : import.meta.url);
const pc = require('polygon-clipping');

const UA = 'taxi-lernkarte-build/1.0 (https://github.com/ayoub971-prog/taxi-lernkarte)';
const OVERPASS = 'https://overpass.openstreetmap.fr/api/interpreter';
const GEOADMIN = 'https://api3.geo.admin.ch/rest/services/api/MapServer/identify';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const COS = Math.cos(47.25 * Math.PI / 180);
const KM = 111.32;
const EPS_GEM = +(process.env.EPS_GEM || 0.00025), EPS_ORT = +(process.env.EPS_ORT || 0.00012);
const MERGE_MAX_SHARE = 0.08, MERGE_MAX_KM2 = 0.6, DROP_KM2 = 0.05, TINY_KM2 = 0.35, FRAG_KM2 = 0.02, MIN_COVER = 0.95;

const KANTONE = [
  { id: 'zh', name: 'Zürich', iso: 'CH-ZH', file: 'regions-zh.json' },
  { id: 'zg', name: 'Zug', iso: 'CH-ZG', single: { id: 'zug', name: 'Kanton Zug' } },
  { id: 'sz', name: 'Schwyz', iso: 'CH-SZ', file: 'regions-sz.json' },
  { id: 'sg', name: 'St. Gallen', iso: 'CH-SG', file: 'regions-sg.json', gemOnly: true },   // nur fuer data/gem (Trainieren); nicht im Puzzle-Verzeichnis, Ausgabe nach PZ_OUT
];
const KREIS_GEMEINDEN = ['zuerich', 'winterthur'];   // Gemeinden mit amtlichen Kreisen (OSM admin_level 9) statt Ortschaften

async function cached(label, url, init) {
  const key = crypto.createHash('sha1').update(url + (init?.body || '')).digest('hex').slice(0, 16);
  const f = path.join(CACHE, label + '-' + key + '.json');
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  for (let i = 0; i < 5; i++) {
    const r = await fetch(url, { ...init, headers: { 'User-Agent': UA, ...(init?.headers || {}) } });
    if (r.ok) { const j = await r.json(); fs.writeFileSync(f, JSON.stringify(j)); await sleep(3000); return j; }
    console.log(label, 'HTTP', r.status, '– warte');
    await sleep(15000 * (i + 1));
  }
  throw new Error(label + ' nicht erreichbar');
}
const overpass = (label, q) => cached(label, OVERPASS, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) });

// ---------- Geometrie (planar in Grad) ----------
const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const pkey = (p) => p[0].toFixed(7) + ',' + p[1].toFixed(7);
const areaDeg = (ring) => { let s = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1]; return s / 2; };
const km2 = (a) => Math.abs(a) * KM * KM * COS;
const ringKm = (ring) => km2(areaDeg(ring));
const perimKm = (ring) => { let s = 0; for (let i = 1; i < ring.length; i++) s += Math.hypot((ring[i][0] - ring[i - 1][0]) * COS, ring[i][1] - ring[i - 1][1]) * KM; return s; };
const polyKm2 = (poly) => poly.reduce((s, ring, i) => s + (i ? -1 : 1) * ringKm(ring), 0);
const mpKm2 = (mp) => mp.reduce((s, p) => s + polyKm2(p), 0);
const mpPerim = (mp) => mp.reduce((s, p) => s + p.reduce((t, r) => t + perimKm(r), 0), 0);
function close(ring) { return same(ring[0], ring[ring.length - 1]) ? ring : ring.concat([ring[0]]); }
function pointIn(pt, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi + 1e-18) + xi)) c = !c;
  }
  return c;
}
function rdp(pts, eps) {
  if (pts.length <= 4) return pts;
  const [sx, sy] = pts[0], [ex, ey] = pts[pts.length - 1];
  const dx = ex - sx, dy = ey - sy, len2 = dx * dx + dy * dy || 1e-18;
  let max = -1, idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const t = ((pts[i][0] - sx) * dx + (pts[i][1] - sy) * dy) / len2;
    const d = (pts[i][0] - (sx + t * dx)) ** 2 + (pts[i][1] - (sy + t * dy)) ** 2;
    if (d > max) { max = d; idx = i; }
  }
  if (max <= eps * eps) return [pts[0], pts[pts.length - 1]];
  return rdp(pts.slice(0, idx + 1), eps).slice(0, -1).concat(rdp(pts.slice(idx), eps));
}
const round5 = (ring) => ring.map(([x, y]) => [+x.toFixed(5), +y.toFixed(5)]);
const bboxOf = (rings) => {
  let w = 180, s = 90, e = -180, n = -90;
  for (const r of rings) for (const [x, y] of r) { if (x < w) w = x; if (y < s) s = y; if (x > e) e = x; if (y > n) n = y; }
  return [w, s, e, n];
};

/** Aus allen Ways einer Relation Ringe bauen (auch kurze Ways). Offene Ringe sind ein Fehler. */
function ringsOf(rel, role) {
  const parts = [];
  for (const m of rel.members || []) if (m.type === 'way' && m.role === role && m.geometry && m.geometry.length >= 2) parts.push(m.geometry.map((p) => [p.lon, p.lat]));
  const out = [], un = parts.map((p) => p.slice());
  while (un.length) {
    let cur = un.shift(), guard = un.length + 2;
    while (guard-- && pkey(cur[0]) !== pkey(cur[cur.length - 1])) {
      const end = cur[cur.length - 1];
      const i = un.findIndex((p) => pkey(p[0]) === pkey(end) || pkey(p[p.length - 1]) === pkey(end));
      if (i < 0) break;
      let nxt = un.splice(i, 1)[0];
      if (pkey(nxt[0]) !== pkey(end)) nxt = nxt.slice().reverse();
      cur = cur.concat(nxt.slice(1));
    }
    if (pkey(cur[0]) !== pkey(cur[cur.length - 1])) throw new Error(`Ring von ${rel.tags?.name} (${role}) nicht geschlossen – Daten pruefen`);
    out.push(cur);
  }
  return out;
}
/** Relation → MultiPolygon [[outer, holes…], …] (Loecher dem Aussenring zugeordnet). */
function multiPolygon(rel) {
  const O = ringsOf(rel, 'outer').sort((a, b) => Math.abs(areaDeg(b)) - Math.abs(areaDeg(a)));
  const I = ringsOf(rel, 'inner');
  const polys = O.map((o) => [o]);
  for (const h of I) { const p = polys.find((x) => pointIn(h[0], x[0])); if (p) p.push(h); }
  return polys;
}
/** polygon-clipping-Ergebnis → Ringe der App ([lng,lat]), vereinfacht; Splitter unter FRAG_KM2 entfallen. */
function ringsForApp(mp, eps) {
  const polys = mp.filter((p) => polyKm2(p) > 0).sort((a, b) => polyKm2(b) - polyKm2(a));
  const rings = [], dropped = [];
  polys.forEach((poly, k) => {
    if (k > 0 && polyKm2(poly) < FRAG_KM2) { dropped.push(+polyKm2(poly).toFixed(4)); return; }
    poly.forEach((ring, i) => {
      const r = close(round5(rdp(close(ring), eps)));
      if (r.length >= 4 && (i === 0 || ringKm(r) > 0.001)) rings.push(r);
    });
  });
  return { rings, dropped };
}
const slug = (s) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');



// ---------- Namen ----------
const cleanName = (n) => n.replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+(ZH|ZG|SZ)$/, '').trim();
/** Kurzform fuer die Beschriftung: «Langnau am Albis» → «Langnau a.A.», «Ellikon an der Thur» → «Ellikon a.d.Thur», «Bäch b. Freienbach» → «Bäch». */
const shortOf = (n) => cleanName(n).replace(/\s+b\.\s+.*$/, '').replace(/\s+an der\s+(\S+)$/, ' a.d.$1').replace(/\s+am\s+(\S)\S*$/, ' a.$1.').replace(/\s+bei\s+.*$/, '');
const KREIS_NAMES = { Altstadt: ['Kreis 1 (Altstadt)', 'Kreis 1'], Industriequartier: ['Kreis 5 (Industriequartier)', 'Kreis 5'], Stadt: ['Stadtkreis Stadt', 'Stadt'] };

// ---------- Farben (6 ruhige, Nachbarn verschieden) ----------
function colorize(regs) {
  const cell = (p) => Math.round(p[0] / 0.0006) + ':' + Math.round(p[1] / 0.0006);
  const cells = regs.map((r) => { const s = new Set(); for (const ring of r.rings) for (const p of ring) s.add(cell(p)); return s; });
  const nb = regs.map(() => new Set());
  for (let i = 0; i < regs.length; i++) for (let j = i + 1; j < regs.length; j++) {
    let n = 0; for (const c of cells[i]) if (cells[j].has(c) && ++n >= 3) break;
    if (n >= 3) { nb[i].add(j); nb[j].add(i); }
  }
  const order = regs.map((_, i) => i).sort((a, b) => nb[b].size - nb[a].size);
  const col = new Array(regs.length).fill(-1);
  for (const i of order) {
    const used = new Set([...nb[i]].map((j) => col[j]));
    let c = 0; while (used.has(c) && c < 5) c++;
    col[i] = c;
  }
  regs.forEach((r, i) => { r.c = col[i]; });
  return regs.filter((r, i) => [...nb[i]].some((j) => col[j] === col[i])).length;   // Anzahl Teile, die doch eine Nachbarfarbe teilen
}

const SOURCE_OSM = 'Grenzen: © OpenStreetMap-Mitwirkende, ODbL 1.0 (https://www.openstreetmap.org/copyright), ueber Overpass (overpass.openstreetmap.fr).';
const SOURCE_ORT = 'Ortschaften: swisstopo, Amtliches Ortschaftenverzeichnis, Open Government Data, freie Nutzung mit Quellenangabe (https://www.swisstopo.admin.ch/de/nutzungsbedingungen-kostenlose-geodaten-und-geodienste).';
const ATTRIBUTION = '© swisstopo (Amtliches Ortschaftenverzeichnis, OGD) · Grenzen © OpenStreetMap-Mitwirkende (ODbL)';

async function fetchOrtschaften(label, box) {
  const tiles = [box];
  const out = new Map();
  while (tiles.length) {
    const t = tiles.shift();
    const env = t.map((x) => x.toFixed(4)).join(',');
    const url = GEOADMIN + '?' + new URLSearchParams({ geometryType: 'esriGeometryEnvelope', geometry: env, layers: 'all:ch.swisstopo-vd.ortschaftenverzeichnis_plz',
      tolerance: '0', returnGeometry: 'true', geometryFormat: 'geojson', sr: '4326', limit: '200' });
    const j = await cached('ort-' + label, url);
    const res = j.results || [];
    if (res.length >= 200 && t[2] - t[0] > 0.02) {   // Grenze der Schnittstelle erreicht → Rechteck vierteln
      const mx = (t[0] + t[2]) / 2, my = (t[1] + t[3]) / 2;
      tiles.push([t[0], t[1], mx, my], [mx, t[1], t[2], my], [t[0], my, mx, t[3]], [mx, my, t[2], t[3]]);
      continue;
    }
    for (const o of res) out.set(o.featureId || o.id, o);
  }
  return [...out.values()].map((o) => ({ name: cleanName(o.properties.langtext).replace(/\s+b\.\s+.*$/, ''), full: o.properties.langtext, plz: o.properties.plz,
    mp: o.geometry.type === 'MultiPolygon' ? o.geometry.coordinates : [o.geometry.coordinates] }));
}

/** polygon-clipping robust: bei Rundungsfehlern (SweepLine) Koordinaten auf 7, 6, 5 Stellen runden und erneut versuchen. */
const snapMP = (mp, d) => mp.map((poly) => poly.map((ring) => { const out = []; for (const [x, y] of ring) { const p = [+x.toFixed(d), +y.toFixed(d)]; if (!out.length || !same(out[out.length - 1], p)) out.push(p); } return out; }).filter((r) => r.length >= 4));
function safeOp(op, a, b) {
  try { return pc[op](a, b); } catch { /* weiter */ }
  for (const d of [7, 6, 5]) { try { return pc[op](snapMP(a, d), snapMP(b, d)); } catch { /* weiter */ } }
  throw new Error('polygon-clipping ' + op + ' schlug fehl');
}
const bboxOverlap = (a, b, m = 0) => a[0] <= b[2] + m && b[0] <= a[2] + m && a[1] <= b[3] + m && b[1] <= a[3] + m;
const mpBox = (mp) => bboxOf(mp.flat());

/** Ortschaften einer Gemeinde: zuschneiden, gleichnamige vereinen, Kleinstflaechen zuschlagen. */
function orteOf(gid, gm, ort, hinweise) {
  const ga = mpKm2(gm), gb = mpBox(gm);
  let pieces = [];
  for (const o of ort) {
    if (!o.box) o.box = mpBox(o.mp);
    if (!bboxOverlap(gb, o.box)) continue;
    const inter = safeOp('intersection', gm, o.mp);
    const a = mpKm2(inter);
    if (a >= DROP_KM2) pieces.push({ name: o.name, plz: [o.plz], mp: inter, a });
  }
  // gleichnamige Ortschaften (z. B. mehrere PLZ) vereinen
  const byName = new Map();
  for (const p of pieces) {
    const q = byName.get(p.name);
    if (!q) { byName.set(p.name, p); continue; }
    let u; try { u = safeOp('union', q.mp, p.mp); } catch { u = q.mp.concat(p.mp); }
    q.mp = u; q.a += p.a; q.plz.push(...p.plz);
  }
  pieces = [...byName.values()].sort((x, y) => y.a - x.a);
  for (const p of pieces.slice().reverse()) {
    if (pieces.length < 2 || !((p.a / ga < MERGE_MAX_SHARE && p.a < MERGE_MAX_KM2) || p.a < TINY_KM2)) continue;
    let best = null, bs = -1;
    for (const q of pieces) {
      if (q === p) continue;
      let u; try { u = safeOp('union', p.mp, q.mp); } catch { continue; }
      const shared = (mpPerim(p.mp) + mpPerim(q.mp) - mpPerim(u)) / 2;
      if (shared <= 0.05) continue;
      const score = shared + (p.name.startsWith(q.name) ? 1000 : 0);
      if (score > bs) { bs = score; best = { q, u }; }
    }
    if (best) {
      best.q.mp = best.u; best.q.a += p.a; (best.q.merged ||= []).push(p.name);
      pieces = pieces.filter((x) => x !== p);
      (hinweise[gid] ||= []).push(`${p.name} (${p.a.toFixed(2)} km²) ist zu klein für ein eigenes Teil und gehört im Puzzle zu ${best.q.name}.`);
    }
  }
  // Winzige Teile ohne Nachbarn (kein gemeinsamer Rand) werden weggelassen; die Abdeckung wird danach ehrlich neu gerechnet.
  for (const p of pieces.slice()) {
    if (pieces.length >= 2 && p.a < TINY_KM2) { pieces = pieces.filter((x) => x !== p); (hinweise[gid] ||= []).push(`${p.name} (${p.a.toFixed(2)} km²) ist eine winzige, nicht angrenzende Fläche und fehlt im Puzzle.`); }
  }
  const cov = pieces.reduce((s, p) => s + p.a, 0) / ga;
  return { pieces, cov, ga };
}

function regionOf(id, name, short, kind, mp, eps, extra = {}) {
  const { rings, dropped } = ringsForApp(mp, eps);
  if (!rings.length) throw new Error('keine Ringe: ' + id);
  return { id, name, short, kind, ...extra, flaecheKm2: +mpKm2(mp).toFixed(2), rings, bbox: bboxOf(rings), dropped: dropped.length };
}

async function buildBezirk(k, bz, fetched) {
  const label = `${k.id}-${bz.id}`;
  const q = !bz.osm
    ? `[out:json][timeout:180]; area["ISO3166-2"="${k.iso}"]->.a; rel(area.a)[boundary=administrative][admin_level=8]; out geom;`
    : `[out:json][timeout:180]; rel(${bz.osm.split('/')[1]}); map_to_area->.a; rel(area.a)[boundary=administrative][admin_level=8]; out geom;`;
  const gj = await overpass('gem-' + label, q);
  let found = (gj.elements || []).filter((e) => e.type === 'relation');
  if (!found.length && bz.osm) {
    // Gemeinde und Bezirk haben dieselbe Grenze (Einsiedeln, Gersau): die Gemeinde mit dem Namen des Bezirks aus der Kantonsabfrage nehmen.
    // (Die alten Bezirksringe in regions-<kanton>.json sind dafuer nicht verlaesslich: sie stammen aus dem Bau mit dem Ring-Fehler.)
    const cj = await overpass('gem-kanton-' + k.id, `[out:json][timeout:180]; area["ISO3166-2"="${k.iso}"]->.a; rel(area.a)[boundary=administrative][admin_level=8]; out geom;`);
    found = (cj.elements || []).filter((e) => e.type === 'relation' && cleanName(e.tags.name) === bz.name);
    if (found.length) console.log(`   (Gemeinden über den Kanton gefunden: ${found.map((e) => e.tags.name).join(', ')})`);
  }
  const rels = found.sort((a, b) => a.tags.name.localeCompare(b.tags.name, 'de'));
  const gem = rels.map((rel) => ({ id: slug(cleanName(rel.tags.name)), name: cleanName(rel.tags.name), short: shortOf(rel.tags.name), osm: 'relation/' + rel.id, mp: multiPolygon(rel) }));
  if (new Set(gem.map((g) => g.id)).size !== gem.length) throw new Error('doppelte Gemeinde-Id in ' + label);
  console.log(`\n=== ${label}: ${gem.length} Gemeinden (${gem.map((g) => g.short).join(', ')})`);

  // Kreise (Zuerich, Winterthur): amtliche Kreise statt Ortschaften
  const kreise = {};
  for (const g of gem.filter((x) => KREIS_GEMEINDEN.includes(x.id))) {
    const kj = await overpass('kreise-' + label + '-' + g.id, `[out:json][timeout:180]; rel(${g.osm.split('/')[1]}); map_to_area->.a; rel(area.a)[boundary=administrative][admin_level=9]; out geom;`);
    const list = (kj.elements || []).filter((e) => e.type === 'relation').map((rel) => {
      const nm = KREIS_NAMES[rel.tags.name] || [rel.tags.name, rel.tags.name];
      return { sortKey: rel.tags.name === 'Altstadt' ? 'Kreis 01' : (/^Kreis \d+$/.test(rel.tags.name) ? 'Kreis ' + rel.tags.name.slice(6).padStart(2, '0') : rel.tags.name === 'Industriequartier' ? 'Kreis 05' : rel.tags.name), name: nm[0], short: nm[1], osm: 'relation/' + rel.id, mp: multiPolygon(rel) };
    }).sort((a, b) => a.sortKey.localeCompare(b.sortKey, 'de'));
    kreise[g.id] = list;
    console.log(`   Kreise ${g.id}: ${list.length} (${list.map((x) => x.short).join(', ')})`);
  }

  const onlyKreise = gem.length === 1 && kreise[gem[0].id];
  const gemRegions = [];
  let kindLabel = 'Gemeinden', title = !bz.osm ? 'Kanton Zug – Gemeinden' : `Bezirk ${bz.name} – Gemeinden`, regions = [];
  if (onlyKreise) {
    const g = gem[0];
    kindLabel = 'Kreise'; title = `Stadt ${g.name} – Kreise`;
    regions = kreise[g.id].map((x) => regionOf(g.id + '-' + slug(x.short), x.name, x.short, 'kreis', x.mp, EPS_GEM, { osm: x.osm }));
  } else if (gem.length >= 2) {
    regions = gem.map((g) => regionOf(g.id, g.name, g.short, 'gemeinde', g.mp, EPS_GEM, { osm: g.osm }));
  }
  const bad = regions.length ? colorize(regions) : 0;

  // Ortschaften / Kreise je Gemeinde
  const bb = bboxOf(gem.flatMap((g) => g.mp.flat()));
  const ort = await fetchOrtschaften(label, [bb[0] - 0.01, bb[1] - 0.01, bb[2] + 0.01, bb[3] + 0.01]);
  console.log('   Ortschaften geladen:', ort.length);
  const orte = {}, gemeindenInfo = [], ausgelassen = {}, hinweise = {};
  for (const g of gem) {
    if (onlyKreise) continue;
    if (kreise[g.id]) {
      const regs = kreise[g.id].map((x) => regionOf(g.id + '-' + slug(x.short), x.name, x.short, 'kreis', x.mp, EPS_ORT, { gem: g.id, osm: x.osm }));
      colorize(regs); orte[g.id] = regs;
      gemeindenInfo.push({ id: g.id, name: g.name, teile: regs.length, unit: 'Kreise' });
      continue;
    }
    const { pieces, cov, ga } = orteOf(g.id, g.mp, ort, hinweise);
    const line = pieces.map((p) => `${p.name} ${p.a.toFixed(1)}`).join(', ');
    if (pieces.length < 2) { ausgelassen[g.id] = pieces.length ? `Nur eine Ortschaft (${pieces[0].name}) – kein Puzzle sinnvoll.` : 'Keine Ortschaftsflächen gefunden.'; console.log(`   – ${g.short}: ${ausgelassen[g.id]}`); continue; }
    if (cov < MIN_COVER) { ausgelassen[g.id] = `Die Ortschaftsflächen decken nur ${(100 * cov).toFixed(0)} % der Gemeinde ab – kein ehrliches Puzzle möglich.`; console.log(`   ! ${g.short}: ${ausgelassen[g.id]}`); continue; }
    const regs = pieces.map((p) => regionOf(g.id + '-' + slug(p.name), p.name, shortOf(p.name), 'ortschaft', p.mp, EPS_ORT, { gem: g.id, plz: p.plz.length === 1 ? p.plz[0] : p.plz[0] }));
    colorize(regs); orte[g.id] = regs;
    gemeindenInfo.push({ id: g.id, name: g.name, teile: regs.length, unit: 'Ortschaften' });
    console.log(`   ${g.short} (${ga.toFixed(1)} km², ${(100 * cov).toFixed(0)} %): ${line}`);
  }
  for (const r of [...regions, ...Object.values(orte).flat()]) delete r.dropped;
  const file = (process.env.PZ_OUT || 'data/pz') + `/${label}.json`;
  if (!regions.length && !gemeindenInfo.length) {   // nichts anzubieten (z. B. Gersau: eine Gemeinde mit einer Ortschaft) → keine Datei
    fs.rmSync(path.join(root, file), { force: true });
    console.log('   → keine Datei: nichts zu puzzlen');
    return { id: bz.id, name: bz.name, file: null, title, unit: kindLabel, n: 0, size: 0, gemeinden: [], ohne: Object.keys(ausgelassen).map((id) => gem.find((g) => g.id === id).short), alle: gem.length };
  }
  const out = {
    id: label, title, kind: onlyKreise ? 'kreis' : 'gemeinde', kindLabel, bezirk: bz.name, kanton: k.name,
    source: 'OpenStreetMap (Overpass, ODbL) und swisstopo Amtliches Ortschaftenverzeichnis (OGD). Gebaut mit tools/build-puzzle-gebiete.mjs.',
    attribution: ATTRIBUTION, licence: SOURCE_OSM + ' ' + SOURCE_ORT, fetched,
    gemeinden: gemeindenInfo, ausgelassen, hinweise,
    regions, orte,
  };
  fs.writeFileSync(path.join(root, file), JSON.stringify(out) + '\n');
  const size = fs.statSync(path.join(root, file)).size;
  console.log(`   → ${file} ${(size / 1024).toFixed(1)} KB, Gemeinden-Teile ${regions.length}, Orte-Puzzles ${gemeindenInfo.length}, ohne ${Object.keys(ausgelassen).length}, Farbkonflikte ${bad}`);
  return {
    id: bz.id, name: bz.name, file, title, unit: kindLabel, n: regions.length, size,
    gemeinden: gemeindenInfo.map((g) => ({ id: g.id, name: g.name, n: g.teile, unit: g.unit })),
    ohne: Object.keys(ausgelassen).map((id) => gem.find((g) => g.id === id).short),
    alle: gem.length,
  };
}

async function main() {
  const fetched = new Date().toISOString().slice(0, 10);
  const onlyK = process.argv[2], onlyB = process.argv[3];
  const idxFile = path.join(root, process.env.PZ_NOINDEX ? '/tmp/puzzle-index-ignored.js' : 'js/puzzle-index.js');
  if (process.env.PZ_OUT) fs.mkdirSync(path.join(root, process.env.PZ_OUT), { recursive: true });
  let INDEX = { fetched, kantone: [] };
  if (fs.existsSync(idxFile) && onlyK) INDEX = JSON.parse(fs.readFileSync(idxFile, 'utf8').split('export const INDEX = ')[1].replace(/;\s*$/, ''));
  for (const k of KANTONE) {
    if (onlyK && k.id !== onlyK) continue;
    const bezirke = k.single ? [k.single] : JSON.parse(fs.readFileSync(path.join(root, 'data', k.file), 'utf8')).regions.map((r) => ({ id: r.id, name: r.name, osm: r.osm }));
    const entry = { id: k.id, name: k.name, bezirke: [] };
    for (const bz of bezirke) {
      if (onlyB && bz.id !== onlyB) continue;
      entry.bezirke.push(await buildBezirk(k, bz, fetched));
    }
    const old = INDEX.kantone.find((x) => x.id === k.id);
    if (old && onlyB) { for (const b of entry.bezirke) { const i = old.bezirke.findIndex((x) => x.id === b.id); if (i >= 0) old.bezirke[i] = b; else old.bezirke.push(b); } }
    else if (old) INDEX.kantone[INDEX.kantone.indexOf(old)] = entry; else INDEX.kantone.push(entry);
  }
  INDEX.kantone.sort((a, b) => KANTONE.findIndex((x) => x.id === a.id) - KANTONE.findIndex((x) => x.id === b.id));
  INDEX.fetched = fetched;
  const head = '// Verzeichnis der Puzzle-Gebiete (Kanton → Bezirk → Gemeinde). ERZEUGT von tools/build-puzzle-gebiete.mjs – nicht von Hand aendern.\n';
  fs.writeFileSync(idxFile, head + 'export const INDEX = ' + JSON.stringify(INDEX) + ';\n');
  const files = fs.readdirSync(path.join(root, process.env.PZ_OUT || 'data/pz')).map((f) => fs.statSync(path.join(root, process.env.PZ_OUT || 'data/pz', f)).size);
  console.log(`\nfertig: ${files.length} Dateien in data/pz, zusammen ${(files.reduce((a, b) => a + b, 0) / 1024).toFixed(0)} KB, groesste ${(Math.max(...files) / 1024).toFixed(0)} KB; Index ${(fs.statSync(idxFile).size / 1024).toFixed(1)} KB`);
}
main().catch((e) => { console.error(e); process.exit(1); });
