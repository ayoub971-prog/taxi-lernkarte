// Baut die Puzzle-Flaechen «Bezirk Horgen»:
//   data/regions-horgen.json        9 Gemeinden des Bezirks (OSM, admin_level 8)
//   data/regions-horgen-orte.json   Ortschaften je Gemeinde (amtliches Ortschaftenverzeichnis, swisstopo)
// Benutzung:  PC_DIR=/tmp/pzbuild node tools/build-puzzle-horgen.mjs
//   (einmalig vorher: mkdir /tmp/pzbuild && cd /tmp/pzbuild && npm i polygon-clipping — nur Build-Werkzeug, nicht Teil der App)
//
// Quellen und Lizenz
//  * Gemeindegrenzen: © OpenStreetMap-Mitwirkende, ODbL 1.0, ueber Overpass (overpass.openstreetmap.fr).
//  * Ortschaften: swisstopo, «Amtliches Ortschaftenverzeichnis» (Layer ch.swisstopo-vd.ortschaftenverzeichnis_plz), Open Government Data,
//    freie Nutzung mit Quellenangabe, abgerufen ueber api3.geo.admin.ch (Identify, Bounding-Box des Bezirks).
//    Die Ortschaftsflaechen sind auf die Gemeindegrenzen zugeschnitten: Ortschaft ∩ Gemeinde (planar in Laengen-/Breitengrad).
// Ehrlich dokumentiert:
//  * Es gibt nur echte, amtliche Flaechen. Es wird nichts erfunden (kein Voronoi, keine Schaetzung).
//  * Gemeinden mit nur einer Ortschaft bekommen kein Ortschafts-Puzzle (Adliswil, Kilchberg, Langnau a. A., Oberrieden, Rüschlikon).
//  * Kleinstflaechen (unter 3 % der Gemeinde und unter 0,5 km²) werden der angrenzenden Ortschaft mit der laengsten gemeinsamen Grenze
//    zugeschlagen (Sihlbrugg Station → Sihlbrugg: gleicher Namensanfang, sonst längste gemeinsame Grenze).
//  * Ringe aus OSM werden aus ALLEN Ways zusammengesetzt, auch aus sehr kurzen (>= 2 Punkte); nicht geschlossene Ringe brechen den Bau ab.
//    (Der fruehere Fehler «Ways unter 4 Punkten verworfen» ist hier nicht enthalten.)
// Die App fragt nie selber einen Server; sie liest nur diese Dateien.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CACHE = process.env.HORGEN_CACHE || '/tmp/horgen-cache';
fs.mkdirSync(CACHE, { recursive: true });
const require = createRequire(process.env.PC_DIR ? path.resolve(process.env.PC_DIR) + '/' : import.meta.url);
const pc = require('polygon-clipping');

const UA = 'taxi-lernkarte-build/1.0 (https://github.com/ayoub971-prog/taxi-lernkarte)';
const OVERPASS = 'https://overpass.openstreetmap.fr/api/interpreter';
const GEOADMIN = 'https://api3.geo.admin.ch/rest/services/api/MapServer/identify';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const COS = Math.cos(47.25 * Math.PI / 180);
const KM = 111.32;

const horgen = JSON.parse(fs.readFileSync(path.join(root, 'data/horgen.json'), 'utf8'));
const GEMEINDEN = horgen.gemeinden.slice().sort((a, b) => a.order - b.order);
const SHORT = { langnau: 'Langnau a.A.' };
const NAME_FIX = { 'Kilchberg (ZH)': 'Kilchberg' };
const EPS_GEM = 0.00014, EPS_ORT = 0.0001;
const MERGE_MAX_SHARE = 0.03, MERGE_MAX_KM2 = 0.5, DROP_KM2 = 0.05, FRAG_KM2 = 0.02;

async function cached(label, url, init) {
  const key = crypto.createHash('sha1').update(url + (init?.body || '')).digest('hex').slice(0, 16);
  const f = path.join(CACHE, 'puzzle-' + label + '-' + key + '.json');
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  for (let i = 0; i < 4; i++) {
    const r = await fetch(url, { ...init, headers: { 'User-Agent': UA, ...(init?.headers || {}) } });
    if (r.ok) { const j = await r.json(); fs.writeFileSync(f, JSON.stringify(j)); await sleep(3000); return j; }
    console.log(label, 'HTTP', r.status, '– warte');
    await sleep(15000 * (i + 1));
  }
  throw new Error(label + ' nicht erreichbar');
}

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
const slug = (s) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const shortName = (n) => n.replace(/\s+(ZH|SZ)$/, '').replace(/\s+b\.\s+.*$/, '');

async function main() {
  const fetched = new Date().toISOString().slice(0, 10);
  // 1) Gemeinden (OSM)
  const ids = GEMEINDEN.map((g) => g.osm.split('/')[1]);
  const gj = await cached('gemeinden', OVERPASS, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'data=' + encodeURIComponent(`[out:json][timeout:180]; relation(id:${ids.join(',')}); out geom;`) });
  const gemMP = {}, gemRegions = [];
  for (const g of GEMEINDEN) {
    const rel = (gj.elements || []).find((e) => e.id === +g.osm.split('/')[1]);
    if (!rel) throw new Error('Relation fehlt: ' + g.id);
    const mp = multiPolygon(rel);
    gemMP[g.id] = mp;
    const { rings } = ringsForApp(mp, EPS_GEM);
    const name = NAME_FIX[rel.tags.name] || rel.tags.name;
    gemRegions.push({ id: g.id, name, short: SHORT[g.id] || name, kind: 'gemeinde', osm: g.osm, rings, bbox: bboxOf(rings) });
    console.log('Gemeinde', g.id.padEnd(12), 'Ringe', rings.length, 'Punkte', rings.reduce((n, r) => n + r.length, 0), 'km²', mpKm2(mp).toFixed(1));
  }
  const SOURCE_GEM = 'Gemeindegrenzen: © OpenStreetMap-Mitwirkende, ODbL 1.0 (https://www.openstreetmap.org/copyright), ueber Overpass (overpass.openstreetmap.fr).';
  const bez = {
    id: 'horgen', title: 'Bezirk Horgen – Gemeinden', kind: 'gemeinde', kindLabel: 'Gemeinden',
    source: 'OpenStreetMap, abgerufen über Overpass (overpass.openstreetmap.fr), Lizenz ODbL. Gebaut mit tools/build-puzzle-horgen.mjs.',
    attribution: '© OpenStreetMap-Mitwirkende', licence: SOURCE_GEM, fetched, bbox: bboxOf(gemRegions.flatMap((r) => r.rings)), regions: gemRegions,
  };
  fs.writeFileSync(path.join(root, 'data/regions-horgen.json'), JSON.stringify(bez) + '\n');

  // 2) Ortschaften (swisstopo)
  const allBox = bboxOf(Object.values(gemMP).flat().flat());
  const env = [allBox[0] - 0.01, allBox[1] - 0.01, allBox[2] + 0.01, allBox[3] + 0.01].map((x) => x.toFixed(4)).join(',');
  const url = GEOADMIN + '?' + new URLSearchParams({ geometryType: 'esriGeometryEnvelope', geometry: env, layers: 'all:ch.swisstopo-vd.ortschaftenverzeichnis_plz',
    tolerance: '0', returnGeometry: 'true', geometryFormat: 'geojson', sr: '4326', limit: '200' });
  const oj = await cached('ortschaften', url);
  const ort = (oj.results || []).map((o) => ({ name: shortName(o.properties.langtext), full: o.properties.langtext, plz: o.properties.plz,
    mp: o.geometry.type === 'MultiPolygon' ? o.geometry.coordinates : [o.geometry.coordinates] }));
  console.log('Ortschaften geladen', ort.length);

  const orte = {}, gemeindenInfo = [], ausgelassen = {}, hinweise = {};
  for (const g of GEMEINDEN) {
    const gm = gemMP[g.id], ga = mpKm2(gm);
    let pieces = [];
    for (const o of ort) {
      const inter = pc.intersection(gm, o.mp);
      const a = mpKm2(inter);
      if (a >= DROP_KM2) pieces.push({ name: o.name, full: o.full, plz: o.plz, mp: inter, a });
    }
    pieces.sort((x, y) => y.a - x.a);
    // Kleinstflaechen zuschlagen
    for (const p of pieces.slice().reverse()) {
      if (pieces.length < 2 || !(p.a / ga < MERGE_MAX_SHARE && p.a < MERGE_MAX_KM2)) continue;
      // Zuerst die Ortschaft mit gleichem Namensanfang («Sihlbrugg Station» → «Sihlbrugg»), sonst die mit der laengsten gemeinsamen Grenze.
      let best = null, bs = -1;
      for (const q of pieces) {
        if (q === p) continue;
        const u = pc.union(p.mp, q.mp);
        const shared = (mpPerim(p.mp) + mpPerim(q.mp) - mpPerim(u)) / 2;
        if (shared <= 0.05) continue;                       // grenzt nicht an
        const score = shared + (p.name.startsWith(q.name) ? 1000 : 0);
        if (score > bs) { bs = score; best = { q, u }; }
      }
      if (best) {
        best.q.mp = best.u; best.q.a += p.a; (best.q.merged ||= []).push(p.name);
        pieces = pieces.filter((x) => x !== p);
        (hinweise[g.id] ||= []).push(`${p.name} (${p.a.toFixed(2)} km²) ist zu klein für ein eigenes Teil und gehört im Puzzle zu ${best.q.name}.`);
      }
    }
    const cov = pieces.reduce((s, p) => s + p.a, 0);
    console.log(`\n${g.id}: ${ga.toFixed(1)} km², Ortschaften ${pieces.length}, Abdeckung ${(100 * cov / ga).toFixed(1)} %`);
    for (const p of pieces) console.log(`   ${p.name.padEnd(18)} PLZ ${p.plz} ${p.a.toFixed(2)} km² ${(100 * p.a / ga).toFixed(0)} %${p.merged ? ' (+ ' + p.merged.join(', ') + ')' : ''}`);
    if (cov / ga < 0.97) throw new Error('Abdeckung unter 97 % in ' + g.id);
    if (pieces.length < 2) { ausgelassen[g.id] = pieces.length ? `Nur eine Ortschaft (${pieces[0].name}) – kein Puzzle sinnvoll.` : 'Keine Ortschaftsflächen gefunden.'; continue; }
    const regs = pieces.map((p) => {
      const { rings, dropped } = ringsForApp(p.mp, EPS_ORT);
      if (dropped.length) console.log('   Splitter weggelassen', p.name, dropped.length, 'Stück, zusammen', dropped.reduce((a, b) => a + b, 0).toFixed(4), 'km²');
      return { id: g.id + '-' + slug(p.name), name: p.name, short: p.name, kind: 'ortschaft', gem: g.id, plz: p.plz, flaecheKm2: +p.a.toFixed(2), rings, bbox: bboxOf(rings) };
    });
    orte[g.id] = regs;
    gemeindenInfo.push({ id: g.id, name: gemRegions.find((r) => r.id === g.id).name, teile: regs.length });
  }
  const out = {
    id: 'horgen-orte', title: 'Gemeinde → Ortschaften', kind: 'ortschaft', kindLabel: 'Ortschaften',
    source: 'swisstopo, Amtliches Ortschaftenverzeichnis (Open Government Data), zugeschnitten auf die OSM-Gemeindegrenzen. Gebaut mit tools/build-puzzle-horgen.mjs.',
    attribution: '© swisstopo (Amtliches Ortschaftenverzeichnis, OGD) · Gemeindegrenzen © OpenStreetMap-Mitwirkende (ODbL)',
    licence: 'Ortschaften: swisstopo, Amtliches Ortschaftenverzeichnis, Open Government Data, freie Nutzung mit Quellenangabe. ' + SOURCE_GEM,
    fetched, gemeinden: gemeindenInfo, ausgelassen, hinweise, bbox: bboxOf(Object.values(orte).flat().flatMap((r) => r.rings)), orte,
  };
  fs.writeFileSync(path.join(root, 'data/regions-horgen-orte.json'), JSON.stringify(out) + '\n');
  for (const f of ['regions-horgen.json', 'regions-horgen-orte.json']) console.log(f, fs.statSync(path.join(root, 'data', f)).size, 'Bytes');
}
main().catch((e) => { console.error(e); process.exit(1); });
