// Baut die Gebiets-Dateien fuer die Karte «Trainieren» (training.html): Gemeinde-, Ortschafts- und Kantonsgrenzen fuer ZH, ZG, SZ, SG.
//   data/gem/index.json        Kantone (Name, Rahmen, Kantonsgrenze, Dateien, Anzahl Gemeinden). Klein, wird immer geladen.
//   data/gem/<k>.json          Gemeindegrenzen eines Kantons (stark vereinfacht). Wird erst geladen, wenn der Kanton im Bild ist.
//   data/gem/<k>-orte.json     Ortschaften je Gemeinde (Flaechen) und Ortsteile als Punkte (OSM place). Erst ab mittlerer Zoomstufe.
// Eingaben (alles schon vorhanden, kein Schluessel noetig):
//   data/pz/*.json             Gemeinden (OSM, ODbL) und Ortschaften (swisstopo, Amtliches Ortschaftenverzeichnis) fuer ZH, ZG, SZ,
//                              gebaut mit tools/build-puzzle-gebiete.mjs; fuer SG: PZ_OUT=<dir> PZ_NOINDEX=1 node tools/build-puzzle-gebiete.mjs sg
//   data/regions-ch.json       Kantonsgrenzen (OSM)
//   GEM_RAW/sg/*.json          SG (wie data/pz), GEM_RAW/places-<KT>.json: OSM place=village|hamlet|suburb (Overpass, nur Knoten mit Name)
//   fehlende Gemeinden (Stadt Zuerich, Einsiedeln, Kuessnacht, Gersau) werden ueber Overpass geholt (Zuerich: Kreise → Ortschaften).
// Benutzung: GEM_RAW=/workspace/taxi-gem-raw PC_DIR=/tmp/pzbuild node tools/build-gemeinden.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const RAW = process.env.GEM_RAW || '/workspace/taxi-gem-raw';
const OUT = path.join(root, 'data/gem');
const OVERPASS = 'https://overpass.openstreetmap.fr/api/interpreter';
const UA = 'taxi-lernkarte-build/1.0 (https://github.com/ayoub971-prog/taxi-lernkarte)';
const EPS_G = +(process.env.EPS_G || 0.0003), EPS_O = +(process.env.EPS_O || 0.00022), EPS_K = 0.0006;
const HORGEN = ['adliswil', 'horgen', 'kilchberg', 'langnau-am-albis', 'oberrieden', 'richterswil', 'rueschlikon', 'schoenenberg', 'thalwil', 'waedenswil', 'hirzel', 'hutten'];   // Horgen bleibt in der alten Genauigkeit (nur Gemeinden, die es dort gibt, werden erkannt)
const ALIAS = { 'langnau-am-albis': 'langnau' };   // horgen.json (Lernstand!) nennt Langnau am Albis «langnau»
const KT = [['zh', 'Zürich', 'ZH'], ['sz', 'Schwyz', 'SZ'], ['sg', 'St. Gallen', 'SG'], ['zg', 'Zug', 'ZG']];

const same = (a, b) => a[0] === b[0] && a[1] === b[1];
const pkey = (p) => p[0].toFixed(7) + ',' + p[1].toFixed(7);
const areaDeg = (ring) => { let s = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1]; return s / 2; };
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
const rd = (ring, dec) => { const out = []; for (const [x, y] of ring) { const p = [+x.toFixed(dec), +y.toFixed(dec)]; if (!out.length || !same(out[out.length - 1], p)) out.push(p); } return out; };
/** Ringe vereinfachen (RDP) und auf 4 Stellen runden (ca. 8 m); Ringe unter 4 Punkten oder winzig entfallen (ausser der erste). */
function simp(rings, eps, dec = 4) {
  const out = [];
  rings.forEach((ring, i) => {
    let r = rd(rdp(ring, eps), dec);
    if (!same(r[0], r[r.length - 1])) r.push(r[0]);
    if (r.length >= 4 && (i === 0 || Math.abs(areaDeg(r)) > 2e-7)) out.push(r);
  });
  return out;
}
const bboxOf = (rings) => { let w = 180, s = 90, e = -180, n = -90; for (const r of rings) for (const [x, y] of r) { if (x < w) w = x; if (y < s) s = y; if (x > e) e = x; if (y > n) n = y; } return [+w.toFixed(4), +s.toFixed(4), +e.toFixed(4), +n.toFixed(4)]; };
function pointIn(pt, ring) {
  let c = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1], xj = ring[j][0], yj = ring[j][1];
    if (((yi > pt[1]) !== (yj > pt[1])) && (pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi + 1e-18) + xi)) c = !c;
  }
  return c;
}
/** Punkt in Gebiet: erster Ring = aussen, weitere Ringe in dieser App koennen Aussenringe weiterer Teile oder Loecher sein → einfache Regel: in einem Ring mit positiver Flaeche und nicht in einem kleineren umschlossenen Ring */
const inRegion = (pt, rings) => rings.some((r) => pointIn(pt, r));
const slug = (s) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const cleanName = (n) => n.replace(/\s*\([^)]*\)\s*$/, '').replace(/\s+(ZH|ZG|SZ|SG)$/, '').trim();
const shortOf = (n) => cleanName(n).replace(/\s+b\.\s+.*$/, '').replace(/\s+an der\s+(\S+)$/, ' a.d.$1').replace(/\s+am\s+(\S)\S*$/, ' a.$1.').replace(/\s+bei\s+.*$/, '');
const km2 = (rings) => Math.abs(rings.reduce((s, r, i) => s + (i ? 0 : 1) * areaDeg(r), 0)) * 111.32 * 111.32 * Math.cos(47.25 * Math.PI / 180);

function colorize(regs) {
  const cell = (p) => Math.round(p[0] / 0.0008) + ':' + Math.round(p[1] / 0.0008);
  const cells = regs.map((r) => { const s = new Set(); for (const ring of r.rings) for (const p of ring) s.add(cell(p)); return s; });
  const nb = regs.map(() => new Set());
  for (let i = 0; i < regs.length; i++) for (let j = i + 1; j < regs.length; j++) {
    if (!(regs[i].bbox[0] <= regs[j].bbox[2] && regs[j].bbox[0] <= regs[i].bbox[2] && regs[i].bbox[1] <= regs[j].bbox[3] && regs[j].bbox[1] <= regs[i].bbox[3])) continue;
    let n = 0; for (const c of cells[i]) if (cells[j].has(c) && ++n >= 2) break;
    if (n >= 2) { nb[i].add(j); nb[j].add(i); }
  }
  const order = regs.map((_, i) => i).sort((a, b) => nb[b].size - nb[a].size);
  const col = new Array(regs.length).fill(-1);
  for (const i of order) { const used = new Set([...nb[i]].map((j) => col[j])); let c = 0; while (used.has(c) && c < 5) c++; col[i] = c; }
  regs.forEach((r, i) => { r.c = col[i]; });
}

// ---- Overpass fuer die wenigen Gemeinden, die in data/pz fehlen ----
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
    if (pkey(cur[0]) !== pkey(cur[cur.length - 1])) throw new Error('Ring nicht geschlossen: ' + rel.tags?.name);
    out.push(cur);
  }
  return out;
}
async function overpassGem(iso, nameRe) {
  const q = `[out:json][timeout:180]; area["ISO3166-2"="${iso}"]->.a; rel(area.a)[boundary=administrative][admin_level=8][name~"${nameRe}"]; out geom;`;
  const cache = path.join(RAW, 'osm-' + slug(iso + nameRe) + '.json');
  let j;
  if (fs.existsSync(cache)) j = JSON.parse(fs.readFileSync(cache, 'utf8'));
  else {
    const r = await fetch(OVERPASS, { method: 'POST', headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' }, body: 'data=' + encodeURIComponent(q) });
    if (!r.ok) throw new Error('Overpass ' + r.status);
    j = await r.json(); fs.writeFileSync(cache, JSON.stringify(j)); await new Promise((x) => setTimeout(x, 4000));
  }
  return j.elements.filter((e) => e.type === 'relation').map((rel) => ({ name: cleanName(rel.tags.name), rings: ringsOf(rel, 'outer').sort((a, b) => Math.abs(areaDeg(b)) - Math.abs(areaDeg(a))) }));
}

async function main() {
  const fetched = new Date().toISOString().slice(0, 10);
  fs.mkdirSync(OUT, { recursive: true });
  const readPz = (dir, k) => fs.readdirSync(dir).filter((f) => f.startsWith(k + '-') && f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')));
  const ch = JSON.parse(fs.readFileSync(path.join(root, 'data/regions-ch.json'), 'utf8')).regions;
  const index = { v: 1, fetched, kantone: [], quellen: {
    gemeinden: 'Gemeinde- und Kantonsgrenzen: © OpenStreetMap-Mitwirkende, ODbL 1.0 (https://www.openstreetmap.org/copyright), über Overpass (overpass.openstreetmap.fr), stark vereinfacht.',
    ortschaften: 'Ortschaften: swisstopo, Amtliches Ortschaftenverzeichnis (PLZ/Ortschaft), Open Government Data, freie Nutzung mit Quellenangabe (https://www.swisstopo.admin.ch/de/nutzungsbedingungen-kostenlose-geodaten-und-geodienste). Ortsteile (Punkte): © OpenStreetMap-Mitwirkende, ODbL (place=village, hamlet, suburb).',
  } };
  const unionByKreise = (kreise) => kreise.flatMap((k) => k.rings);   // Stadt Zuerich: die 12 Kreise gemeinsam als eine Gemeinde zeichnen (Grenze zwischen den Kreisen waere Teil der Gemeinde)
  for (const [kid, kname, iso] of KT) {
    const dirs = kid === 'sg' ? [path.join(RAW, 'sg')] : [path.join(root, 'data/pz')];
    const files = dirs.flatMap((d) => readPz(d, kid));
    const gems = [], orteOut = {};
    const addGem = (idRaw, name, short, bezirk, rings, eps) => {
      idRaw = ALIAS[idRaw] || idRaw;
      const id = kid === 'zh' ? idRaw : kid + '-' + idRaw;
      if (gems.some((g) => g.id === id)) return null;
      const r = simp(rings, eps);
      const g = { id, name, short, bezirk, km2: +km2(r).toFixed(2), bbox: bboxOf(r), rings: r };
      gems.push(g); return g;
    };
    const gidOf = (raw) => { raw = ALIAS[raw] || raw; return kid === 'zh' ? raw : kid + '-' + raw; };
    for (const f of files) {
      if (f.kind === 'gemeinde') for (const r of f.regions) addGem(r.id, r.name, r.short, f.bezirk, r.rings, HORGEN.includes(r.id) && kid === 'zh' && f.bezirk === 'Horgen' ? 0.00022 : EPS_G);
      for (const [gid, list] of Object.entries(f.orte || {})) {
        const arr = list.map((o) => { const rings = simp(o.rings, EPS_O); return { id: kid === 'zh' ? o.id : kid + '-' + o.id, name: o.name, short: o.short, kind: o.kind === 'kreis' ? 'kreis' : 'ort', rings, bbox: bboxOf(rings), km2: o.flaecheKm2 }; }).filter((o) => o.rings.length);
        if (arr.length) orteOut[gidOf(gid)] = arr;
      }
      if (f.kind === 'kreis') { /* Stadt Zuerich: unten */ }
    }
    // Fehlende Gemeinden
    const need = [];
    if (kid === 'zh') need.push(['CH-ZH', '^Zürich$', 'Bezirk Zürich']);
    if (kid === 'sz') need.push(['CH-SZ', '^(Einsiedeln|Küssnacht|Gersau)', null]);
    for (const [isoC, re, bez] of need) {
      for (const g of await overpassGem(isoC, re)) addGem(slug(g.name), g.name, shortOf(g.name), bez || g.name, g.rings, EPS_G);
    }
    if (kid === 'zh') {   // 12 Kreise der Stadt Zuerich als «Ortschaften»
      const z = files.find((f) => f.kind === 'kreis');
      if (z) orteOut.zuerich = z.regions.map((o) => { const rings = simp(o.rings, EPS_O); return { id: o.id, name: o.name, short: o.short, kind: 'kreis', rings, bbox: bboxOf(rings), km2: o.flaecheKm2 }; });
    }
    colorize(gems);
    gems.sort((a, b) => a.name.localeCompare(b.name, 'de'));
    // Ortsteile (OSM place) → Gemeinde per Punkt-in-Flaeche
    const pl = JSON.parse(fs.readFileSync(path.join(RAW, `places-${iso}.json`), 'utf8')).elements;
    const plaetze = {}; let nPl = 0, lost = 0;
    for (const e of pl) {
      const nm = cleanName(e.tags.name); if (!nm) continue;
      const pt = [e.lon, e.lat];
      const g = gems.find((x) => x.bbox[0] <= pt[0] && pt[0] <= x.bbox[2] && x.bbox[1] <= pt[1] && pt[1] <= x.bbox[3] && inRegion(pt, x.rings));
      if (!g) { lost++; continue; }
      (plaetze[g.id] ||= []).push([nm, +pt[0].toFixed(4), +pt[1].toFixed(4), e.tags.place === 'village' ? 1 : e.tags.place === 'suburb' ? 3 : 2]);
      nPl++;
    }
    for (const g of gems) { if (!orteOut[g.id] && !plaetze[g.id]) continue; }
    const kr = ch.find((r) => r.id === kid);
    const kring = simp(kr.rings, EPS_K);
    fs.writeFileSync(path.join(OUT, kid + '.json'), JSON.stringify({ id: kid, name: kname, fetched, gemeinden: gems }) + '\n');
    fs.writeFileSync(path.join(OUT, kid + '-orte.json'), JSON.stringify({ id: kid, fetched, orte: orteOut, plaetze }) + '\n');
    index.kantone.push({ id: kid, name: kname, bbox: bboxOf(kring), grenze: kring, n: gems.length, nOrte: Object.values(orteOut).flat().length, nPlaetze: nPl });
    console.log(`${kid}: ${gems.length} Gemeinden, ${Object.values(orteOut).flat().length} Ortschaften in ${Object.keys(orteOut).length} Gemeinden, ${nPl} Ortsteile (${lost} ausserhalb), ${fs.statSync(path.join(OUT, kid + '.json')).size} B + ${fs.statSync(path.join(OUT, kid + '-orte.json')).size} B`);
  }
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(index) + '\n');
}
main().catch((e) => { console.error(e); process.exit(1); });
