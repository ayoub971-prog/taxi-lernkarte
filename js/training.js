// Trainings-Seite (Testseite): Orte, Strassen, Verbindungen und Hausnummern im Bezirk Horgen ueben.
// Eigener Lernstand (localStorage TRAIN_KEY), die Haupt-App wird nicht veraendert. Lernhilfe, kein Navi.
// Karte: Leaflet lokal (vendor/leaflet), OSM-Kacheln oder Luftbild swisstopo SWISSIMAGE (SAT_URL), nur was auf dem Bildschirm ist.
import { PLACES, TYP_ICON } from './places.js?v=22';
import { unpackHouses, distToChains, conStreetIds } from './horgen.js?v=22';
import { formatDistance } from './geo.js?v=22';
import { SAT_URL } from './map3d.js?v=22';
import * as T from './training-logic.js?v=22';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const body = document.body;
const st = T.readTrain(localStorage);
const save = () => T.writeTrain(localStorage, st);

const getJson = (url) => fetch(url).then((r) => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); });
const [data, gidx, geo, rawHouses] = await Promise.all([
  fetch('data/horgen.json?v=22').then((r) => r.json()),
  getJson('data/gem/index.json?v=22'),
  fetch('data/horgen-geo.json?v=22').then((r) => r.json()),
  fetch('data/horgen-hausnummern.json?v=22').then((r) => r.json()).catch(() => null),
]);
/** Gemeinde- und Ortschaftsgrenzen je Kanton: erst laden, wenn der Kanton im Bild oder gewaehlt ist (data/gem/<k>.json und <k>-orte.json). */
const G = { kt: {}, orte: {}, pend: {} };
const ktInfo = Object.fromEntries(gidx.kantone.map((k) => [k.id, k]));
function loadKt(id, orte = false) {
  const store = orte ? G.orte : G.kt, key = (orte ? 'o' : 'g') + id;
  if (store[id]) return Promise.resolve(store[id]);
  return (G.pend[key] ||= getJson(`data/gem/${id}${orte ? '-orte' : ''}.json?v=22`).then((d) => { store[id] = d; if (!orte) d.byId = Object.fromEntries(d.gemeinden.map((g) => [g.id, g])); return d; }).catch(() => { delete G.pend[key]; return null; }));
}
await loadKt('zh');   // Heimat (Bezirk Horgen), im Service Worker vorab gespeichert
if (T.KANTONE.includes(st.kanton) && st.kanton !== 'zh') await loadKt(st.kanton);   // zuletzt gewaehlter Kanton
if (st.gem) await loadKt(T.KANTONE.includes(st.kanton) ? st.kanton : 'zh', true);
const items = T.buildItems(data, PLACES, unpackHouses(rawHouses));
const gemName = items.set.gemName;
const regions = G.kt.zh.gemeinden.filter((g) => items.gemIds.includes(g.id)).map((g) => ({ ...g, gem: g.id }));   // die 9 Gemeinden des Bezirks Horgen (Ziele, Strassen, Hausnummern)
const gemById = (id) => Object.values(G.kt).map((k) => k.byId?.[id]).find(Boolean);
const gemNameAny = (id) => gemName[id] || gemById(id)?.name || id;
const ktOfGem = (id) => Object.values(G.kt).find((k) => k.byId?.[id])?.id || null;
const regionOf = Object.fromEntries(regions.map((r) => [r.gem, r]));
const chainsOf = (id) => geo.ketten?.[id] || [];
const COLORS = ['#e57373', '#64b5f6', '#81c784', '#ffb74d', '#ba68c8', '#4db6ac', '#f06292', '#a1887f', '#90a4ae'];

// ---------------------------------------------------------------- Karte
const map = L.map('tr-map', { zoomControl: true, attributionControl: true, maxZoom: 18, minZoom: 8, zoomSnap: 0.25, tap: true });
map.attributionControl.setPrefix(false);
map.attributionControl.addAttribution('Grenzen © OSM-Mitwirkende (ODbL) · Ortschaften © <a href="https://www.swisstopo.admin.ch/de/amtliches-verzeichnis-der-ortschaften-und-postleitzahlen" target="_blank" rel="noopener">swisstopo</a> (OGD)');
const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>-Mitwirkende' });
const sat = L.tileLayer(SAT_URL, { maxZoom: 19, crossOrigin: true, keepBuffer: 2, attribution: '© <a href="https://www.swisstopo.admin.ch/de/nutzungsbedingungen-kostenlose-geodaten-und-geodienste" target="_blank" rel="noopener">swisstopo</a>' });
const regionLayer = L.layerGroup().addTo(map);
const pointLayer = L.layerGroup().addTo(map);
const fxLayer = L.layerGroup().addTo(map);
const labelLayer = L.layerGroup().addTo(map);
const bboxBounds = (b) => L.latLngBounds([b[1], b[0]], [b[3], b[2]]);
const allBounds = regions.reduce((acc, r) => acc.extend(bboxBounds(r.bbox)), L.latLngBounds(bboxBounds(regions[0].bbox)));
let viewLevel = st.level, forceSat = false;

function setBase() {
  const useSat = forceSat || viewLevel === 'schwer' || st.sat;
  if (useSat) { if (map.hasLayer(osm)) map.removeLayer(osm); if (!map.hasLayer(sat)) sat.addTo(map); }
  else { if (map.hasLayer(sat)) map.removeLayer(sat); if (!map.hasLayer(osm)) osm.addTo(map); }
  const b = $('#tr-sat');
  b.setAttribute('aria-pressed', String(useSat));
  const locked = forceSat || viewLevel === 'schwer';
  b.disabled = locked;
  b.querySelector('b').textContent = useSat && !locked ? '🗺️' : '🛰️';
  b.querySelector('span').textContent = locked ? 'ohne Namen' : useSat ? 'Karte' : 'Luftbild';
}
$('#tr-sat').addEventListener('click', () => { st.sat = !st.sat; save(); setBase(); });

/**
 * Grenzen und Namen, in jeder Zoomstufe:
 *  - Kantonsgrenzen (ZH, SZ, SG, ZG): dicke rote Linie mit weisser Huelle, immer da.
 *  - Gemeindegrenzen: ab Zoom 9.5, weisse Huelle + dunkelblaue Linie (3 px). Je Kanton ein Pfad (einmal gebaut), Datei erst beim Bedarf geladen.
 *  - Gemeindenamen: Schwerpunkt des sichtbaren Teils, nach Zoomstufe ausgeduennt (Kantone → grosse Gemeinden → alle), ohne Ueberdeckung.
 *    Die 9 Gemeinden des Bezirks Horgen sind immer dabei, sobald sie im Bild sind.
 *  - Ortschaften: fein gestrichelt mit kleinerem Namen ab ORT_ZOOM; Ortsteile (OSM-Punkte) mit Namen ab PLACE_ZOOM.
 *  - Gewaehlte Gemeinde (hl): Grenze hervorgehoben, alle anderen abgedunkelt (dim).
 * opts: { level, hl, hlColor, dim, names (Gemeindenamen), ort (Ortschaftsgrenzen), ortNames, places (Ortsteile mit Namen) }
 */
const GEM_LINE = '#1a237e', HL_COLOR = '#ff6f00', KT_LINE = '#6a1b9a';
const DEF_OPTS = { level: 'leicht', hl: null, hlColor: HL_COLOR, dim: false, names: true, ort: true, ortNames: true, places: true };
let regionOpts = { ...DEF_OPTS };
let gemLabelBoxes = [];
const gemLabelLayer = L.layerGroup().addTo(map);
const baseLayer = L.layerGroup();   // Gemeinden aller geladenen Kantone (ab Zoom 8.5)
const ortLayer = L.layerGroup().addTo(map);
const cantonLayer = L.layerGroup().addTo(map);
const horgenIds = new Set(items.gemIds);
const baseOf = {};   // Kanton → {fills, casing, core}
const ll = (r) => r.map((ring) => ring.map(([lng, lat]) => [lat, lng]));
/** Kantonsgrenzen als Linien. Die Quelldaten (OSM) enthalten Ringe, die nicht wirklich geschlossen sind; beim Schliessen
 *  entstand eine gerade Sehne quer ueber den Zuerichsee (z. B. durch Horgen). Solche langen Schluss-Stuecke (> 5 km) weglassen. */
const kmBetween = (a, b) => Math.hypot((a[0] - b[0]) * 0.68, a[1] - b[1]) * 111;
function cantonParts(rings) {
  return rings.map((ring) => {
    const closed = ring.length > 2 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1];
    if (!closed) return ring;
    const c = kmBetween(ring[ring.length - 2], ring[ring.length - 1]);
    let inner = 0; for (let j = 1; j < ring.length - 1; j++) inner = Math.max(inner, kmBetween(ring[j], ring[j - 1]));
    // Schluss-Stueck ist eine kuenstliche Sehne, wenn es viel laenger ist als alle anderen Stuecke
    return c > 5 || (c > 3 && c > 2.5 * inner) ? ring.slice(0, -1) : ring;
  });
}
for (const k of gidx.kantone) {
  for (const part of cantonParts(k.grenze)) {
    L.polyline(ll([part])[0], { color: '#fff', weight: 11, opacity: 0.92, lineJoin: 'round', interactive: false }).addTo(cantonLayer);
    L.polyline(ll([part])[0], { color: KT_LINE, weight: 6, opacity: 1, lineJoin: 'round', interactive: false }).addTo(cantonLayer);
  }
}
function buildBase(kd) {
  if (baseOf[kd.id]) return false;
  const all = ll(kd.gemeinden.flatMap((g) => g.rings));
  const fills = [0, 1, 2, 3, 4, 5].map((c) => L.polygon(ll(kd.gemeinden.filter((g) => (g.c ?? 0) === c).flatMap((g) => g.rings)), { stroke: false, fillColor: COLORS[c % COLORS.length], fillOpacity: 0.18, interactive: false }));
  const casing = L.polygon(all, { color: '#fff', weight: 6, opacity: 0.92, fill: false, lineJoin: 'round', interactive: false });
  const core = L.polygon(all, { color: GEM_LINE, weight: 3, opacity: 1, fill: false, lineJoin: 'round', interactive: false });
  baseOf[kd.id] = { fills, casing, core };
  for (const l of [...fills, casing, core]) baseLayer.addLayer(l);
  return true;
}
function styleBase() {
  const { level } = regionOpts;
  for (const b of Object.values(baseOf)) {
    b.fills.forEach((f) => f.setStyle({ fillOpacity: level === 'leicht' ? (regionOpts.dim ? 0 : 0.18) : 0 }));
    b.core.setStyle({ weight: level === 'schwer' ? 2 : 3, color: level === 'schwer' ? '#283593' : GEM_LINE });
  }
}
function syncBase() {
  const want = map.getZoom() >= 8.5 && Object.keys(baseOf).length > 0;   // Grenzen ab 8.5, damit auch der grosse Kanton SG (eingepasst bei Zoom 9) seine Gemeindegrenzen zeigt
  if (want && !map.hasLayer(baseLayer)) { baseLayer.addTo(map); restack(); } else if (!want && map.hasLayer(baseLayer)) map.removeLayer(baseLayer);
}
/** Reihenfolge von hinten: Farbflaechen, Ortschaftsgrenzen, Gemeindegrenzen (+ hervorgehobene), dann Punkte und Namen. */
function restack() {
  ortPaths.slice().reverse().forEach((l) => l.bringToBack());
  for (const b of Object.values(baseOf)) b.fills.forEach((f) => f.bringToBack());
  for (const g of [pointLayer, fxLayer]) g.eachLayer((l) => l.bringToFront && l.bringToFront());
}
let ortPaths = [];
/** Ortschaften zeigen ab ORT_ZOOM; ist eine Gemeinde gewaehlt (Rest abgedunkelt), schon ab Zoom 10.5, damit man sie ganz sieht. */
const ortMinZoom = () => (regionOpts.hl && regionOpts.dim ? 10.5 : T.ORT_ZOOM);
function drawRegions(opts) {
  regionOpts = { ...DEF_OPTS, ...opts };
  const { hl, dim } = regionOpts;
  regionLayer.clearLayers();
  styleBase();
  const hg = hl && gemById(hl);
  if (dim && hg) {   // alle anderen Gemeinden abdunkeln: grosses Rechteck mit einem Loch (der gewaehlten Gemeinde)
    const world = [[46.2, 7.6], [46.2, 10.4], [48.2, 10.4], [48.2, 7.6]];
    L.polygon([world, ...ll(hg.rings)], { stroke: false, fillColor: '#000', fillOpacity: 0.42, interactive: false }).addTo(regionLayer);
  }
  if (hg) {
    L.polygon(ll(hg.rings), { color: '#fff', weight: 9, opacity: 0.92, fill: false, lineJoin: 'round', interactive: false }).addTo(regionLayer);
    L.polygon(ll(hg.rings), { color: regionOpts.hlColor, weight: 5, opacity: 1, fill: false, lineJoin: 'round', interactive: false }).addTo(regionLayer);
  }
  drawOrt(); drawGemLabels(); drawLabels(); ensureData();
}
/** Ortschaftsgrenzen (gestrichelt) der Gemeinden im Bild, nur ab ORT_ZOOM; bei gewaehlter Gemeinde nur deren Ortschaften. */
function drawOrt() {
  ortLayer.clearLayers(); ortPaths = [];
  if (!regionOpts.ort || map.getZoom() < ortMinZoom()) return;
  const b = map.getBounds(), view = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
  for (const od of Object.values(G.orte)) for (const [gid, list] of Object.entries(od.orte)) {
    if (regionOpts.hl && regionOpts.dim && gid !== regionOpts.hl) continue;
    const g = gemById(gid); if (!g || !T.bboxHit(g.bbox, view)) continue;
    for (const o of list) {
      if (!T.bboxHit(o.bbox, view)) continue;
      const lat = ll(o.rings);
      const halo = L.polygon(lat, { color: '#fff', weight: 5, opacity: 0.85, fill: false, dashArray: '8 7', interactive: false }).addTo(ortLayer);
      const line = L.polygon(lat, { color: '#bf360c', weight: 2.5, opacity: 1, fill: false, dashArray: '8 7', interactive: false }).addTo(ortLayer);
      ortPaths.push(halo, line);
    }
  }
  restack();
}
/** Nachladen, was im Bild ist: Gemeinden je Kanton (ab Zoom 9.5), Ortschaften und Ortsteile (ab ORT_ZOOM - 0.5). */
function ensureData() {
  const z = map.getZoom(), b = map.getBounds(), view = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
  for (const k of gidx.kantone) {
    if (!T.bboxHit(k.bbox, view)) continue;
    if (z >= 8.5) loadKt(k.id).then((d) => { if (d && buildBase(d)) { syncBase(); drawRegions(regionOpts); } });
    if (z >= ortMinZoom() - 0.5) loadKt(k.id, true).then((d) => { if (d && !d.shown) { d.shown = true; drawOrt(); drawGemLabels(); } });
  }
}
/** Namen neu setzen (nach jedem Verschieben, Zoomen, Drehen). */
function drawGemLabels() {
  gemLabelLayer.clearLayers(); gemLabelBoxes = [];
  const size = map.getSize();
  if (!size.x || !size.y) return;
  const z = map.getZoom(), b = map.getBounds(), view = [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()];
  const proj = (rings) => rings.map((ring) => ring.map(([lng, lat]) => { const p = map.latLngToContainerPoint([lat, lng]); return { x: p.x, y: p.y }; }));
  const o = regionOpts, hiddenQ = body.dataset.view === 'play' ? ($('#tr-q-text')?.textContent || '') : '';
  const its = [];
  if (o.names && z < 10.5) for (const k of gidx.kantone) if (T.bboxHit(k.bbox, view)) its.push({ id: 'k:' + k.id, text: k.name, rings: proj(k.grenze), prio: -1, size: { w: Math.round(k.name.length * 12 + 20), h: 34 }, cls: 'kt' });
  if (o.names && z >= 9.5) for (const kd of Object.values(G.kt)) {
    if (!T.bboxHit(kd.bbox || ktInfo[kd.id].bbox, view)) continue;
    for (const g of kd.gemeinden) {
      if (!T.bboxHit(g.bbox, view)) continue;
      const always = horgenIds.has(g.id) && kd.id === 'zh';
      if (!T.gemShown(z, g.km2, always) && g.id !== o.hl) continue;
      const text = z >= 13 ? g.name : g.short, sm = z < 11;   // weit weg: kleinere Schrift, damit auch die 9 Gemeinden von Horgen nebeneinander Platz haben
      its.push({ id: 'g:' + g.id, text, rings: proj(g.rings), prio: g.id === o.hl ? -2 : always ? 0 : 1, rank: -g.km2, size: T.gemLabelSize(text, sm ? 0.78 : 1), cls: 'gem' + (g.id === o.hl ? ' hl' : '') + (sm ? ' sm' : '') });
    }
  }
  if (o.ort && o.ortNames && z >= ortMinZoom()) for (const od of Object.values(G.orte)) for (const [gid, list] of Object.entries(od.orte)) {
    if (o.hl && o.dim && gid !== o.hl) continue;
    const g = gemById(gid); if (!g || !T.bboxHit(g.bbox, view)) continue;
    for (const r of list) {
      const t = r.short || r.name;
      if (!T.bboxHit(r.bbox, view) || t === g.name || t === g.short || (hiddenQ && T.revealsName(hiddenQ, t))) continue;
      its.push({ id: 'o:' + r.id, text: t, rings: proj(r.rings), prio: 2, rank: -r.km2, size: T.ortLabelSize(t), cls: 'ort' });
    }
  }
  const placed = T.placeRegionLabels(its, { w: size.x, h: size.y });
  const byId = new Map(its.map((x) => [x.id, x]));
  for (const pl of placed) {
    const it = byId.get(pl.id);
    gemLabelBoxes.push({ x: pl.x - pl.w / 2, y: pl.y - pl.h / 2, w: pl.w, h: pl.h });
    L.marker(map.containerPointToLatLng([pl.x, pl.y]), { interactive: false, keyboard: false, zIndexOffset: it.cls.startsWith('gem') || it.cls === 'kt' ? 600 : 500,
      icon: L.divIcon({ className: 'tr-lbl ' + it.cls, html: `<span>${esc(it.text)}</span>`, iconSize: [0, 0] }) }).addTo(gemLabelLayer);
  }
  // Ortsteile (OSM-Punkte): kleiner Punkt mit Namen, nur wo noch Platz ist
  if (o.places && z >= T.PLACE_ZOOM) {
    const names = new Set(its.map((x) => x.text));
    const pts = [];
    for (const od of Object.values(G.orte)) for (const [gid, arr] of Object.entries(od.plaetze || {})) {
      if (o.hl && o.dim && gid !== o.hl) continue;
      const g = gemById(gid); if (!g || !T.bboxHit(g.bbox, view)) continue;
      arr.forEach(([nm, lng, lat, t], i) => {
        if (lng < view[0] || lng > view[2] || lat < view[1] || lat > view[3] || names.has(nm) || nm === g.name || (hiddenQ && T.revealsName(hiddenQ, nm))) return;
        const c = map.latLngToContainerPoint([lat, lng]);
        pts.push({ id: gid + '#' + i, x: c.x, y: c.y, lat, lng, text: nm, prio: t });
      });
    }
    const pl2 = T.placeLabels(pts, [...gemLabelBoxes], { w: size.x, h: size.y }, 7);
    for (const pl of pl2) {
      const it = pts.find((p) => p.id === pl.id);
      gemLabelBoxes.push(pl.box);
      L.marker([it.lat, it.lng], { interactive: false, keyboard: false, zIndexOffset: 400,
        icon: L.divIcon({ className: 'tr-pl', iconSize: [0, 0], html: `<i></i><span style="left:${Math.round(pl.box.x - it.x)}px;top:${Math.round(pl.box.y - it.y)}px">${esc(it.text)}</span>` }) }).addTo(gemLabelLayer);
    }
  }
}

const typeColor = { Bahnhof: '#1565c0', Spital: '#c62828', Amt: '#455a64', Einkauf: '#2e7d32', Hafen: '#00838f', Ort: '#8e24aa', Platz: '#6d4c41' };
let shownPts = [];
function drawPoints(list, level, opts = {}) {
  pointLayer.clearLayers(); shownPts = list;
  for (const o of list) {
    const grey = level === 'schwer';
    const color = opts.colorOf ? opts.colorOf(o) : grey ? '#9e9e9e' : (typeColor[o.p.type] || '#5d4037');
    L.circleMarker([o.p.lat, o.p.lng], { radius: 9, color: '#fff', weight: 2.5, fillColor: color, fillOpacity: 0.95, interactive: false }).addTo(pointLayer);
  }
}
function snap(e) {
  const pts = shownPts.map((o) => { const c = map.latLngToContainerPoint([o.p.lat, o.p.lng]); return { key: o.key, o, x: c.x, y: c.y }; });
  return T.snapTap(pts, e.containerPoint.x, e.containerPoint.y);
}
const ring = (latlng, color, r = 22) => L.circleMarker(latlng, { radius: r, color, weight: 5, fill: false, interactive: false }).addTo(fxLayer);
const drawStreet = (id, color, weight = 7, opacity = 0.85) => chainsOf(id).forEach((c) => L.polyline(c, { color, weight, opacity, interactive: false }).addTo(fxLayer));
const streetBounds = (id) => L.latLngBounds(chainsOf(id).flat());
function fitTo(b, maxZoom = 16) {
  map.invalidateSize({ pan: false });
  map.fitBounds(b, { padding: [30, 30], maxZoom, animate: false });
  lastFit = { b, maxZoom };
}
let lastFit = null;

// ---------------------------------------------------------------- Namen der Ziele (ein- und ausblendbar)
// labelItems = null: keine Namen (waehrend einer Frage). Sonst [{lat, lng, text, prio, cls, force}].
// Die Beschriftungen werden bei jedem Verschieben und Zoomen neu platziert, ohne sich zu ueberdecken.
let labelItems = null;
function drawLabels() {
  labelLayer.clearLayers();
  const hint = $('#tr-q-sub');
  if (!labelItems) { if (body.dataset.view === 'start') hint.textContent = ''; return; }
  const size = map.getSize();
  const px = (lat, lng) => map.latLngToContainerPoint([lat, lng]);
  const obstacles = [];
  for (const b of gemLabelBoxes) obstacles.push(b);
  const pts = labelItems.map((it, i) => { const c = px(it.lat, it.lng); return { ...it, id: it.id ?? 'l' + i, x: c.x, y: c.y }; });
  const placed = T.placeLabels(pts, obstacles, { w: size.x, h: size.y });
  for (const pl of placed) {
    const it = pts.find((p) => p.id === pl.id);
    L.marker([it.lat, it.lng], { interactive: false, keyboard: false, zIndexOffset: it.cls === 'ask' ? 2000 : 1000,
      icon: L.divIcon({ className: 'tr-nmi', iconSize: [0, 0], html: `<span class="nm ${it.cls || ''}" style="left:${Math.round(pl.box.x - it.x)}px;top:${Math.round(pl.box.y - it.y)}px">${esc(it.text)}</span>` }) }).addTo(labelLayer);
  }
  if (body.dataset.view === 'start') {
    const inView = pts.filter((p) => p.x >= 0 && p.y >= 0 && p.x <= size.x && p.y <= size.y).length;
    hint.textContent = placed.length < inView
      ? `${placed.length} von ${inView} Namen im Bild sichtbar. Zoome hinein, dann erscheinen alle. Tippe auf einen Punkt für Details. Beim Üben sind die Namen weg.`
      : 'Alle Namen sichtbar. Tippe auf einen Punkt für Details. Beim Üben sind die Namen weg.';
  }
}
function setLabels(list) { labelItems = list; drawLabels(); }
map.on('moveend zoomend resize', () => { syncBase(); drawOrt(); drawGemLabels(); drawLabels(); ensureData(); });
/** Bei den Namen der Antwort (gefragt/falsch getippt) steht die Gemeinde dabei, ausser der Name enthaelt sie schon. */
const withGem = (o) => { const n = T.shortName(o.p.name), g = gemName[o.gem]; return g && !n.toLowerCase().includes(g.split(' ')[0].toLowerCase()) ? `${n} · ${g}` : n; };
const orteLabels = (list, cls = '') => list.map((o) => ({ id: o.key, lat: o.p.lat, lng: o.p.lng, text: cls === 'ask' || cls === 'wrong' ? withGem(o) : T.shortName(o.p.name), prio: T.TYPE_PRIO[o.p.type] ?? 6, cls }));

// ---------------------------------------------------------------- Uebersicht
function setPressed(sel, attr, val) { document.querySelectorAll(`${sel} button`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[attr] === val))); }
const LEVEL_TEXT = {
  leicht: 'Leicht: Karte mit Strassennamen, Gemeinden farbig mit Grenze und Namen, Ortschaften gestrichelt.',
  mittel: 'Mittel: Luftbild ohne Beschriftung, Gemeindegrenzen mit Namen, Ortschaften gestrichelt.',
  schwer: 'Schwer: Luftbild ohne Beschriftung, nur dünne Gemeindegrenzen mit Namen, Punkte grau.',
};
/** Gewaehlter Kanton und Gemeinde (null = alle). Unbekannte Ids (z. B. aus einem alten Stand) zaehlen als «alle». */
const selKt = () => (T.KANTONE.includes(st.kanton) ? st.kanton : 'zh');
const ktGems = (k = selKt()) => G.kt[k]?.gemeinden || [];
const selGem = () => (st.gem && ktGems().some((g) => g.id === st.gem) ? st.gem : null);
const ktName = (k) => ktInfo[k]?.name || k;
/** Was wird geuebt? Ziele (Orte, Strassen, Hausnummern) gibt es nur im Bezirk Horgen. Sonst, oder wenn das Thema «Gemeinden & Ortschaften» ist, die Flaechen. */
function scope(gem = selGem()) {
  const k = selKt(), noZiele = k !== 'zh' && !gem;
  if (st.theme !== 'gebiete' && !noZiele) { const l = T.themeItems(items, st.theme, gem); if (l.length) return { kind: 'ziele', list: l }; }
  return { kind: 'gebiete', auto: st.theme !== 'gebiete', list: T.areaScope(k, ktGems(k), G.orte[k]?.orte, gem) };
}
/** Fortschritt in einer Gemeinde (null = ganzer Kanton): {n, sicher, p, kind}. */
function gemShare(gem, k = selKt()) {
  let keys;
  if (st.theme === 'gebiete' || k !== 'zh') keys = (G.kt[k] ? T.areaScope(k, ktGems(k), G.orte[k]?.orte, gem) : []).map((i) => i.key);
  else { keys = T.themeItems(items, st.theme, gem).map((i) => i.key); if (!keys.length && gem) keys = T.areaScope(k, ktGems(k), G.orte[k]?.orte, gem).map((i) => i.key); }
  const sicher = keys.filter((x) => T.isSicher(st.rep, x)).length;
  return { n: keys.length, sicher, p: keys.length ? sicher / keys.length : 0 };
}
function renderStart() {
  const now = Date.now();
  const orteKeys = items.orte.map((i) => i.key);
  const n = orteKeys.filter((k) => T.isSicher(st.rep, k)).length;
  $('#tr-sicher').textContent = n; $('#tr-total').textContent = orteKeys.length;
  $('#tr-barfill').style.width = `${Math.round(100 * n / Math.max(1, orteKeys.length))}%`;
  const cnt = (l) => `${l.filter((i) => T.isSicher(st.rep, i.key)).length}/${l.length}`;
  const ar = T.areaScope('zh', ktGems('zh'), G.orte.zh?.orte, null);
  $('#tr-more').textContent = `Strassen ${cnt(items.strassen)} · Verbindungen ${cnt(items.con)} · Hausnummern ${cnt(items.haus)} sicher` + (ar.length ? ` · Gemeinden ZH ${cnt(ar)}` : '');
  setPressed('#tr-theme', 'theme', st.theme); setPressed('#tr-level', 'level', st.level);
  $('#tr-level-text').textContent = LEVEL_TEXT[st.level];
  const gem = selGem(), sc = scope(gem), list = sc.list;
  const due = list.filter((i) => T.isDue(st.rep, i.key, now)).length;
  const fresh = list.filter((i) => !st.rep[i.key]).length;
  const go = $('#tr-go'); go.disabled = !list.length;
  const where = gem ? gemNameAny(gem) : ktName(selKt());
  const what = sc.kind === 'gebiete' ? (gem && list[0]?.level === 'ort' ? 'Ortschaften' : 'Gemeinden') : '';
  $('#tr-go-sub').textContent = list.length ? `${Math.min(T.SESSION_N, list.length)} Fragen · ${due} fällig · ${fresh} neu · ${what ? what + ' ' : ''}${where}` : (G.kt[selKt()] ? 'Hier gibt es dafür nichts zu üben.' : 'Lädt …');
  $('#tr-gemsel-name').textContent = gem ? `${gemNameAny(gem)} (${selKt().toUpperCase()})` : `Alle Gemeinden · ${ktName(selKt())}`;
  const cur = gemShare(gem);
  $('#tr-gemsel-sub').textContent = cur.n ? `${cur.sicher} von ${cur.n} sicher${sc.kind === 'gebiete' ? (sc.auto ? ' · Grenzen und Ortschaften (keine Ziele erfasst)' : '') : ''}` : 'Grenzen und Namen ansehen';
  renderKt(); if (!$('#tr-gems').hidden) renderGemList();
}
/** Kanton wählen (4 grosse Knöpfe). */
function renderKt() {
  const box = $('#tr-kt'); if (box.childElementCount !== gidx.kantone.length) { box.textContent = ''; for (const k of gidx.kantone) { const b = document.createElement('button'); b.type = 'button'; b.dataset.kt = k.id; b.textContent = k.name; box.append(b); } }
  box.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kt === selKt())));
}
/** Liste: «Alle Gemeinden» + die Gemeinden des Kantons (mit Suchfeld); Fortschritt je Gemeinde. */
function renderGemList() {
  const k = selKt(), q = $('#tr-gemfilter').value.trim().toLowerCase(), ul = $('#tr-gems'); ul.textContent = '';
  const gem = selGem();
  if (!G.kt[k]) { ul.innerHTML = '<li class="load">Lädt …</li>'; return; }
  const row = (id, name, sh, sub, klass) => {
    const li = document.createElement('li');
    const b = document.createElement('button'); b.type = 'button'; b.dataset.gem = id; b.className = klass || '';
    b.setAttribute('aria-pressed', String((gem || '') === id));
    b.innerHTML = `<span class="top"><span class="amp ${sh.n ? T.ampel(sh.p) : 'grau'}" aria-hidden="true"></span><span class="nm">${esc(name)}</span></span><span class="ct">${esc(sub)}</span>`;
    b.setAttribute('aria-label', `${name}: ${sub}`);
    li.append(b); ul.append(li);
  };
  const cs = (sh) => (sh.n ? `${sh.sicher} von ${sh.n} sicher` : 'Grenzen ansehen');
  if (!q) row('', `Alle Gemeinden · ${ktName(k)}`, gemShare(null), cs(gemShare(null)), 'all');
  for (const g of ktGems(k)) {
    if (q && !g.name.toLowerCase().includes(q) && !(g.bezirk || '').toLowerCase().includes(q)) continue;
    const sh = gemShare(g.id), no = (G.orte[k]?.orte[g.id] || []).length;
    row(g.id, g.name, sh, (horgenIds.has(g.id) && k === 'zh' ? '' : '') + cs(sh) + (no >= 2 ? ` · ${no} Ortschaften` : ''));
  }
  if (!ul.childElementCount) ul.innerHTML = '<li class="load">Keine Gemeinde gefunden.</li>';
}
$('#tr-theme').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; st.theme = b.dataset.theme; save(); renderStart(); });
$('#tr-level').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; st.level = b.dataset.level; body.dataset.level = st.level; save(); renderStart(); });
$('#tr-go').addEventListener('click', async () => { await Promise.all([loadKt(selKt()), loadKt(selKt(), true)]); startSession(selGem()); });
/** Kanton waehlen: laden, Karte auf den Kanton, Gemeinde-Wahl zuruecksetzen. */
async function selectKanton(k) {
  if (!T.KANTONE.includes(k)) return;
  st.kanton = k; st.gem = null; save();
  renderStart(); drawStartMap();
  await Promise.all([loadKt(k), loadKt(k, true)]);
  renderStart(); drawStartMap();
}
/** Gemeinde waehlen (oder «Alle»): speichern, Liste zuklappen, Karte auf die Gemeinde zoomen, andere abdunkeln. */
async function selectGem(id, k = null) {
  if (k && k !== selKt()) { st.kanton = k; }
  await Promise.all([loadKt(selKt()), loadKt(selKt(), true)]);
  st.gem = id && ktGems().some((g) => g.id === id) ? id : null; save();
  $('#tr-gems').hidden = true; $('#tr-gemsel').setAttribute('aria-expanded', 'false'); $('#tr-gempick').hidden = true;
  renderStart(); drawStartMap(); window.scrollTo(0, 0);
}
$('#tr-gemsel').addEventListener('click', async () => {
  const open = $('#tr-gempick').hidden; $('#tr-gempick').hidden = !open; $('#tr-gems').hidden = !open; $('#tr-gemsel').setAttribute('aria-expanded', String(open));
  if (open) { await Promise.all([loadKt(selKt()), loadKt(selKt(), true)]); renderStart(); $('#tr-gempick').scrollIntoView({ block: 'nearest' }); }
});
$('#tr-kt').addEventListener('click', (e) => { const b = e.target.closest('button[data-kt]'); if (b) selectKanton(b.dataset.kt); });
$('#tr-gemfilter').addEventListener('input', renderGemList);
$('#tr-gems').addEventListener('click', (e) => { const b = e.target.closest('button[data-gem]'); if (b) selectGem(b.dataset.gem); });
// Karte gross: Panel ausblenden, damit die Namen Platz haben
$('#tr-big').addEventListener('click', () => {
  const on = body.dataset.big !== '1'; body.dataset.big = on ? '1' : '0';
  $('#tr-big').setAttribute('aria-pressed', String(on)); $('#tr-big').querySelector('span').textContent = on ? 'Menü' : 'Gross';
  setTimeout(() => { map.invalidateSize({ pan: false }); drawLabels(); }, 50);
});
$('#tr-home').addEventListener('click', () => showStart());
$('#tr-exit').addEventListener('click', () => showStart());

/* Fokus-Modus waehrend einer laufenden Uebungsrunde: Kopfzeile und Karten-Knoepfe (Luftbild, Ganze Gegend, Zoom)
   sind ausgeblendet, nur der kleine Knopf «✕ Ende» liegt auf der Karte. Frage und Antworten bleiben.
   Optional Vollbild (Android Chrome); auf iPad/iPhone Safari gibt es das fuer Seiten nicht -> stiller Fallback. */
let fokusFs = false;
function setFokus(on) {
  body.dataset.fokus = on ? '1' : '0';
  $('#tr-exit').hidden = !on;
  if (on) {
    const el = document.documentElement;
    if (!document.fullscreenElement && typeof el.requestFullscreen === 'function' && matchMedia('(pointer: coarse)').matches && /Android/i.test(navigator.userAgent)) {
      try { const p = el.requestFullscreen({ navigationUI: 'hide' }); if (p && p.then) p.then(() => { fokusFs = true; }, () => {}); } catch { /* kein Vollbild */ }
    }
  } else if (fokusFs && document.fullscreenElement && typeof document.exitFullscreen === 'function') {
    fokusFs = false; try { const p = document.exitFullscreen(); if (p && p.catch) p.catch(() => {}); } catch { /* */ }
  }
  setTimeout(() => { map.invalidateSize({ pan: false }); drawLabels(); }, 60);
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) fokusFs = false; });
$('#tr-fit').addEventListener('click', () => fitTo(sess?.bounds || allBounds));

function setView(v) {
  body.dataset.view = v;
  $('#tr-start').hidden = v !== 'start';
  $('#tr-home').hidden = v === 'start';
  $('#tr-back').hidden = v !== 'start';
  $('#tr-count').hidden = v !== 'play';
  $('#tr-big').hidden = v !== 'start';
  if (v !== 'start') body.dataset.big = '0';
  if (v === 'start') $('#tr-ans').innerHTML = '';
  map.invalidateSize({ pan: false });
}
/** Startbildschirm = Lernkarte: oben die Karte mit allen Zielen und ihren Namen (immer «leicht»), darunter Fortschritt und Auswahl. */
function showStart() {
  sess = null; cur = null; setView('start'); setFokus(false); renderStart();
  viewLevel = 'leicht'; forceSat = false; setBase();
  map.closePopup(); fxLayer.clearLayers();
  drawStartMap();
}
/** Karte der Uebersicht: Grenzen und Namen der Gemeinden; im Bezirk Horgen zusaetzlich die Ziele mit Namen. Bei gewaehlter Gemeinde gezoomt, Rest abgedunkelt. */
function drawStartMap() {
  const k = selKt(), gem = selGem(), g = gem && gemById(gem);
  map.closePopup(); fxLayer.clearLayers();
  drawRegions({ level: 'leicht', hl: gem, dim: !!gem });
  const col = (o) => (T.isSicher(st.rep, o.key) ? '#2e7d32' : st.rep[o.key] ? '#f9a825' : (typeColor[o.p.type] || '#5d4037'));
  const pool = k !== 'zh' ? [] : gem ? items.orte.filter((o) => o.gem === gem) : items.orte;
  drawPoints(pool, 'leicht', { colorOf: col });
  $('#tr-q-text').innerHTML = g ? `🗺️ ${esc(g.name)}${pool.length ? ': Ziele mit Namen' : ': Grenzen und Ortschaften'}` : k === 'zh' ? '🗺️ Alle Ziele mit Namen' : `🗺️ Kanton ${esc(ktName(k))}: Gemeinden`;
  $('#tr-q-sub').textContent = '';
  fitTo(g ? bboxBounds(g.bbox) : k === 'zh' ? allBounds : bboxBounds(ktInfo[k].bbox));
  setLabels(pool.length ? orteLabels(pool) : null);
  onMapTap = (e) => {
    const hit = snap(e);
    if (!hit) { // Tipp in eine Gemeinde = diese Gemeinde waehlen; in der gewaehlten Gemeinde: Name von Gemeinde und Ortschaft
      for (const kd of Object.values(G.kt)) {
        const a = T.areaAt(kd.gemeinden, e.latlng.lng, e.latlng.lat); if (!a) continue;
        if (a.id !== selGem()) return selectGem(a.id, kd.id);
        const o = T.areaAt(G.orte[kd.id]?.orte[a.id] || [], e.latlng.lng, e.latlng.lat);
        L.popup({ className: 'tr-pop', autoPanPadding: [40, 40] }).setLatLng(e.latlng).setContent(`<div class="tr-pop"><b>${esc(a.name)}</b>${o ? `<br>Ortschaft ${esc(o.name)}` : ''}<br><small>${esc(a.bezirk || '')} · ${esc(ktName(kd.id))}</small></div>`).openOn(map);
        return;
      }
      return;
    }
    const o = hit.o, b = T.boxOf(st.rep, o.key);
    L.popup({ className: 'tr-pop', autoPanPadding: [40, 40] }).setLatLng([o.p.lat, o.p.lng])
      .setContent(`<div class="tr-pop"><b>${esc(o.p.name)}</b><br>${TYP_ICON[o.p.type] || '📍'} ${esc(o.p.type)} · Gemeinde ${esc(gemName[o.gem])}<br><small>${b < 0 ? 'Noch nicht geübt' : T.isSicher(st.rep, o.key) ? 'Sicher (Stufe ' + b + ')' : 'Stufe ' + b}</small></div>`)
      .openOn(map);
  };
}
const showKarte = showStart;

// ---------------------------------------------------------------- Ueben
let sess = null, cur = null, onMapTap = null;
map.on('click', (e) => onMapTap && onMapTap(e));

function startSession(gem, keys = null, force = null) {
  const sc = scope(gem), list = sc.list;
  const byKey = Object.fromEntries([...items.all, ...list].map((i) => [i.key, i]));
  const queue = (keys || T.pickQueue(list.map((i) => i.key), st.rep, T.SESSION_N)).map((k) => byKey[k]).filter(Boolean);
  if (!queue.length) return;
  const g = gem && gemById(gem), k = selKt();
  const bounds = g ? bboxBounds(sc.kind === 'gebiete' && list[0]?.level === 'gem' ? T.bboxUnion(list.map((x) => x.bbox)) : g.bbox) : sc.kind === 'ziele' ? allBounds : bboxBounds(ktInfo[k].bbox);
  sess = { gem, queue, force, i: 0, right: 0, wrong: [], kind: sc.kind, kanton: k, bounds };
  viewLevel = st.level;
  setView('play'); setFokus(true); setBase();
  ask();
}

function ask() {
  map.closePopup(); fxLayer.clearLayers(); pointLayer.clearLayers(); shownPts = []; lastFit = null; setLabels(null);
  const it = sess.queue[sess.i];
  cur = { it, type: sess.force?.[it.key] || (it.kind === 'ort' ? T.ortType(it, st.rep) : it.kind === 'gebiet' ? T.areaType(it, st.rep) : it.kind), done: false };
  $('#tr-count').textContent = `${sess.i + 1}/${sess.queue.length}`;
  const lv = viewLevel;
  forceSat = T.needsSat(lv, cur.type); setBase();
  const q = $('#tr-q-text'), sub = $('#tr-q-sub'), ans = $('#tr-ans');
  ans.innerHTML = ''; onMapTap = null;
  const tapHint = (t) => { ans.innerHTML = `<p class="tr-tap">👆 ${t}</p>`; };
  if (cur.type === 'wo') {
    q.innerHTML = `Wo liegt <b>${esc(it.p.name)}</b>?`; sub.textContent = '';
    drawPoints(sess.gem ? items.orte.filter((o) => o.gem === sess.gem) : items.orte, lv);
    fitTo(sess.bounds); tapHint('Tippe auf den richtigen Punkt.');
    onMapTap = (e) => { const h = snap(e); answerWo(h ? h.o : null, e.latlng); };
  } else if (cur.type === 'welcher') {
    q.innerHTML = 'Welcher Ort ist <b>markiert</b>?'; sub.textContent = '';
    ring([it.p.lat, it.p.lng], '#d50000', 18);
    L.circleMarker([it.p.lat, it.p.lng], { radius: 9, color: '#fff', weight: 3, fillColor: '#d50000', fillOpacity: 1, interactive: false }).addTo(fxLayer);
    map.invalidateSize(); map.setView([it.p.lat, it.p.lng], 14, { animate: false });
    options(T.ortOptions(items.orte, it), (o) => o.right, () => `Das ist ${it.p.name}.`);
  } else if (cur.type === 'gemeinde') {
    q.innerHTML = `In welcher Gemeinde liegt <b>${esc(it.p.name)}</b>?`; sub.textContent = '';
    L.circleMarker([it.p.lat, it.p.lng], { radius: 9, color: '#fff', weight: 3, fillColor: '#d50000', fillOpacity: 1, interactive: false }).addTo(fxLayer);
    ring([it.p.lat, it.p.lng], '#d50000', 18);
    fitTo(allBounds);
    options(T.gemChoices(data, it.gem), (o) => o.right, () => `${it.p.name} liegt in ${gemName[it.gem]}.`, () => {
      drawRegions({ level: lv, hl: it.gem, hlColor: '#2e7d32', dim: false }); showPoint(it, '#2e7d32');   // Antwort: jetzt Gemeindenamen und richtige Gemeinde in Gruen
    });
  } else if (/^(tap|which)[GO]$/.test(cur.type)) {
    askArea(it, lv, q, sub, tapHint);
  } else if (cur.type === 'str') {
    q.innerHTML = esc(it.text).replace(/(Zeig mir (?:die|den|der) )(.+)/, '$1<b>$2</b>'); sub.textContent = '';
    fitTo(gemFocus(it.gem)); tapHint('Tippe auf die Strasse.');
    onMapTap = (e) => answerStr(e.latlng);
  } else if (cur.type === 'con') {
    q.innerHTML = `Von <b>${esc(it.c.von)}</b> nach <b>${esc(it.c.nach)}</b>: über welche Strasse?`; sub.textContent = '';
    const gs = it.c.gems.map((g) => regionOf[g]).filter(Boolean);
    fitTo(gs.length ? gs.reduce((b, r) => b.extend(bboxBounds(r.bbox)), L.latLngBounds(bboxBounds(gs[0].bbox))) : allBounds);
    options(T.conChoices(data, it.c), (o) => o.right, () => `Richtig ist: ${it.c.antwort.join(' oder ')}.${it.c.note ? ' ' + it.c.note : ''}`, () => {
      conStreetIds(data, it.c).forEach((id) => drawStreet(id, '#1565c0'));
    });
  } else if (cur.type === 'haus') {
    q.innerHTML = `Wo liegt <b>${esc(it.s.name)} ${esc(it.h.n)}</b>, ${esc(gemName[it.gem])}?`; sub.textContent = '';
    if (lv === 'schwer') { fitTo(gemFocus(it.gem)); tapHint('Tippe auf die Stelle. Zoomen hilft.'); }
    else { drawStreet(it.s.id, '#1e88e5', 6, 0.8); fitTo(streetBounds(it.s.id), 17); tapHint('Die blaue Linie ist die Strasse. Tippe auf die Hausnummer.'); }
    onMapTap = (e) => answerHaus(e.latlng);
  }
  // Grenzen und Gemeindenamen bleiben beim Ueben sichtbar. Ausnahme: bei «In welcher Gemeinde …?» fehlen die Namen bis zur Antwort.
  // Ist eine Gemeinde gewaehlt, wird sie hervorgehoben und der Rest abgedunkelt (ausser bei der Gemeinde-Frage, das wuerde die Antwort verraten).
  const gemQ = cur.type === 'gemeinde', areaQ = /^(tap|which)[GO]$/.test(cur.type);
  if (areaQ) drawRegions(areaOpts(it, lv, false));
  else drawRegions({ level: lv, hl: gemQ ? null : sess.gem, dim: !gemQ && !!sess.gem, names: !gemQ, ort: !gemQ && lv !== 'schwer', ortNames: !gemQ, places: !gemQ && lv !== 'schwer' });
  refit();
}
/** Nach dem Aufbau (Frage- und Antwortfeld haben jetzt ihre Hoehe): Karte nochmals genau einpassen. */
function refit(again = false) {
  const run = () => {
    if (!cur || (cur.done && !again)) return;
    map.invalidateSize({ pan: false });
    if (lastFit) map.fitBounds(lastFit.b, { padding: [30, 30], maxZoom: lastFit.maxZoom, animate: false });
    else if (cur.type === 'welcher') map.setView([cur.it.p.lat, cur.it.p.lng], 14, { animate: false });
  };
  if (again) run(); else requestAnimationFrame(run);
}
/** Ausschnitt einer Gemeinde ohne Verrat: die Ziele der Gemeinde (nicht die gefragte Strasse), sonst die Gemeindegrenze. */
function gemFocus(gem) {
  const pts = items.orte.filter((o) => o.gem === gem).map((o) => [o.p.lat, o.p.lng]);
  if (pts.length >= 2) return L.latLngBounds(pts).pad(0.35);
  return regionOf[gem] ? bboxBounds(regionOf[gem].bbox) : allBounds;
}
function showPoint(it, color) { L.circleMarker([it.p.lat, it.p.lng], { radius: 10, color: '#fff', weight: 3, fillColor: color, fillOpacity: 1, interactive: false }).addTo(fxLayer); }

function options(opts, isRight, explain, after) {
  const ans = $('#tr-ans');
  const box = document.createElement('div'); box.className = 'tr-opts';
  for (const o of opts) {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = o.label; b.dataset.id = o.id;
    b.addEventListener('click', () => {
      if (cur.done) return;
      const ok = isRight(o);
      box.querySelectorAll('button').forEach((x) => { const oo = opts.find((y) => y.id === x.dataset.id); if (isRight(oo)) x.classList.add('right'); else if (x === b) x.classList.add('wrong'); x.disabled = true; });
      after && after();
      finish(ok, ok ? 'Richtig!' : 'Leider falsch.', explain(o));
    });
    box.append(b);
  }
  ans.append(box);
}
/** Karte bei Flaechen-Fragen: Grenzen sichtbar, die Namen (Antwort) weg; bei Ortschafts-Fragen bleibt die Gemeinde hervorgehoben. reveal = nach der Antwort. */
function areaOpts(it, lv, reveal) {
  const isO = it.level === 'ort';
  return { level: lv, hl: isO ? it.gem : (reveal ? it.gem : null), hlColor: isO ? HL_COLOR : '#2e7d32', dim: isO, names: isO || reveal, ort: isO, ortNames: reveal, places: reveal };
}
const areaPool = (it) => (it.level === 'ort' ? (G.orte[it.kanton]?.orte[it.gem] || []) : ktGems(it.kanton));
const areaItems = (it) => T.areaScope(it.kanton, ktGems(it.kanton), G.orte[it.kanton]?.orte, it.level === 'ort' ? it.gem : null);
const areaPoly = (a, color, op = 0.4) => L.polygon(ll(a.rings), { color, weight: 4, opacity: 1, fillColor: color, fillOpacity: op, interactive: false }).addTo(fxLayer);
function askArea(it, lv, q, sub, tapHint) {
  const isO = it.level === 'ort', tap = cur.type.startsWith('tap');
  sub.textContent = '';
  const g = gemById(it.gem), self = areaPool(it).find((a) => a.id === it.id) || it;
  if (tap) {
    q.innerHTML = `Tippe auf ${isO ? 'die Ortschaft' : 'die Gemeinde'} <b>${esc(it.name)}</b>`;
    fitTo(isO ? bboxBounds(g.bbox) : sess.gem ? bboxBounds(T.bboxUnion(sess.queue.map((x) => x.bbox))) : sess.bounds);
    tapHint(isO ? `Tippe auf die richtige Ortschaft in ${esc(g.name)}.` : 'Tippe auf die richtige Gemeinde.');
    onMapTap = (e) => answerArea(e.latlng);
  } else {
    q.innerHTML = `Welche ${isO ? 'Ortschaft' : 'Gemeinde'} ist <b>markiert</b>?`;
    areaPoly(self, '#ff6f00', 0.45);
    const bb = bboxBounds(self.bbox); fitTo(bb.pad(isO ? 0.5 : 0.9), 15);
    options(T.areaChoices(it, areaItems(it)), (o) => o.right, () => `Das ist ${it.name}${isO ? ', Gemeinde ' + g.name : ''}.`, () => revealArea(it, lv, '#2e7d32'));
  }
}
function revealArea(it, lv, color) {
  if (cur.type.startsWith('which')) fxLayer.clearLayers();
  const self = areaPool(it).find((a) => a.id === it.id) || it;
  areaPoly(self, color, 0.4);
  drawRegions(areaOpts(it, viewLevel, true));
}
function answerArea(latlng) {
  if (cur.done) return;
  const it = cur.it, hit = T.areaAt(areaPool(it), latlng.lng, latlng.lat), ok = hit?.id === it.id;
  if (!ok && hit) areaPoly(hit, '#c62828', 0.3);
  revealArea(it, viewLevel, '#2e7d32');
  finish(ok, ok ? 'Richtig!' : 'Leider falsch.', ok ? `Das ist ${it.name}.` : hit ? `Du hast ${hit.name} getippt. Grün = ${it.name}.` : `Dort ist keine Fläche. Grün = ${it.name}.`);
}
function answerWo(hit, latlng) {
  if (cur.done) return;
  const it = cur.it, ok = !!hit && hit.key === it.key;
  ring([it.p.lat, it.p.lng], '#2e7d32', 22);
  if (ok) return finish(true, 'Richtig!', `${it.p.name}, ${gemName[it.gem]}.`);
  cur.wrongOrt = hit || null;
  const at = hit ? { lat: hit.p.lat, lng: hit.p.lng } : latlng;
  ring([at.lat, at.lng], '#c62828', 18);
  L.polyline([[at.lat, at.lng], [it.p.lat, it.p.lng]], { color: '#c62828', weight: 3, dashArray: '6 6', interactive: false }).addTo(fxLayer);
  const d = T.dist(at, it.p);
  fitTo(L.latLngBounds([[at.lat, at.lng], [it.p.lat, it.p.lng]]).pad(0.3), 16);
  finish(false, `${formatDistance(d)} daneben`, hit ? `Du hast ${hit.p.name} getippt. Grün = ${it.p.name}.` : `Grün = ${it.p.name}.`);
}
function answerStr(latlng) {
  if (cur.done) return;
  const it = cur.it, d = distToChains(latlng.lat, latlng.lng, chainsOf(it.s.id)), ok = d <= T.HIT.str;
  drawStreet(it.s.id, ok ? '#2e7d32' : '#1565c0');
  ring([latlng.lat, latlng.lng], ok ? '#2e7d32' : '#c62828', 16);
  if (!ok) fitTo(streetBounds(it.s.id).extend(latlng).pad(0.15), 16);
  finish(ok, ok ? 'Richtig!' : `${formatDistance(d)} daneben`, ok ? `Das ist ${it.s.name}.` : `Blau = ${it.s.name}.`);
}
function answerHaus(latlng) {
  if (cur.done) return;
  const it = cur.it, h = { lat: it.h.la, lng: it.h.lo }, d = T.dist(latlng, h), ok = d <= T.HIT.haus;
  drawStreet(it.s.id, '#1565c0', 5, 0.45);
  ring([h.lat, h.lng], '#2e7d32', 18);
  if (!ok) { ring([latlng.lat, latlng.lng], '#c62828', 16); fitTo(L.latLngBounds([[h.lat, h.lng], [latlng.lat, latlng.lng]]).pad(0.3), 17); }
  finish(ok, ok ? `Richtig! (${formatDistance(d)})` : `${formatDistance(d)} daneben`, `Grün = ${it.s.name} ${it.h.n}. Nummern auf dieser Strasse: ${it.range}.`);
}

function finish(ok, title, text) {
  cur.done = true; onMapTap = null;
  // Nach der Antwort: wieder die gewohnte Karte mit Namen (ausser bei Schwer), damit man die Umgebung lernt.
  if (forceSat && viewLevel !== 'schwer') { forceSat = false; setBase(); }
  const e = T.record(st.rep, cur.it.key, ok); save();
  if (ok) sess.right++; else sess.wrong.push(cur.it);
  if (!ok && navigator.vibrate) try { navigator.vibrate(120); } catch { /* */ }
  const next = `Nächste Wiederholung ${T.whenText(e.due - Date.now())}.`;
  const ans = $('#tr-ans');
  ans.querySelector('.tr-tap')?.remove();
  const fb = document.createElement('div'); fb.className = `tr-fb ${ok ? 'ok' : 'bad'}`;
  const gn = cur.it.gem && cur.it.kind !== 'con' && cur.it.level !== 'gem' ? gemNameAny(cur.it.gem) : null;
  const gemText = gn && !text.includes(gn) ? ` Gemeinde: ${gn}.` : '';   // «Bei Namen immer die Gemeinde zeigen»
  fb.innerHTML = `<b class="t">${ok ? '✅' : '❌'} ${esc(title)}</b>${esc(text + gemText)}<small>${esc(next)}</small>`;
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn primary tr-next';
  btn.textContent = sess.i + 1 < sess.queue.length ? 'Weiter ▶' : 'Fertig ▶';
  btn.addEventListener('click', nextQ);
  ans.prepend(fb); ans.append(btn);
  refit(true);
  setLabels(answerLabels());
}
/** Nach der Antwort: Name des gefragten Ziels (gruen), des falsch getippten (rot) und der Nachbarn. Vor der naechsten Frage wieder weg. */
function answerLabels() {
  const it = cur.it;
  if (it.kind === 'ort') {
    const l = orteLabels([it], 'ask'); l[0].prio = 0; l[0].force = true;
    const near = T.nearestOrte(items.orte, it, cur.type === 'gemeinde' ? 0 : 5);
    const skip = new Set([it.key, cur.wrongOrt?.key]);
    const wrong = cur.wrongOrt ? orteLabels([cur.wrongOrt], 'wrong').map((x) => ({ ...x, prio: 1, force: true })) : [];
    if (cur.type !== 'gemeinde') { pointLayer.clearLayers(); drawPoints(items.orte, viewLevel, {}); }
    return [...l, ...wrong, ...orteLabels(near.filter((o) => !skip.has(o.key)), 'nb').map((x) => ({ ...x, prio: 2 + x.prio / 10 }))];
  }
  if (it.kind === 'str') { const b = it.s.lbl; return b ? [{ id: 's', lat: b[0], lng: b[1], text: it.s.name, prio: 0, cls: 'str', force: true }] : []; }
  if (it.kind === 'con') return conStreetIds(data, it.c).map((id) => data.strassen.find((s) => s.id === id)).filter((s) => s?.lbl)
    .map((s, i) => ({ id: 'c' + i, lat: s.lbl[0], lng: s.lbl[1], text: s.name, prio: 0, cls: 'str', force: true }));
  if (it.kind === 'haus') return [{ id: 'h', lat: it.h.la, lng: it.h.lo, text: `${it.s.name} ${it.h.n}`, prio: 0, cls: 'ask', force: true }];
  return [];
}
function nextQ() {
  if (!sess) return;
  sess.i++;
  if (sess.i < sess.queue.length) return ask();
  done();
}
function done() {
  setFokus(false);
  fxLayer.clearLayers(); pointLayer.clearLayers(); onMapTap = null;
  const n = sess.queue.length;
  $('#tr-count').textContent = `${n}/${n}`;
  $('#tr-q-text').textContent = `Geschafft: ${sess.right} von ${n} richtig`;
  $('#tr-q-sub').textContent = sess.wrong.length ? 'Die falschen kommen in 2 Minuten wieder dran.' : 'Super, alles richtig!';
  const label = (it) => it.kind === 'gebiet' ? it.name : it.kind === 'ort' ? it.p.name : it.kind === 'str' ? it.s.name : it.kind === 'con' ? `${it.c.von} → ${it.c.nach}` : `${it.s.name} ${it.h.n}`;
  const ans = $('#tr-ans');
  ans.innerHTML = `<div class="tr-done">${sess.wrong.length ? `<ul>${sess.wrong.map((w) => `<li>${esc(label(w))}</li>`).join('')}</ul>` : ''}</div>`;
  const box = ans.firstChild;
  const mk = (t, cls, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn ' + cls; b.textContent = t; b.addEventListener('click', fn); box.append(b); };
  const wrongKeys = sess.wrong.map((w) => w.key), gem = sess.gem;
  if (wrongKeys.length) mk(`🔁 Fehler nochmals (${wrongKeys.length})`, 'primary', () => startSession(gem, wrongKeys));
  mk('▶ Nochmals 10 Fragen', wrongKeys.length ? '' : 'primary', () => startSession(gem));
  mk('Zur Übersicht', '', () => showStart());
  fitTo(sess.bounds);
  // Ende der Runde: die Namen sind wieder da
  const pool = sess.gem ? items.orte.filter((o) => o.gem === sess.gem) : items.orte;
  drawPoints(pool, viewLevel, {});
  const wrongKeys2 = new Set(sess.wrong.map((w) => w.key));
  setLabels(orteLabels(pool).map((l) => (wrongKeys2.has(l.id) ? { ...l, cls: 'wrong', prio: 0 } : l)));
}

window.addEventListener('resize', () => map.invalidateSize());
body.dataset.level = st.level;
osm.addTo(map); map.fitBounds(allBounds);
showStart();

// Fuer Browsertests (tests/browser-training.mjs)
window.__training = {
  st, items, map, get sess() { return sess; }, get cur() { return cur; }, startSession, showKarte, showStart, nextQ, labelCount: () => labelLayer.getLayers().length,
  tapLatLng: (lat, lng) => { const latlng = L.latLng(lat, lng); onMapTap && onMapTap({ latlng, containerPoint: map.latLngToContainerPoint(latlng) }); },
  setQueue: (keys, force = null, gem = null) => startSession(gem, keys, force),
  selectGem, selectKanton, selGem, drawStartMap, scope, G, gemShare, regionOpts: () => ({ ...regionOpts, hideOrt: undefined }),
  gemLabels: () => [...document.querySelectorAll('.tr-lbl.gem')].map((e) => e.textContent), ortLabels: () => [...document.querySelectorAll('.tr-lbl.ort')].map((e) => e.textContent),
  ortLineCount: () => ortPaths.length / 2,   // Ortschaftsgrenzen (Huelle + Linie)
  layers: () => ({ base: Object.keys(baseOf), baseOn: map.hasLayer(baseLayer), cantons: cantonLayer.getLayers().length, ort: ortPaths.length / 2, regions: regionLayer.getLayers().length, points: pointLayer.getLayers().length, fx: fxLayer.getLayers().length, sat: map.hasLayer(sat), osm: map.hasLayer(osm) }),
};
