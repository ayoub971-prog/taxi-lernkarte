// Einmalig: holt OSM-Grenzen fuer die Puzzle-Karten (Kantone/Bezirke/Wahlkreise/Gemeinden)
// und schreibt data/regions-zh.json, regions-zg.json, regions-sg.json, regions-sz.json, regions-ch.json.
// Benutzung: node tools/build-region-maps.mjs
// Respektvoll: eine Abfrage pro Datei, 20 s Pause, eigener User-Agent. Die App fragt nie selber Overpass.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const UA = 'taxi-lernkarte-build/1.0 (https://github.com/ayoub971-prog/taxi-lernkarte)';
const OVERPASS = 'https://overpass.openstreetmap.fr/api/interpreter';

const CH_NAMES = {
  AG: ['Aargau', 'AG'], AI: ['Appenzell Innerrhoden', 'AI'], AR: ['Appenzell Ausserrhoden', 'AR'],
  BE: ['Bern', 'BE'], BL: ['Basel-Landschaft', 'BL'], BS: ['Basel-Stadt', 'BS'],
  FR: ['Freiburg', 'FR'], GE: ['Genf', 'GE'], GL: ['Glarus', 'GL'], GR: ['Graubünden', 'GR'],
  JU: ['Jura', 'JU'], LU: ['Luzern', 'LU'], NE: ['Neuenburg', 'NE'], NW: ['Nidwalden', 'NW'],
  OW: ['Obwalden', 'OW'], SG: ['St. Gallen', 'SG'], SH: ['Schaffhausen', 'SH'], SO: ['Solothurn', 'SO'],
  SZ: ['Schwyz', 'SZ'], TG: ['Thurgau', 'TG'], TI: ['Tessin', 'TI'], UR: ['Uri', 'UR'],
  VD: ['Waadt', 'VD'], VS: ['Wallis', 'VS'], ZG: ['Zug', 'ZG'], ZH: ['Zürich', 'ZH'],
};
const CH_ORDER = 'ZH,BE,LU,UR,SZ,OW,NW,GL,ZG,FR,SO,BS,BL,SH,AR,AI,SG,GR,AG,TG,TI,VD,VS,NE,GE,JU'.split(',');

const MAPS = [
  {
    id: 'zh', title: 'Kanton Zürich', kind: 'bezirk', kindLabel: 'Bezirke', eps: 0.00022,
    ids: '1690941,1691005,1691046,1691150,1691158,1691171,1691224,1691239,1691254,1691279,1691293,1691473',
    meta(el) {
      const name = (el.tags?.name || '').replace(/^Bezirk\s+/, '');
      const id = slug(name);
      return { id, name, short: name, kind: 'bezirk' };
    },
  },
  {
    id: 'zg', title: 'Kanton Zug', kind: 'gemeinde', kindLabel: 'Gemeinden', eps: 0.00018,
    ids: '1683138,1683139,1683143,1683144,1683145,1683146,1683147,1683148,1683149,1683150,1683151',
    meta(el) {
      const name = el.tags?.name || '';
      return { id: slug(name), name, short: name === 'Risch-Rotkreuz' ? 'Risch' : name, kind: 'gemeinde' };
    },
  },
  {
    id: 'sg', title: 'Kanton St. Gallen', kind: 'wahlkreis', kindLabel: 'Wahlkreise', eps: 0.00028,
    ids: '1687161,1687136,1687101,1687219,1687214,1687207,1687206,1687181',
    meta(el) {
      const name = (el.tags?.name || '').replace(/^Wahlkreis\s+/, '');
      return { id: slug(name), name, short: name, kind: 'wahlkreis' };
    },
  },
  {
    id: 'sz', title: 'Kanton Schwyz', kind: 'bezirk', kindLabel: 'Bezirke', eps: 0.0002,
    ids: '1688584,1688585,1688586,1688587,1688588,1688589',
    meta(el) {
      const name = (el.tags?.name || '').replace(/^Bezirk\s+/, '');
      return { id: slug(name), name, short: name, kind: 'bezirk' };
    },
  },
  {
    id: 'ch', title: 'Schweiz – Kantone', kind: 'kanton', kindLabel: 'Kantone', eps: 0.0007,
    ids: '1690227,1686344,1685677,1693971,1688583,1686448,1686449,1685673,1686447,1698314,1701133,1699639,1686366,1696112,1686649,1686666,1687006,1686631,1686359,1693811,1687730,1702421,1686699,1702420,1702419,1697347',
    meta(el) {
      const iso = (el.tags?.['ISO3166-2'] || '').replace('CH-', '');
      const [name, code] = CH_NAMES[iso] || [el.tags?.name, iso];
      return { id: code.toLowerCase(), name, short: code, code, kind: 'kanton' };
    },
    sort(a, b) { return CH_ORDER.indexOf(a.code) - CH_ORDER.indexOf(b.code); },
  },
];

function slug(s) {
  return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

async function overpass(q, label) {
  console.log('frage', label, '…');
  const r = await fetch(OVERPASS, { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) });
  if (!r.ok) throw new Error(label + ' HTTP ' + r.status);
  const j = await r.json();
  fs.writeFileSync(path.join('/tmp/osm-cantons', label + '.json'), JSON.stringify(j));
  console.log(label, (j.elements || []).length, 'Relationen,', JSON.stringify(j).length, 'Bytes', j.remark || '');
  return j;
}

function ringOf(mem) {
  if (!mem.geometry || mem.geometry.length < 4) return null;
  return mem.geometry.map((p) => [+p.lon.toFixed(5), +p.lat.toFixed(5)]);
}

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
function pointIn(pt, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi + 1e-18) + xi)) c = !c;
  }
  return c;
}

function buildRings(rel, eps) {
  const outers = [], inners = [];
  for (const m of rel.members || []) {
    if (m.type !== 'way' || (m.role !== 'outer' && m.role !== 'inner')) continue;
    const r = ringOf(m);
    if (!r) continue;
    (m.role === 'outer' ? outers : inners).push(r);
  }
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
  const O = join(outers).map((r) => close(rdp(r, eps))).filter((r) => Math.abs(area(r)) > 1e-7);
  const I = join(inners).map((r) => close(rdp(r, eps))).filter((r) => Math.abs(area(r)) > 2e-6);
  O.sort((a, b) => Math.abs(area(b)) - Math.abs(area(a)));
  const used = new Set(), outRings = [];
  for (const o of O) {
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
  for (const r of rings) for (const [x, y] of r) {
    if (x < minX) minX = x; if (y < minY) minY = y; if (x > maxX) maxX = x; if (y > maxY) maxY = y;
  }
  return [minX, minY, maxX, maxY];
}

async function buildOne(spec) {
  const q = `[out:json][timeout:180]; relation(id:${spec.ids}); out geom;`;
  const json = await overpass(q, spec.id);
  const list = [];
  for (const el of json.elements || []) {
    if (el.type !== 'relation') continue;
    const meta = spec.meta(el);
    if (!meta) continue;
    const rings = buildRings(el, spec.eps);
    if (!rings.length) { console.warn('kein Ring', el.tags?.name); continue; }
    list.push({ ...meta, osm: 'relation/' + el.id, rings, bbox: bboxOf(rings) });
  }
  const byId = new Map();
  for (const r of list) {
    const a = r.rings.reduce((s, ring) => s + Math.abs(area(ring)), 0);
    const prev = byId.get(r.id);
    if (!prev || a > prev._a) byId.set(r.id, { ...r, _a: a });
  }
  let final = [...byId.values()].map(({ _a, ...r }) => r);
  if (spec.sort) final.sort(spec.sort);
  else final.sort((a, b) => a.name.localeCompare(b.name, 'de-CH'));
  const data = {
    id: spec.id, title: spec.title, kind: spec.kind, kindLabel: spec.kindLabel,
    source: 'OpenStreetMap, abgerufen über Overpass (overpass.openstreetmap.fr), Lizenz ODbL.',
    attribution: '© OpenStreetMap-Mitwirkende',
    fetched: new Date().toISOString().slice(0, 10),
    bbox: bboxOf(final.flatMap((r) => r.rings)),
    regions: final,
  };
  const out = path.join(root, 'data/regions-' + spec.id + '.json');
  fs.writeFileSync(out, JSON.stringify(data));
  const npts = final.reduce((n, r) => n + r.rings.reduce((m, x) => m + x.length, 0), 0);
  console.log('geschrieben', out, final.length, 'Regionen,', fs.statSync(out).size, 'Bytes,', npts, 'Punkte');
  for (const r of final) console.log(' -', r.id, r.short, r.name, 'ringe', r.rings.length, 'punkte', r.rings.reduce((n, x) => n + x.length, 0));
  return data;
}

const only = process.argv[2];
const jobs = only ? MAPS.filter((m) => m.id === only) : MAPS;
if (!jobs.length) { console.error('unbekannte Karte', only); process.exit(1); }
for (let i = 0; i < jobs.length; i++) {
  if (i) { console.log('warte 20 s …'); await new Promise((r) => setTimeout(r, 20000)); }
  await buildOne(jobs[i]);
}
