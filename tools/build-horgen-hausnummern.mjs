// Holt Hausnummern im Bezirk Horgen aus OpenStreetMap (Overpass) und schreibt data/horgen-hausnummern.json.
// Benutzung:  node tools/build-horgen-hausnummern.mjs
// Quelle: © OpenStreetMap-Mitwirkende, ODbL 1.0. Die App fragt nie selber Overpass; nur dieses Werkzeug,
// mit Pausen und Zwischenspeicher (HORGEN_CACHE, Standard /tmp/horgen-cache).
// Enthalten sind addr:housenumber + addr:street in den 9 Gemeinden. Anfangs- und Endnummern der
// wichtigen Lern-Strassen (data/horgen.json) werden markiert (Feld e=1).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CACHE = process.env.HORGEN_CACHE || '/tmp/horgen-cache';
fs.mkdirSync(CACHE, { recursive: true });
const UA = 'taxi-lernkarte-build/1.0 (https://github.com/ayoub971-prog/taxi-lernkarte)';
const OVERPASS = 'https://overpass.openstreetmap.fr/api/interpreter';
const BEZIRK_AREA = 3601691046;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ATTR = '© OpenStreetMap-Mitwirkende, ODbL 1.0 (https://www.openstreetmap.org/copyright). Gemeindegrenzen: swisstopo swissBOUNDARIES3D via OSM.';

async function overpass(q, ext = 'json') {
  const key = crypto.createHash('sha1').update(q).digest('hex').slice(0, 16);
  const f = path.join(CACHE, key + '.' + ext);
  if (fs.existsSync(f)) return ext === 'json' ? JSON.parse(fs.readFileSync(f, 'utf8')) : fs.readFileSync(f, 'utf8');
  for (let i = 0; i < 5; i++) {
    const r = await fetch(OVERPASS, { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) });
    if (r.ok) {
      const t = await r.text();
      fs.writeFileSync(f, t);
      await sleep(5000);
      return ext === 'json' ? JSON.parse(t) : t;
    }
    console.log('Overpass HTTP', r.status, '– warte');
    await sleep(20000 * (i + 1));
  }
  throw new Error('Overpass nicht erreichbar');
}

const regions = JSON.parse(fs.readFileSync(path.join(root, 'data/regions.json'), 'utf8')).regions.filter((r) => r.kind === 'gemeinde');
function inRing(lng, lat, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if (((yi > lat) !== (yj > lat)) && (lng < (xj - xi) * (lat - yi) / (yj - yi + 1e-18) + xi)) c = !c;
  }
  return c;
}
function gemeindeOf(lat, lng) {
  for (const r of regions) for (const ring of r.rings) if (inRing(lng, lat, ring)) return r.id;
  return null;
}

const COS = Math.cos(47.25 * Math.PI / 180);
const toM = (lat, lng) => [lng * 111320 * COS, lat * 111320];
function dist(a, b) { const A = toM(a[0], a[1]), B = toM(b[0], b[1]); return Math.hypot(A[0] - B[0], A[1] - B[1]); }
function distToLine(lat, lng, line) {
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
function distToChains(lat, lng, chains) {
  let best = Infinity;
  for (const c of chains) best = Math.min(best, distToLine(lat, lng, c));
  return best;
}

const norm = (s) => String(s || '').trim().toLowerCase().replace(/ß/g, 'ss').replace(/\s+/g, ' ');

async function main() {
  const q = `[out:json][timeout:240];area(${BEZIRK_AREA})->.b;
(node(area.b)["addr:housenumber"]["addr:street"];way(area.b)["addr:housenumber"]["addr:street"];);
out center tags;`;
  console.log('frage Overpass…');
  const j = await overpass(q, 'json');
  console.log('Elemente', (j.elements || []).length);

  const raw = [];
  for (const e of j.elements || []) {
    const t = e.tags || {};
    const n = String(t['addr:housenumber'] || '').trim();
    const street = String(t['addr:street'] || '').trim();
    if (!n || !street || n.length > 12) continue;
    const lat = e.lat ?? e.center?.lat, lng = e.lon ?? e.center?.lon;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
    const g = gemeindeOf(lat, lng);
    if (!g) continue;
    raw.push({ la: +lat.toFixed(5), lo: +lng.toFixed(5), n, str: street, gem: g });
  }

  // Dubletten: gleiche Strasse + Nummer + Gemeinde, näher als 18 m
  raw.sort((a, b) => a.str.localeCompare(b.str, 'de') || a.n.localeCompare(b.n, 'de') || a.gem.localeCompare(b.gem) || a.la - b.la);
  const uniq = [];
  for (const p of raw) {
    const prev = uniq[uniq.length - 1];
    if (prev && prev.gem === p.gem && prev.n === p.n && norm(prev.str) === norm(p.str) && dist([prev.la, prev.lo], [p.la, p.lo]) < 18) continue;
    uniq.push(p);
  }
  console.log('nach Gemeinde und Dedup', uniq.length, '(roh', raw.length, ')');

  const horgen = JSON.parse(fs.readFileSync(path.join(root, 'data/horgen.json'), 'utf8'));
  const geo = JSON.parse(fs.readFileSync(path.join(root, 'data/horgen-geo.json'), 'utf8')).ketten;
  const importantNames = new Set(horgen.strassen.map((s) => norm(s.name)));
  const byKey = new Map();
  for (const s of horgen.strassen) byKey.set(norm(s.name) + '|' + s.gem, { s, chains: geo[s.id] || [] });

  // Anfang/Ende: Nummern nahe den Endpunkten der Ketten einer wichtigen Strasse in der Gemeinde
  const ends = new Set();
  for (const { s, chains } of byKey.values()) {
    const terminals = [];
    for (const ch of chains) {
      if (ch.length < 2) continue;
      terminals.push(ch[0], ch[ch.length - 1]);
    }
    // nur echte Enden (nicht zwei Ketten, die sich berühren)
    const term = terminals.filter((p, i) => terminals.every((q, j) => i === j || dist(p, q) > 25));
    const pts = term.length ? term : terminals;
    const cands = uniq.filter((h) => h.gem === s.gem && (norm(h.str) === norm(s.name) || distToChains(h.la, h.lo, chains) < 30));
    for (const t of pts) {
      const near = cands.filter((h) => dist([h.la, h.lo], t) < 40);
      if (near.length) {
        for (const h of near) ends.add(h);
      } else {
        let best = null, bd = 80;
        for (const h of cands) { const d = dist([h.la, h.lo], t); if (d < bd) { bd = d; best = h; } }
        if (best) ends.add(best);
      }
    }
  }
  console.log('Anfangs-/Endnummern', ends.size);

  // Schlank: alle Nummern an wichtigen Strassen (Name oder 25 m daneben) plus restliche, solange die Datei klein bleibt
  const onImportant = [], other = [];
  for (const h of uniq) {
    const hit = importantNames.has(norm(h.str));
    let near = hit;
    if (!near) {
      for (const { s, chains } of byKey.values()) {
        if (h.gem === s.gem && distToChains(h.la, h.lo, chains) < 25) { near = true; break; }
      }
    }
    (near ? onImportant : other).push(h);
  }
  console.log('an wichtigen Strassen', onImportant.length, 'weitere', other.length);

  let kept = onImportant.concat(other);
  const pack = (list) => {
    const str = [], gem = [], sm = new Map(), gm = new Map();
    const add = (arr, m, v) => { if (!m.has(v)) { m.set(v, arr.length); arr.push(v); } return m.get(v); };
    const h = list.map((p) => {
      const row = [Math.round(p.la * 1e5), Math.round(p.lo * 1e5), p.n, add(str, sm, p.str), add(gem, gm, p.gem)];
      if (ends.has(p)) row.push(1);
      return row;
    });
    return { source: 'OpenStreetMap via Overpass (tools/build-horgen-hausnummern.mjs)', attribution: ATTR, fetched: new Date().toISOString().slice(0, 10), str, gem, h };
  };

  let out = pack(kept);
  let body = JSON.stringify(out);
  const BUDGET = 800000;
  if (body.length > BUDGET) {
    kept = onImportant;
    out = pack(kept);
    body = JSON.stringify(out);
    console.log('Datei gekürzt auf wichtige Strassen, damit sie unter 450 KB bleibt');
  }
  fs.writeFileSync(path.join(root, 'data/horgen-hausnummern.json'), body + '\n');
  console.log('geschrieben data/horgen-hausnummern.json', body.length, 'Bytes,', kept.length, 'Nummern,', out.str.length, 'Strassennamen');
}

main().catch((e) => { console.error(e); process.exit(1); });
