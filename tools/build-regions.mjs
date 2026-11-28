// Einmalig: holt OSM-Regionsgrenzen (Overpass) und schreibt data/regions.json.
// Benutzung: node tools/build-regions.mjs
// Respektvoll: 2 Abfragen, 20 s Pause, eigener User-Agent. Die App fragt nie selber Overpass.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const out = path.join(root, 'data/regions.json');
const UA = 'taxi-lernkarte-build/1.0 (https://github.com/ayoub971-prog/taxi-lernkarte)';
const OVERPASS = 'https://overpass.openstreetmap.fr/api/interpreter';
const BOX = { south: 47.17, north: 47.40, west: 8.45, east: 8.74 };

const Q_GEM = `[out:json][timeout:180];
(
  relation["boundary"="administrative"]["admin_level"="8"]["name"~"^(Kilchberg|Rüschlikon|Thalwil|Oberrieden|Horgen|Wädenswil|Richterswil|Adliswil|Langnau am Albis)$"](${BOX.south},${BOX.west},${BOX.north},${BOX.east});
);
out geom;`;

const Q_KREIS = `[out:json][timeout:180];
(
  relation["boundary"="administrative"]["admin_level"="9"]["name"~"Kreis"](47.32,${BOX.west},47.45,8.63);
);
out geom;`;

async function overpass(q, label) {
  console.log('frage', label, '…');
  const r = await fetch(OVERPASS, { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) });
  if (!r.ok) throw new Error(label + ' HTTP ' + r.status);
  const j = await r.json();
  fs.writeFileSync(path.join('/tmp/osm-regions', label + '.json'), JSON.stringify(j));
  console.log(label, (j.elements || []).length, 'Relationen,', JSON.stringify(j).length, 'Bytes');
  return j;
}

function ringOf(mem) {
  if (!mem.geometry || mem.geometry.length < 4) return null;
  return mem.geometry.map((p) => [+p.lon.toFixed(6), +p.lat.toFixed(6)]);
}

// Ramer-Douglas-Peucker in Grad (etwa 8 m bei 0.0001).
function rdp(pts, eps) {
  if (pts.length <= 4) return pts;
  const [sx, sy] = pts[0], [ex, ey] = pts[pts.length - 1];
  const dx = ex - sx, dy = ey - sy, len2 = dx * dx + dy * dy || 1e-18;
  let max = -1, idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const t = ((pts[i][0] - sx) * dx + (pts[i][1] - sy) * dy) / len2;
    const px = sx + t * dx, py = sy + t * dy;
    const d = (pts[i][0] - px) ** 2 + (pts[i][1] - py) ** 2;
    if (d > max) { max = d; idx = i; }
  }
  if (max <= eps * eps) return [pts[0], pts[pts.length - 1]];
  const a = rdp(pts.slice(0, idx + 1), eps), b = rdp(pts.slice(idx), eps);
  return a.slice(0, -1).concat(b);
}

function close(ring) {
  if (!ring.length) return ring;
  const a = ring[0], b = ring[ring.length - 1];
  if (a[0] !== b[0] || a[1] !== b[1]) ring = ring.concat([a]);
  return ring;
}

function area(ring) {
  let s = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
  return s / 2;
}

function buildRings(rel) {
  const outers = [], inners = [];
  for (const m of rel.members || []) {
    if (m.type !== 'way' || (m.role !== 'outer' && m.role !== 'inner')) continue;
    const r = ringOf(m);
    if (!r) continue;
    (m.role === 'outer' ? outers : inners).push(r);
  }
  // Wege zu Ringen zusammenhängen
  const join = (parts) => {
    const unused = parts.map((p) => p.slice());
    const rings = [];
    while (unused.length) {
      let cur = unused.shift();
      let guard = unused.length + 2;
      while (guard-- && (cur[0][0] !== cur[cur.length - 1][0] || cur[0][1] !== cur[cur.length - 1][1])) {
        const end = cur[cur.length - 1];
        const i = unused.findIndex((p) => (p[0][0] === end[0] && p[0][1] === end[1]) || (p[p.length - 1][0] === end[0] && p[p.length - 1][1] === end[1]));
        if (i < 0) break;
        let nxt = unused.splice(i, 1)[0];
        if (nxt[0][0] !== end[0] || nxt[0][1] !== end[1]) nxt = nxt.slice().reverse();
        cur = cur.concat(nxt.slice(1));
      }
      rings.push(close(cur));
    }
    return rings;
  };
  const O = join(outers).map((r) => close(rdp(r, 0.00012)));
  const I = join(inners).map((r) => close(rdp(r, 0.00012)));
  // Loecher dem aeusseren Ring zuordnen: nach dem aeusseren Ring folgen seine Loecher (einfach: alle Loecher anhaengen, typisch 1 Ausserring)
  O.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
  const rings = [];
  for (const o of O) {
    if (Math.abs(area(o)) < 1e-8) continue;
    rings.push(o);
    // Loecher, deren erster Punkt im Ring liegt, folgen direkt
  }
  // Vereinfachte Loecher-Zuordnung: wir haengen Loecher nach dem ersten (groessten) Ausserring ein, wenn sie darin liegen
  const pointIn = (pt, ring) => {
    let c = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
      if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi + 1e-18) + xi)) c = !c;
    }
    return c;
  };
  const used = new Set();
  const outRings = [];
  for (const o of O) {
    if (Math.abs(area(o)) < 1e-8) continue;
    outRings.push(o);
    for (let i = 0; i < I.length; i++) {
      if (used.has(i)) continue;
      if (pointIn(I[i][0], o)) { outRings.push(I[i]); used.add(i); }
    }
  }
  return outRings;
}

function bboxOf(rings) {
  let minX = 180, minY = 90, maxX = -180, maxY = -90;
  for (const r of rings) for (const [x, y] of r) { if (x < minX) minX = x; if (y < minY) minY = y; if (x > maxX) maxX = x; if (y > maxY) maxY = y; }
  return [minX, minY, maxX, maxY];
}

const WANTED_GEM = {
  'Richterswil': { id: 'richterswil', short: 'Richterswil', kind: 'gemeinde' },
  'Wädenswil': { id: 'waedenswil', short: 'Wädenswil', kind: 'gemeinde' },
  'Horgen': { id: 'horgen', short: 'Horgen', kind: 'gemeinde' },
  'Oberrieden': { id: 'oberrieden', short: 'Oberrieden', kind: 'gemeinde' },
  'Thalwil': { id: 'thalwil', short: 'Thalwil', kind: 'gemeinde' },
  'Rüschlikon': { id: 'rueschlikon', short: 'Rüschlikon', kind: 'gemeinde' },
  'Kilchberg (ZH)': { id: 'kilchberg', short: 'Kilchberg', kind: 'gemeinde' },
  'Kilchberg': { id: 'kilchberg', short: 'Kilchberg', kind: 'gemeinde' },
  'Adliswil': { id: 'adliswil', short: 'Adliswil', kind: 'gemeinde' },
  'Langnau am Albis': { id: 'langnau', short: 'Langnau a.A.', kind: 'gemeinde' },
};

function kreisMeta(name, tags) {
  const alias = { Altstadt: 1, Industriequartier: 5 };
  const m = (name || '').match(/Kreis\s*(\d+)/i) || (tags.ref || '').match(/^(\d+)$/);
  const n = m ? +m[1] : alias[name];
  if (!n || n < 1 || n > 12) return null;
  const extra = { 1: 'Altstadt', 5: 'Industriequartier' }[n];
  return { id: 'kreis-' + n, name: extra ? 'Kreis ' + n + ' (' + extra + ')' : 'Kreis ' + n, short: 'Kreis ' + n, kind: 'kreis', n };
}

function collect(json, pick) {
  const out = [];
  for (const el of json.elements || []) {
    if (el.type !== 'relation') continue;
    const meta = pick(el);
    if (!meta) continue;
    const rings = buildRings(el);
    if (!rings.length) { console.warn('kein Ring', el.tags?.name); continue; }
    out.push({
      id: meta.id, name: meta.name || el.tags.name, short: meta.short, kind: meta.kind,
      osm: 'relation/' + el.id, rings, bbox: bboxOf(rings),
    });
  }
  return out;
}

const IDS = '1682077,1682144,1682152,1682158,1682178,1682194,1682200,1682216,1682244,1693096,1693145,1694010,1694184,1695424,1695659,1700407,1701475,1701558,1701582,1701621,1701622';
const Q_ALL = `[out:json][timeout:180]; relation(id:${IDS}); out geom;`;
const all = await overpass(Q_ALL, 'all');

const regions = [
  ...collect(all, (el) => {
    const m = WANTED_GEM[el.tags?.name] || kreisMeta(el.tags?.name, el.tags || {});
    return m ? { ...m, name: (WANTED_GEM[el.tags?.name] ? el.tags.name.replace(' (ZH)', '') : m.name) } : null;
  }),
].sort((a, b) => {
  const order = (r) => r.kind === 'gemeinde' ? ['richterswil','waedenswil','horgen','oberrieden','thalwil','rueschlikon','kilchberg','adliswil','langnau'].indexOf(r.id) : 100 + (parseInt(r.id.split('-')[1], 10) || 99);
  return order(a) - order(b);
});

// Dubletten (z. B. mehrere Relationen «Kreis n») – groesste Flaeche behalten
const byId = new Map();
for (const r of regions) {
  const a = r.rings.reduce((s, ring) => s + Math.abs(area(ring)), 0);
  const prev = byId.get(r.id);
  if (!prev || a > prev._a) byId.set(r.id, { ...r, _a: a });
}
const final = [...byId.values()].map(({ _a, ...r }) => r);

const data = {
  source: 'OpenStreetMap, abgerufen über Overpass (overpass.openstreetmap.fr), Lizenz ODbL.',
  attribution: '© OpenStreetMap-Mitwirkende',
  fetched: new Date().toISOString().slice(0, 10),
  bbox: BOX,
  regions: final,
};
fs.writeFileSync(out, JSON.stringify(data));
console.log('geschrieben', out, final.length, 'Regionen,', fs.statSync(out).size, 'Bytes');
for (const r of final) console.log(' -', r.id, r.name, 'ringe', r.rings.length, 'punkte', r.rings.reduce((n, x) => n + x.length, 0), 'osm', r.osm);
