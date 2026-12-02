// Baut die Lerndaten «Bezirk Horgen» aus OpenStreetMap (Overpass) neu.
// Benutzung:  node tools/build-horgen.mjs [--discover]
//   --discover  zeigt nur, in welcher Gemeinde welcher Strassenname vorkommt (keine Dateien schreiben)
// Schreibt:   data/horgen.json (Ziele, Strassen, Verbindungen, Korrekturen)
//             data/horgen-geo.json (Strassen-Geometrie je Gemeinde)
//             data/horgen-poi.json (Karten-Abzeichen: Spital, Altersheim, Hotel, ...)
// Quelle: © OpenStreetMap-Mitwirkende, ODbL 1.0. Die App fragt nie selber Overpass; nur dieses Werkzeug, mit Pausen
// und Zwischenspeicher (HORGEN_CACHE, Standard /tmp/horgen-cache).
// Die Gemeindegrenzen kommen aus data/regions.json (ebenfalls OSM), damit jeder Punkt genau einer Gemeinde zugeordnet wird.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { PLACES } from '../js/places.js';
import { SPEC } from './horgen-spec.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const CACHE = process.env.HORGEN_CACHE || '/tmp/horgen-cache';
fs.mkdirSync(CACHE, { recursive: true });
const UA = 'taxi-lernkarte-build/1.0 (https://github.com/ayoub971-prog/taxi-lernkarte)';
const OVERPASS = 'https://overpass.openstreetmap.fr/api/interpreter';
const BEZIRK_AREA = 3601691046; // Bezirk Horgen (relation 1691046)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function overpass(q) {
  const key = crypto.createHash('sha1').update(q).digest('hex').slice(0, 16);
  const f = path.join(CACHE, key + '.json');
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  for (let i = 0; i < 4; i++) {
    const r = await fetch(OVERPASS, { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) });
    if (r.ok) { const j = await r.json(); fs.writeFileSync(f, JSON.stringify(j)); await sleep(5000); return j; }
    console.log('Overpass HTTP', r.status, '– warte');
    await sleep(15000 * (i + 1));
  }
  throw new Error('Overpass nicht erreichbar');
}

// ---------- Geometrie ----------
const regions = JSON.parse(fs.readFileSync(path.join(root, 'data/regions.json'), 'utf8')).regions.filter((r) => r.kind === 'gemeinde');
const GEM_ID = Object.fromEntries(regions.map((r) => [r.id, r]));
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
/** Punkte knapp im See (Hafen, Badi): naechste Gemeinde bis 400 m Abstand zum Ufer. */
function gemeindeNah(lat, lng) {
  const g = gemeindeOf(lat, lng);
  if (g) return g;
  let best = null, bd = 400;
  for (const r of regions) for (const ring of r.rings) for (const q of ring) {
    const d = dist([lat, lng], [q[1], q[0]]);
    if (d < bd) { bd = d; best = r.id; }
  }
  return best;
}
const COS = Math.cos(47.25 * Math.PI / 180);
const mx = (p) => [p[1] * 111320 * COS, p[0] * 111320]; // [lat,lng] -> Meter
function dist(a, b) { const A = mx(a), B = mx(b); return Math.hypot(A[0] - B[0], A[1] - B[1]); }
function rdp(pts, eps) {
  if (pts.length <= 2) return pts;
  const S = mx(pts[0]), E = mx(pts[pts.length - 1]);
  const dx = E[0] - S[0], dy = E[1] - S[1], len2 = dx * dx + dy * dy || 1e-9;
  let max = -1, idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const P = mx(pts[i]);
    const t = Math.max(0, Math.min(1, ((P[0] - S[0]) * dx + (P[1] - S[1]) * dy) / len2));
    const d = Math.hypot(P[0] - (S[0] + t * dx), P[1] - (S[1] + t * dy));
    if (d > max) { max = d; idx = i; }
  }
  if (max <= eps) return [pts[0], pts[pts.length - 1]];
  return rdp(pts.slice(0, idx + 1), eps).slice(0, -1).concat(rdp(pts.slice(idx), eps));
}
const key = (p) => p[0].toFixed(6) + ',' + p[1].toFixed(6);
/** Wege an gemeinsamen Endpunkten zu Ketten verbinden. */
function chain(lines) {
  const ls = lines.map((l) => l.slice());
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < ls.length; i++) {
      for (let j = i + 1; j < ls.length; j++) {
        const a = ls[i], b = ls[j];
        const aS = key(a[0]), aE = key(a[a.length - 1]), bS = key(b[0]), bE = key(b[b.length - 1]);
        let r = null;
        if (aE === bS) r = a.concat(b.slice(1));
        else if (aE === bE) r = a.concat(b.slice(0, -1).reverse());
        else if (aS === bE) r = b.concat(a.slice(1));
        else if (aS === bS) r = b.slice().reverse().concat(a.slice(1));
        if (r) { ls[i] = r; ls.splice(j, 1); merged = true; break outer; }
      }
    }
  }
  return ls;
}
function lengthOf(l) { let s = 0; for (let i = 1; i < l.length; i++) s += dist(l[i - 1], l[i]); return s; }
/** Beschriftungspunkt: Mitte der laengsten Kette, Winkel (Grad, -90..90) in Bildschirmrichtung. */
function labelOf(lines) {
  const best = lines.slice().sort((a, b) => lengthOf(b) - lengthOf(a))[0];
  const total = lengthOf(best);
  const at = (s) => {
    let acc = 0;
    for (let i = 1; i < best.length; i++) {
      const d = dist(best[i - 1], best[i]);
      if (acc + d >= s || i === best.length - 1) { const t = d ? Math.max(0, Math.min(1, (s - acc) / d)) : 0; return [best[i - 1][0] + (best[i][0] - best[i - 1][0]) * t, best[i - 1][1] + (best[i][1] - best[i - 1][1]) * t]; }
      acc += d;
    }
    return best[0];
  };
  const mid = at(total / 2), a = at(Math.max(0, total / 2 - 40)), b = at(Math.min(total, total / 2 + 40));
  const dxm = (b[1] - a[1]) * COS, dym = b[0] - a[0];
  let deg = -Math.atan2(dym, dxm) * 180 / Math.PI;
  while (deg > 90) deg -= 180; while (deg <= -90) deg += 180;
  return [+mid[0].toFixed(5), +mid[1].toFixed(5), Math.round(deg)];
}

// ---------- Strassen ----------
const wantedNames = [...new Set([...Object.values(SPEC.strassen).flat(), ...SPEC.suche])];
const HW = 'motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|road|primary_link|secondary_link|tertiary_link|trunk_link';
async function fetchStreetWays() {
  const rx = '^(' + wantedNames.join('|') + ')$';
  const q = `[out:json][timeout:240];area(${BEZIRK_AREA})->.b;way(area.b)["highway"~"^(${HW})$"]["name"~"${rx}"];out geom;`;
  const els = (await overpass(q)).elements;
  const q2 = `[out:json][timeout:240];area(${BEZIRK_AREA})->.b;way(area.b)["highway"]["name"~"^(${(SPEC.alleWege || []).join('|')})$"];out geom;`;
  const seen = new Set(els.map((e) => e.id));
  for (const e of (SPEC.alleWege || []).length ? (await overpass(q2)).elements : []) if (!seen.has(e.id)) els.push(e);
  return els;
}
/** {name: {gemeinde: [Linien]}} – Wege an der Gemeindegrenze werden dort zerschnitten. */
function splitWays(ways) {
  const out = {};
  for (const w of ways) {
    const pts = (w.geometry || []).map((g) => [g.lat, g.lon]);
    if (pts.length < 2) continue;
    const labels = pts.map((p) => gemeindeOf(p[0], p[1]));
    let start = 0;
    for (let i = 1; i <= pts.length; i++) {
      if (i === pts.length || labels[i] !== labels[start]) {
        const g = labels[start];
        const seg = pts.slice(start, Math.min(pts.length, i + 1));
        if (g && seg.length >= 2) ((out[w.tags.name] ||= {})[g] ||= []).push(seg);
        start = i;
      }
    }
  }
  return out;
}

// ---------- Ziele ----------
async function fetchByIds(refs) {
  const by = { node: [], way: [], relation: [] };
  for (const r of refs) { const [t, id] = r.split('/'); by[t].push(id); }
  const parts = Object.entries(by).filter(([, ids]) => ids.length).map(([t, ids]) => `${t}(id:${ids.join(',')});`);
  const j = await overpass(`[out:json][timeout:120];(${parts.join('')});out center tags;`);
  const m = {};
  for (const e of j.elements) m[e.type + '/' + e.id] = { lat: e.lat ?? e.center.lat, lng: e.lon ?? e.center.lon, tags: e.tags || {} };
  return m;
}

// ---------- POI-Abzeichen ----------
const POI_Q = `[out:json][timeout:240];area(${BEZIRK_AREA})->.b;
(
 node(area.b)["railway"~"^(station|halt)$"];
 nwr(area.b)["amenity"="hospital"];
 nwr(area.b)["amenity"="clinic"]["name"~"Klinik|Spital|Sanatorium"];
 nwr(area.b)["amenity"="nursing_home"];
 nwr(area.b)["social_facility"~"^(nursing_home|assisted_living)$"];
 nwr(area.b)["amenity"="social_facility"]["name"~"Alter|Pflege|Senioren"];
 nwr(area.b)["name"~"Alterszentrum|Altersheim|Pflegezentrum|Pflegeheim|Seniorenzentrum|Alterswohn|Wohn- und Pflege|Alters- und Pflege|Pflegewohn"]["building"];
 nwr(area.b)["tourism"="hotel"];
 nwr(area.b)["amenity"="townhall"];
 nwr(area.b)["name"~"^(Gemeindehaus|Gemeindeverwaltung|Stadthaus|Stadtverwaltung)"][!"highway"][!"public_transport"];
 nwr(area.b)["amenity"~"^(school|college|university)$"]["name"];
 nwr(area.b)["shop"~"^(mall|department_store)$"];
 nwr(area.b)["amenity"="police"];
 nwr(area.b)["amenity"="ferry_terminal"];
);
out center tags;`;
const cleanName = (n) => n.replace(/^Polizeiposten\s+/, '').replace(/^Kantonale Seepolizei$/, 'Seepolizei').replace(/^Verkehrsstützpunkt\s+/, 'Verkehrspolizei ').replace(/^(Stadtpolizei|Gemeindepolizei)\s+/, 'Polizei ').replace(/^Polizei Posten /, 'Polizei ');
const poiCat = (t) => {
  if (t.railway) return 'bahnhof';
  if (t.amenity === 'hospital' || t.amenity === 'clinic') return 'spital';
  if (t.amenity === 'nursing_home' || t.social_facility || (t.amenity === 'social_facility') || /Alterszentrum|Altersheim|Pflege|Senioren|Alterswohn/.test(t.name || '')) return 'altersheim';
  if (t.tourism === 'hotel') return 'hotel';
  if (t.amenity === 'police') return 'polizei';
  if (t.amenity === 'ferry_terminal') return 'faehre';
  if (t.shop) return 'einkauf';
  if (t.amenity === 'school' || t.amenity === 'college' || t.amenity === 'university') return 'schule';
  if (t.amenity === 'townhall' || /^(Gemeindehaus|Gemeindeverwaltung|Stadthaus|Stadtverwaltung)/.test(t.name || '')) return 'gemeindehaus';
  return null;
};

async function main() {
  const ways = await fetchStreetWays();
  const split = splitWays(ways);
  if (process.argv.includes('--discover')) {
    for (const n of wantedNames) console.log(n.padEnd(20), Object.entries(split[n] || {}).map(([g, l]) => `${g}:${l.length}`).join(' '));
    return;
  }
  // Strassen
  const strassen = [], geo = {};
  const gemOrder = SPEC.gemeinden.map((g) => g.id);
  for (const g of gemOrder) {
    for (const name of SPEC.strassen[g] || []) {
      const lines = (split[name] || {})[g];
      if (!lines || !lines.length) throw new Error(`Strasse ${name} in ${g} nicht in OSM gefunden – aus SPEC streichen`);
      const chains = chain(lines).map((l) => rdp(l, 3)).map((l) => l.map((p) => [+p[0].toFixed(5), +p[1].toFixed(5)]));
      const id = 'str-' + g + '-' + name.toLowerCase().replace(/ö/g, 'oe').replace(/ä/g, 'ae').replace(/ü/g, 'ue').replace(/[^a-z0-9]+/g, '-').replace(/-$/, '');
      const all = chains.flat();
      const len = Math.round(chains.reduce((s, c) => s + lengthOf(c), 0));
      // Kommt der Name in weiteren Gemeinden des Bezirks vor? (fuer die Frage «In welcher Gemeinde?»)
      const also = Object.entries(split[name] || {}).filter(([x]) => x !== g).map(([x, l]) => ({ gem: x, m: Math.round(chain(l).reduce((s, c) => s + lengthOf(c), 0)) }));
      strassen.push({
        id, gem: g, name, laengeM: len, ketten: chains.length,
        bbox: [Math.min(...all.map((p) => p[0])), Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[0])), Math.max(...all.map((p) => p[1]))],
        lbl: labelOf(chains), auchIn: also,
      });
      geo[id] = chains;
    }
  }
  // Ziele
  const refs = SPEC.ziele.filter((z) => z.osm).map((z) => z.osm);
  const osmById = await fetchByIds(refs);
  const byPlace = Object.fromEntries(PLACES.map((p) => [p.id, p]));
  const ziele = [];
  const korrekturen = [];
  for (const z of SPEC.ziele) {
    let lat, lng, osm, tags = {};
    if (z.ref) { const p = byPlace[z.ref]; if (!p) throw new Error('Ort fehlt: ' + z.ref); lat = p.lat; lng = p.lng; osm = p.osm; }
    else { const o = osmById[z.osm]; if (!o) throw new Error('OSM-Objekt fehlt: ' + z.osm); lat = +o.lat.toFixed(6); lng = +o.lng.toFixed(6); osm = z.osm; tags = o.tags; }
    const g = gemeindeNah(lat, lng);
    if (!g) throw new Error('Ziel ausserhalb: ' + z.id);
    const adr = z.address || [tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(' ') || '';
    const status = z.status || 'ok';
    const e = { id: z.id, gem: g, type: z.type, name: z.name, label: z.label || z.name, address: adr, note: z.note || '', lat, lng, osm, status };
    if (z.ref) e.ref = z.ref;
    if (z.gemAyoub && z.gemAyoub !== g) { e.status = 'korrigiert'; e.k = z.k || `Liegt in ${GEM_ID[g].name}, nicht in ${GEM_ID[z.gemAyoub].name}.`; }
    else if (z.k) e.k = z.k;
    ziele.push(e);
    if (e.k) korrekturen.push({ was: z.vorher || z.name, art: e.status === 'ergaenzt' ? 'ergaenzt' : 'korrigiert', text: e.k });
  }
  // POI
  const pj = await overpass(POI_Q);
  let poi = [];
  for (const e of pj.elements) {
    const t = e.tags || {};
    const cat = poiCat(t);
    let name = cleanName((t.name || '').trim());
    if (cat === 'polizei' && !/polizei/i.test(name)) name = 'Polizei ' + name;
    if (!cat || !name) continue;
    if (SPEC.poiAus.includes(name)) continue;
    if (/Mehrzweckhalle|Altes Gemeindehaus|Kindergarten|Spitex|Praxis|Tierklinik|Tierarzt/.test(name) && cat !== 'schule') continue;
    const lat = e.lat ?? e.center.lat, lng = e.lon ?? e.center.lon;
    const g = gemeindeNah(lat, lng);
    if (!g) continue;
    const adr = [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' ');
    poi.push({ c: cat, n: name, la: +lat.toFixed(5), lo: +lng.toFixed(5), g, o: e.type + '/' + e.id, ...(adr ? { a: adr } : {}) });
  }
  // Faehre aus den bestehenden Orten
  const f = byPlace['faehre-horgen'];
  poi.push({ c: 'faehre', n: 'Fähre Horgen–Meilen', la: +f.lat.toFixed(5), lo: +f.lng.toFixed(5), g: gemeindeNah(f.lat, f.lng), o: f.osm });
  // Dubletten: gleiche Kategorie, nah beieinander (Gebaeude + Punkt, mehrere Gebaeude) -> eines behalten
  const keep = [];
  const R = { bahnhof: 60, gemeindehaus: 90, polizei: 60, spital: 120, altersheim: 40, hotel: 40, schule: 30, einkauf: 60, faehre: 80 };
  const sameName = (a, b) => a.n.toLowerCase() === b.n.toLowerCase();
  poi.sort((a, b) => (a.o.startsWith('node') ? 1 : 0) - (b.o.startsWith('node') ? 1 : 0)); // Gebaeude zuerst
  for (const p of poi) {
    const dup = keep.find((k) => k.c === p.c && dist([k.la, k.lo], [p.la, p.lo]) < R[p.c] && (sameName(k, p) || ['gemeindehaus', 'polizei', 'spital', 'hotel', 'altersheim'].includes(p.c)));
    if (!dup && !keep.find((k) => k.c === p.c && k.g === p.g && sameName(k, p))) keep.push(p);
  }
  keep.sort((a, b) => a.g.localeCompare(b.g) || a.c.localeCompare(b.c) || a.n.localeCompare(b.n, 'de'));

  const fetched = new Date().toISOString().slice(0, 10);
  const ATTR = '© OpenStreetMap-Mitwirkende, ODbL 1.0 (https://www.openstreetmap.org/copyright). Gemeindegrenzen: swisstopo swissBOUNDARIES3D via OSM.';
  const main = {
    source: 'OpenStreetMap via Overpass (tools/build-horgen.mjs), Gemeinde-Seiten und Spitalseiten per Hand geprüft', attribution: ATTR, fetched,
    gemeinden: SPEC.gemeinden.map((g) => ({ ...g, name: GEM_ID[g.id].name, osm: GEM_ID[g.id].osm })),
    ziele, strassen, verbindungen: SPEC.verbindungen, korrekturen: [...SPEC.korrekturen, ...korrekturen], gestrichen: SPEC.gestrichen,
  };
  const w = (f, o) => fs.writeFileSync(path.join(root, 'data', f), JSON.stringify(o) + '\n');
  w('horgen.json', main);
  w('horgen-geo.json', { source: 'OpenStreetMap', attribution: ATTR, fetched, ketten: geo });
  w('horgen-poi.json', { source: 'OpenStreetMap via Overpass', attribution: ATTR, fetched, poi: keep });
  const cnt = {}; for (const p of keep) cnt[p.c] = (cnt[p.c] || 0) + 1;
  console.log('Ziele', ziele.length, 'Strassen', strassen.length, 'POI', keep.length, cnt);
  for (const f of ['horgen.json', 'horgen-geo.json', 'horgen-poi.json']) console.log(f, fs.statSync(path.join(root, 'data', f)).size, 'Bytes');
}
main().catch((e) => { console.error(e); process.exit(1); });
