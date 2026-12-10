// Trainings-Seite (Testseite): Orte, Strassen, Verbindungen und Hausnummern im Bezirk Horgen ueben.
// Eigener Lernstand (localStorage TRAIN_KEY), die Haupt-App wird nicht veraendert. Lernhilfe, kein Navi.
// Karte: Leaflet lokal (vendor/leaflet), OSM-Kacheln oder Luftbild swisstopo SWISSIMAGE (SAT_URL), nur was auf dem Bildschirm ist.
import { PLACES, TYP_ICON } from './places.js?v=21';
import { unpackHouses, distToChains, conStreetIds } from './horgen.js?v=21';
import { formatDistance } from './geo.js?v=21';
import { SAT_URL } from './map3d.js?v=21';
import * as T from './training-logic.js?v=21';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const body = document.body;
const st = T.readTrain(localStorage);
const save = () => T.writeTrain(localStorage, st);

const [data, pz, geo, rawHouses] = await Promise.all([
  fetch('data/horgen.json?v=21').then((r) => r.json()),
  fetch('data/pz/zh-horgen.json').then((r) => r.json()),
  fetch('data/horgen-geo.json?v=21').then((r) => r.json()),
  fetch('data/horgen-hausnummern.json?v=21').then((r) => r.json()).catch(() => null),
]);
const items = T.buildItems(data, PLACES, unpackHouses(rawHouses));
const gemName = items.set.gemName;
const regions = pz.regions.map((r) => ({ ...r, gem: T.regionGem(r.id, items.gemIds) }));
const regionOf = Object.fromEntries(regions.map((r) => [r.gem, r]));
const chainsOf = (id) => geo.ketten?.[id] || [];
const COLORS = ['#e57373', '#64b5f6', '#81c784', '#ffb74d', '#ba68c8', '#4db6ac', '#f06292', '#a1887f', '#90a4ae'];

// ---------------------------------------------------------------- Karte
const map = L.map('tr-map', { zoomControl: true, attributionControl: true, maxZoom: 18, minZoom: 10, zoomSnap: 0.25, tap: true });
map.attributionControl.setPrefix(false);
const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>-Mitwirkende' });
const sat = L.tileLayer(SAT_URL, { maxZoom: 19, crossOrigin: true, keepBuffer: 2, attribution: '© <a href="https://www.swisstopo.admin.ch/de/nutzungsbedingungen-kostenlose-geodaten-und-geodienste" target="_blank" rel="noopener">swisstopo</a>' });
const regionLayer = L.layerGroup().addTo(map);
const pointLayer = L.layerGroup().addTo(map);
const fxLayer = L.layerGroup().addTo(map);
const labelLayer = L.layerGroup().addTo(map);
const ll = (r) => r.map((ring) => ring.map(([lng, lat]) => [lat, lng]));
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

/** Gemeindeumrisse je nach Stufe: leicht = farbig mit Namen, mittel = nur Linien, schwer = nichts. */
let regionLabels = [];
function drawRegions(level, highlightGem = null) {
  regionLayer.clearLayers(); regionLabels = [];
  if (level === 'schwer' && !highlightGem) return;
  regions.forEach((r, i) => {
    const hi = r.gem === highlightGem;
    if (level === 'schwer' && !hi) return;
    const style = level === 'leicht'
      ? { color: '#37474f', weight: hi ? 4 : 2, fillColor: COLORS[i % COLORS.length], fillOpacity: hi ? 0.35 : 0.18 }
      : { color: hi ? '#2e7d32' : '#263238', weight: hi ? 5 : 2.5, fill: hi, fillColor: '#66bb6a', fillOpacity: 0.2, dashArray: hi ? null : '6 5' };
    L.polygon(ll(r.rings), { ...style, interactive: false }).addTo(regionLayer);
    if (level === 'leicht' || hi) {
      regionLabels.push({ c: T.ringCenter(T.mainRing(r.rings)), text: r.short });
      L.marker(T.ringCenter(T.mainRing(r.rings)), { interactive: false, keyboard: false,
        icon: L.divIcon({ className: 'tr-lbl', html: `<span>${esc(r.short)}</span>`, iconSize: [0, 0] }) }).addTo(regionLayer);
    }
  });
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
  for (const r of regionLabels) { const c = px(r.c[0], r.c[1]); const { w, h } = T.labelSize(r.text); obstacles.push({ x: c.x - w / 2, y: c.y - h / 2, w, h }); }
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
map.on('moveend zoomend resize', drawLabels);
const orteLabels = (list, cls = '') => list.map((o) => ({ id: o.key, lat: o.p.lat, lng: o.p.lng, text: T.shortName(o.p.name), prio: T.TYPE_PRIO[o.p.type] ?? 6, cls }));

// ---------------------------------------------------------------- Uebersicht
function setPressed(sel, attr, val) { document.querySelectorAll(`${sel} button`).forEach((b) => b.setAttribute('aria-pressed', String(b.dataset[attr] === val))); }
const LEVEL_TEXT = {
  leicht: 'Leicht: Gemeinden farbig mit Namen. Die Karte darf ihre Beschriftung als Hilfe zeigen.',
  mittel: 'Mittel: Luftbild ohne Beschriftung, nur Grenzlinien, keine Namen.',
  schwer: 'Schwer: Luftbild ohne Beschriftung, keine Grenzen, Punkte grau.',
};
function renderStart() {
  const now = Date.now();
  const orteKeys = items.orte.map((i) => i.key);
  const n = orteKeys.filter((k) => T.isSicher(st.rep, k)).length;
  $('#tr-sicher').textContent = n; $('#tr-total').textContent = orteKeys.length;
  $('#tr-barfill').style.width = `${Math.round(100 * n / Math.max(1, orteKeys.length))}%`;
  const cnt = (l) => `${l.filter((i) => T.isSicher(st.rep, i.key)).length}/${l.length}`;
  $('#tr-more').textContent = `Strassen ${cnt(items.strassen)} · Verbindungen ${cnt(items.con)} · Hausnummern ${cnt(items.haus)} sicher`;
  setPressed('#tr-theme', 'theme', st.theme); setPressed('#tr-level', 'level', st.level);
  $('#tr-level-text').textContent = LEVEL_TEXT[st.level];
  const list = T.themeItems(items, st.theme);
  const due = list.filter((i) => T.isDue(st.rep, i.key, now)).length;
  const fresh = list.filter((i) => !st.rep[i.key]).length;
  $('#tr-go-sub').textContent = `${Math.min(T.SESSION_N, list.length)} Fragen · ${due} fällig · ${fresh} neu`;
  const ul = $('#tr-gems'); ul.textContent = '';
  for (const g of [...data.gemeinden].sort((a, b) => a.order - b.order)) {
    const l = T.themeItems(items, st.theme, g.id); if (!l.length) continue;
    const keys = l.map((i) => i.key), p = T.share(keys, st.rep);
    const li = document.createElement('li');
    li.innerHTML = `<button type="button" class="zoom" data-zoom="${g.id}" aria-label="${esc(g.name)} mit Namen auf der Karte zeigen">🔍</button><button type="button" data-gem="${g.id}"><span class="amp ${T.ampel(p)}" aria-hidden="true"></span><span class="nm">${esc(g.name)}</span><span class="ct">${keys.filter((k) => T.isSicher(st.rep, k)).length}/${keys.length}</span><span class="pc">${Math.round(p * 100)} %</span></button>`;
    li.lastChild.setAttribute('aria-label', `${g.name}: ${Math.round(p * 100)} Prozent sicher, nur diese Gemeinde üben`);
    ul.append(li);
  }
}
$('#tr-theme').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; st.theme = b.dataset.theme; save(); renderStart(); });
$('#tr-level').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; st.level = b.dataset.level; body.dataset.level = st.level; save(); renderStart(); });
$('#tr-go').addEventListener('click', () => startSession(null));
$('#tr-gems').addEventListener('click', (e) => {
  const z = e.target.closest('button[data-zoom]');
  if (z) { // Gemeinde mit allen Namen auf der Karte zeigen
    body.dataset.big = '0'; $('#tr-big').setAttribute('aria-pressed', 'false'); map.invalidateSize({ pan: false });
    map.closePopup(); fitTo(gemFocus(z.dataset.zoom), 15); window.scrollTo(0, 0);
    const g = data.gemeinden.find((x) => x.id === z.dataset.zoom); $('#tr-q-text').innerHTML = `🗺️ ${esc(g.name)} mit Namen`;
    return;
  }
  const b = e.target.closest('button[data-gem]'); if (b) startSession(b.dataset.gem);
});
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
  map.closePopup(); fxLayer.clearLayers(); drawRegions('leicht');
  const col = (o) => (T.isSicher(st.rep, o.key) ? '#2e7d32' : st.rep[o.key] ? '#f9a825' : (typeColor[o.p.type] || '#5d4037'));
  drawPoints(items.orte, 'leicht', { colorOf: col });
  $('#tr-q-text').innerHTML = '🗺️ Alle Ziele mit Namen';
  fitTo(allBounds);
  setLabels(orteLabels(items.orte));
  onMapTap = (e) => {
    const hit = snap(e); if (!hit) return;
    const o = hit.o, b = T.boxOf(st.rep, o.key);
    L.popup({ className: 'tr-pop', autoPanPadding: [40, 40] }).setLatLng([o.p.lat, o.p.lng])
      .setContent(`<div class="tr-pop"><b>${esc(o.p.name)}</b><br>${TYP_ICON[o.p.type] || '📍'} ${esc(o.p.type)} · ${esc(gemName[o.gem])}<br><small>${b < 0 ? 'Noch nicht geübt' : T.isSicher(st.rep, o.key) ? 'Sicher (Stufe ' + b + ')' : 'Stufe ' + b}</small></div>`)
      .openOn(map);
  };
}
const showKarte = showStart;

// ---------------------------------------------------------------- Ueben
let sess = null, cur = null, onMapTap = null;
map.on('click', (e) => onMapTap && onMapTap(e));

function startSession(gem, keys = null, force = null) {
  const list = T.themeItems(items, st.theme, gem);
  const byKey = Object.fromEntries(items.all.map((i) => [i.key, i]));
  const queue = (keys || T.pickQueue(list.map((i) => i.key), st.rep, T.SESSION_N)).map((k) => byKey[k]).filter(Boolean);
  if (!queue.length) return;
  sess = { gem, queue, force, i: 0, right: 0, wrong: [], bounds: gem && regionOf[gem] ? bboxBounds(regionOf[gem].bbox) : allBounds };
  viewLevel = st.level;
  setView('play'); setFokus(true); setBase();
  ask();
}

function ask() {
  map.closePopup(); fxLayer.clearLayers(); pointLayer.clearLayers(); shownPts = []; lastFit = null; setLabels(null);
  const it = sess.queue[sess.i];
  cur = { it, type: sess.force?.[it.key] || (it.kind === 'ort' ? T.ortType(it, st.rep) : it.kind), done: false };
  $('#tr-count').textContent = `${sess.i + 1}/${sess.queue.length}`;
  const lv = viewLevel;
  forceSat = T.needsSat(lv, cur.type); setBase();
  drawRegions(lv);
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
      drawRegions(lv === 'schwer' ? 'mittel' : lv, it.gem); showPoint(it, '#2e7d32');
    });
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
  fb.innerHTML = `<b class="t">${ok ? '✅' : '❌'} ${esc(title)}</b>${esc(text)}<small>${esc(next)}</small>`;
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
  const label = (it) => it.kind === 'ort' ? it.p.name : it.kind === 'str' ? it.s.name : it.kind === 'con' ? `${it.c.von} → ${it.c.nach}` : `${it.s.name} ${it.h.n}`;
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
  setQueue: (keys, force = null) => startSession(null, keys, force),
  layers: () => ({ regions: regionLayer.getLayers().length, points: pointLayer.getLayers().length, fx: fxLayer.getLayers().length, sat: map.hasLayer(sat), osm: map.hasLayer(osm) }),
};
