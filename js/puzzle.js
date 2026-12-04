// Regionen-Puzzle: zuerst die echte OSM-Karte, dann Teile aus den Regionsgrenzen.
import { DIFFICULTY, SNAP_TOL, unionBbox, padBbox, startGame, tryPlace, remaining, formatTime, labelPoint, shuffle, MAPS, INDEX, GEBIETE_LABEL, firstMapOf, mapById, pieceLabel, STORE_KEY, readStore, bestKey, snapshotProgress } from './puzzle-logic.js?v=19';

// Ruhige Farben fuer die Horgen-Puzzles (wenige, gedaempft); die uebrigen Karten behalten ihre kraeftigen Farben.
const CALM = ['#4f7fb8', '#5f9a63', '#c79a3a', '#8a6fb5', '#cc6f78', '#3b9a94'];
const COLORS = ['#c62828', '#1565c0', '#2e7d32', '#6a1b9a', '#ef6c00', '#00838f', '#ad1457', '#283593', '#558b2f', '#00897b', '#f9a825', '#5d4037', '#0277bd', '#6d4c41', '#4527a0', '#c2185b', '#37474f', '#00695c', '#e65100', '#1a237e', '#33691e'];

const $ = (s, r = document) => r.querySelector(s);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const boardEl = $('#pz-board'), viewEl = $('#pz-view'), trayEl = $('#pz-tray');
const dataCache = new Map(), fileCache = new Map();
const colorOf = (i) => { if (!currentMap?.calm) return COLORS[i % COLORS.length]; const c = regions[i]?.c; return CALM[(Number.isInteger(c) ? c : i) % CALM.length]; };
const copyDefault = $('#pz-copy').innerHTML;
let lastGebiet = 'gem-zh-horgen';
const lastOfKanton = {};   // Kanton → zuletzt gewaehlte Karte dieses Kantons
let store = readStore(localStorage.getItem(STORE_KEY));
let currentMap = mapById(store.mapId);
let data, regions, ids, byId, geoBbox;

async function loadMapData(spec) {
  if (dataCache.has(spec.id)) return dataCache.get(spec.id);
  let raw = fileCache.get(spec.file);
  if (!raw) { raw = await (await fetch(`${spec.file}?v=19`)).json(); fileCache.set(spec.file, raw); }
  // Ortschafts-Puzzles: eine gemeinsame Datei, je Gemeinde ein Teil davon
  const d = spec.part ? { ...raw, title: spec.title, regions: raw.orte[spec.part] || [] } : raw;
  dataCache.set(spec.id, d);
  return d;
}
function applyData(d) {
  data = d;
  regions = d.regions;
  ids = regions.map((r) => r.id);
  byId = Object.fromEntries(regions.map((r) => [r.id, r]));
  geoBbox = padBbox(unionBbox(regions), 0.04);
}
function updateStartButton() {
  const saved = store.progress[currentMap?.id];
  $('#pz-start').textContent = (saved && !saved.finished && saved.placed?.length) ? '🧩 Puzzle weiter spielen' : '🧩 Zum Puzzle machen';
}
function persist() { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch { /* */ } }
function saveProgress({ finished = false } = {}) {
  if (!currentMap || !game) return;
  const elapsed = startedAt ? (Date.now() - startedAt) : 0;
  store.progress[currentMap.id] = snapshotProgress(game, { elapsed, hintOn, finished });
  store.mapId = currentMap.id;
  store.diff = diff.id;
  store.hintOn = hintOn;
  persist();
}

const map = L.map('map', { zoomControl: true, attributionControl: true, maxZoom: 16, zoomSnap: 0.25, zoomDelta: 0.5 });
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19, crossOrigin: true, updateInterval: 120, keepBuffer: 2,
  attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>-Mitwirkende',
}).addTo(map);
function fitArea() {
  map.invalidateSize({ animate: false, pan: false });
  if (!geoBbox) return;
  const bounds = L.latLngBounds([[geoBbox[1], geoBbox[0]], [geoBbox[3], geoBbox[2]]]);
  const subEl = $('#pz-sub');
  const subH = subEl && !subEl.hidden ? subEl.offsetHeight + 12 : 0;   // schwebende Auswahl: Gebiet darunter einpassen
  document.body.style.setProperty('--pz-sub-h', subH ? (subH - 4) + 'px' : '56px');
  if (subH) {
    map.fitBounds(bounds, { paddingTopLeft: [0, subH], paddingBottomRight: [0, Math.min(96, Math.round(map.getSize().y * 0.12))], maxZoom: currentMap?.fitMax || 13, animate: false });
  } else {
    const z = map.getBoundsZoom(bounds, false);
    map.setView(bounds.getCenter(), Number.isFinite(z) ? Math.min(currentMap?.fitMax || 13, z) : 8, { animate: false });
  }
  document.body.style.setProperty('--pz-label', '20px');
}
const overlays = L.layerGroup().addTo(map);
function drawOverlays() {
  overlays.clearLayers();
  const z = map.getZoom() || 8;
  const items = regions.map((r, i) => {
    const color = colorOf(i);
    const latlngs = r.rings.map((ring) => ring.map(([lng, lat]) => [lat, lng]));
    L.polygon(latlngs, { color, weight: 2.5, fillColor: color, fillOpacity: 0.22, interactive: false }).addTo(overlays);
    const [lng, lat] = labelPoint(r.rings);
    // Viele Teile (Schweiz): in der Vorschau nur das Kuerzel, sonst stapeln sich die Namen.
    const compact = regions.length >= 18 && z < 9.5;
    const label = compact ? (r.code || r.short || r.name) : pieceLabel(r, { zoom: z, width: 90, height: 40 });
    return { label, lat, lng, size: r.flaecheKm2 || 0, color: currentMap?.calm ? color : null };
  });
  // Ruhige Karten (Bezirk/Gemeinden): Namen duerfen sich nicht ueberdecken und nicht am Rand abgeschnitten werden.
  if (currentMap?.calm) nudgeLabels(items);
  items.forEach((it) => {
    L.marker([it.lat, it.lng], {
      interactive: false, keyboard: false,
      icon: L.divIcon({ className: 'pz-map-label', html: `<span${it.color ? ` class="c" style="--c:${it.color}"` : ''}>${esc(it.label)}</span>`, iconSize: [0, 0], iconAnchor: [0, 0] }),
    }).addTo(overlays);
  });
}
/** Verschiebt Namensschilder minimal (senkrecht, dann seitlich), bis keines ein anderes ueberdeckt. */
function nudgeLabels(items) {
  const size = map.getSize();
  // Hindernisse (schwebende Auswahl, Start-Knopf, Quellenangabe) in Kartenkoordinaten: Namen duerfen sie nicht ueberdecken
  const mb = $('#map').getBoundingClientRect();
  const obstacles = ['#pz-sub', '#pz-map-actions', '#pz-copy', '.leaflet-control-zoom'].map((q) => $(q)).filter((e) => e && !e.hidden && e.offsetParent !== null).map((e) => {
    const r = e.getBoundingClientRect();
    return { x: (r.left + r.right) / 2 - mb.left, y: (r.top + r.bottom) / 2 - mb.top, w: r.width + 8, h: r.height + 8 };
  });
  const boxes = items.map((it) => {
    const c = map.latLngToContainerPoint([it.lat, it.lng]);
    return { it, x: c.x, y: c.y, w: it.label.length * 11.5 + 24, h: 34 };
  });
  const clash = (a, b) => Math.abs(a.x - b.x) < (a.w + b.w) / 2 + 2 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 + 2;
  const placed = [...obstacles];
  const clampX = (b, x) => Math.min(size.x - b.w / 2 - 4, Math.max(b.w / 2 + 4, x));
  const clampY = (y) => Math.min(size.y - 22, Math.max(22, y));
  // Kandidaten rund um den Wunschort, nach Abstand sortiert: das naechste freie Feld gewinnt
  const offs = [];
  for (let dx = -300; dx <= 300; dx += 30) for (let dy = -300; dy <= 300; dy += 17) offs.push([dx, dy]);
  offs.sort((a, c) => Math.hypot(a[0], a[1] * 1.6) - Math.hypot(c[0], c[1] * 1.6));
  const order = boxes.slice().sort((a, c) => (c.it.size || 0) - (a.it.size || 0));   // grosse Teile behalten ihren Platz, kleine weichen aus
  for (const b of order) {
    const x0 = b.x, y0 = b.y;
    let best = null;
    for (const [dx, dy] of offs) {
      const t = { ...b, x: clampX(b, x0 + dx), y: clampY(y0 + dy) };
      if (!placed.some((q) => clash(t, q))) { best = t; break; }
    }
    if (!best) best = { ...b, x: clampX(b, x0), y: clampY(y0) };
    placed.push(best);
    const ll = map.containerPointToLatLng([best.x, best.y]);
    b.it.lat = ll.lat; b.it.lng = ll.lng;
  }
}
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

const style = document.createElement('style');
style.textContent = `.pz-map-label { background: none !important; border: 0 !important; }`;
document.head.appendChild(style);

let game, targets, pieces, master, viewSize, startedAt, timer, diff = DIFFICULTY.medium, hintOn = false, boardT = { x: 0, y: 0, s: 1 };
const pointers = new Map();
let drag = null, pinch = null;

function setMode(mode) {
  document.body.dataset.mode = mode;
  $('#pz-map-wrap').hidden = mode !== 'map';
  $('#pz-play').hidden = mode !== 'puzzle';
  $('#pz-tools').hidden = mode !== 'puzzle';
  $('#pz-stats').hidden = mode !== 'puzzle';
  if (mode === 'puzzle') {
    const opt = $('#pz-map-select option:checked');
    $('#pz-title').textContent = (opt && opt.textContent) || currentMap?.short || currentMap?.title || 'Puzzle';
  } else if (currentMap) {
    $('#pz-title').textContent = currentMap.title;
  }
  updateSub();
  if (mode === 'map') { updateStartButton(); setTimeout(fitArea, 50); }
}

function waitTiles(ms = 8000) {
  return new Promise((resolve) => {
    let left = 0;
    const done = () => { map.off('load tileload tileloadstart', on); resolve(); };
    const on = (e) => {
      if (e.type === 'tileloadstart') left++;
      if (e.type === 'tileload' || e.type === 'tileerror') left = Math.max(0, left - (e.type === 'tileloadstart' ? 0 : 1));
    };
    map.on('load tileload tileloadstart tileerror', on);
    const t = setTimeout(done, ms);
    const check = () => {
      const imgs = [...map.getContainer().querySelectorAll('img.leaflet-tile')];
      const pending = imgs.filter((i) => !i.complete);
      if (!pending.length && imgs.length) { clearTimeout(t); done(); }
      else setTimeout(check, 200);
    };
    setTimeout(check, 400);
  });
}

function captureMap() {
  const size = map.getSize();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const c = document.createElement('canvas');
  c.width = Math.round(size.x * dpr); c.height = Math.round(size.y * dpr);
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.fillStyle = '#e8e4dc'; ctx.fillRect(0, 0, size.x, size.y);
  const root = map.getContainer().getBoundingClientRect();
  for (const img of map.getPane('tilePane').querySelectorAll('img.leaflet-tile')) {
    if (!img.complete || !img.naturalWidth) continue;
    const r = img.getBoundingClientRect();
    try { ctx.drawImage(img, r.left - root.left, r.top - root.top, r.width, r.height); } catch { /* */ }
  }
  c._w = size.x; c._h = size.y; c._dpr = dpr;
  return c;
}

function toPx(lng, lat) {
  const p = map.latLngToContainerPoint([lat, lng]);
  return { x: p.x, y: p.y };
}

function makeShapeCanvas(ringsPx, fill, stroke, line, alpha = 1) {
  const xs = ringsPx.flat().map((p) => p.x), ys = ringsPx.flat().map((p) => p.y);
  const pad = 3, minX = Math.min(...xs) - pad, minY = Math.min(...ys) - pad;
  const w = Math.max(8, Math.max(...xs) - minX + pad), h = Math.max(8, Math.max(...ys) - minY + pad);
  const dpr = master ? master._dpr : Math.min(2, window.devicePixelRatio || 1);
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * dpr); c.height = Math.ceil(h * dpr);
  c.style.width = w + 'px'; c.style.height = h + 'px';
  const ctx = c.getContext('2d');
  ctx.scale(dpr, dpr);
  const path = () => {
    ctx.beginPath();
    for (const ring of ringsPx) {
      ring.forEach((p, i) => (i ? ctx.lineTo(p.x - minX, p.y - minY) : ctx.moveTo(p.x - minX, p.y - minY)));
      ctx.closePath();
    }
  };
  path();
  ctx.save();
  ctx.clip('evenodd');
  if (fill === 'map' && master) {
    ctx.filter = 'saturate(0.55) brightness(1.12)';
    ctx.drawImage(master, -minX, -minY, master._w, master._h);
    ctx.filter = 'none';
    ctx.fillStyle = 'rgba(255,255,255,0.32)';
    ctx.fill('evenodd');
  } else if (fill) { ctx.fillStyle = fill; ctx.fill('evenodd'); }
  ctx.restore();
  path();
  ctx.strokeStyle = stroke; ctx.lineWidth = line; ctx.lineJoin = 'round'; ctx.globalAlpha = alpha; ctx.stroke();
  c._minX = minX; c._minY = minY; c._cssW = w; c._cssH = h;
  return c;
}

function applyDiff() {
  document.body.dataset.diff = diff.id;
  document.body.dataset.fade = diff.fadeMap ? '1' : '0';
  document.body.classList.toggle('hint-on', hintOn);
  $('#pz-hint').setAttribute('aria-pressed', hintOn ? 'true' : 'false');
}

function nameInv(s) { return 1 / Math.max(0.2, Number(s) || 1); }
function trayScale(piece) {
  const landscape = matchMedia('(orientation: landscape) and (max-height: 700px)').matches || (innerWidth >= 900 && innerWidth > innerHeight);
  const maxW = landscape ? 220 : 160, maxH = landscape ? 124 : 100;
  return Math.min(1, maxW / piece.w, maxH / piece.h);
}

function layoutTray() {
  for (const id of game.order) {
    const p = pieces[id];
    if (p.placed) continue;
    const s = trayScale(p);
    p.el.style.transform = `scale(${s})`;
    p.el.style.transformOrigin = 'top left';
    p.el.style.setProperty('--pz-inv', String(nameInv(s)));
    p.el.style.width = p.w + 'px';
    p.el.style.height = p.h + 'px';
    p.el.style.marginRight = (p.w * (s - 1)) + 'px';
    p.el.style.marginBottom = (p.h * (s - 1)) + 'px';
    if (p.el.parentNode !== trayEl) trayEl.appendChild(p.el);
  }
}

function setBoardTransform() {
  boardEl.style.transform = `translate(${boardT.x}px, ${boardT.y}px) scale(${boardT.s})`;
  boardEl.style.setProperty('--pz-inv', String(nameInv(boardT.s)));
}

function screenToBoard(x, y) {
  const r = viewEl.getBoundingClientRect();
  return { x: (x - r.left - boardT.x) / boardT.s, y: (y - r.top - boardT.y) / boardT.s };
}

function fitBoardView() {
  const r = viewEl.getBoundingClientRect();
  if (!viewSize || r.width < 40 || r.height < 40) return;
  const s = Math.min(r.width / viewSize.w, r.height / viewSize.h) * 0.98;
  boardT = { s, x: (r.width - viewSize.w * s) / 2, y: (r.height - viewSize.h * s) / 2 };
  setBoardTransform();
}

function placeEl(p, x, y) {
  p.el.style.left = x + 'px';
  p.el.style.top = y + 'px';
  p.el.style.transform = '';
  p.el.style.margin = '0';
  p.el.style.position = 'absolute';
  p.el.style.removeProperty('--pz-inv');
}

function onSnap(p) {
  p.placed = true;
  p.el.classList.add('placed', 'snap-ok');
  p.el.classList.remove('held');
  placeEl(p, p.tx, p.ty);
  boardEl.appendChild(p.el);
  try { navigator.vibrate?.(40); } catch { /* */ }
  updateHud();
  if (remaining(game, ids).length === 0) finish();
}

function updateHud() {
  $('#pz-count').textContent = `${Object.keys(game.placed).length}/${ids.length}`;
}

function tick() {
  if (!startedAt || $('#pz-done').hidden === false) return;
  $('#pz-time').textContent = formatTime(Date.now() - startedAt);
}

function finish() {
  clearInterval(timer);
  const ms = Date.now() - startedAt;
  $('#pz-time').textContent = formatTime(ms);
  const key = bestKey(currentMap.id, diff.id);
  const prev = +store.best[key] || 0;
  const isBest = !prev || ms < prev;
  if (isBest) store.best[key] = ms;
  saveProgress({ finished: true });
  const unit = currentMap.kindLabel || 'Teile';
  $('#pz-done-text').textContent = `${ids.length} ${unit} in ${formatTime(ms)} · ${game.moves} Züge` + (isBest ? ' · neue Bestzeit!' : (prev ? ` · Bestzeit ${formatTime(prev)}` : ''));
  $('#pz-done').hidden = false;
  $('#pz-again').focus();
  try { navigator.vibrate?.([40, 40, 80]); } catch { /* */ }
}

async function startPuzzle(keepDiff = true) {
  $('#pz-done').hidden = true;
  $('#pz-start').disabled = true;
  try {
  setMode('map');
  fitArea();
  await sleep(80);
  fitArea();
  await waitTiles(10000);
  fitArea();
  await sleep(200);
  master = captureMap();
  const size = map.getSize();
  viewSize = { w: size.x, h: size.y };
  boardEl.innerHTML = '';
  trayEl.innerHTML = '';
  const bg = document.createElement('canvas');
  bg.className = 'pz-bg';
  bg.width = master.width; bg.height = master.height;
  bg.style.width = master._w + 'px'; bg.style.height = master._h + 'px';
  bg.getContext('2d').drawImage(master, 0, 0);
  boardEl.appendChild(bg);
  boardEl.style.width = viewSize.w + 'px';
  boardEl.style.height = viewSize.h + 'px';

  pieces = {};
  targets = {};
  regions.forEach((r, i) => {
    const ringsPx = r.rings.map((ring) => ring.map(([lng, lat]) => toPx(lng, lat)));
    const color = colorOf(i);
    const c = makeShapeCanvas(ringsPx, 'map', color, 3);
    const ghost = makeShapeCanvas(ringsPx, 'rgba(255,255,255,0.15)', color, 2, 0.9);
    const slot = document.createElement('div');
    slot.className = 'slot';
    slot.dataset.id = r.id;
    slot.style.left = ghost._minX + 'px';
    slot.style.top = ghost._minY + 'px';
    slot.appendChild(ghost);
    const sn = document.createElement('div');
    sn.className = 'slot-name';
    sn.textContent = pieceLabel(r, { width: ghost._cssW, height: ghost._cssH, zoom: 11 });
    slot.appendChild(sn);
    boardEl.appendChild(slot);

    const el = document.createElement('div');
    el.className = 'pz-piece';
    el.dataset.id = r.id;
    el.style.width = c._cssW + 'px';
    el.style.height = c._cssH + 'px';
    el.appendChild(c);
    const nm = document.createElement('div');
    nm.className = 'nm';
    nm.textContent = pieceLabel(r, { width: c._cssW, height: c._cssH, zoom: 11 });
    el.appendChild(nm);

    const piece = { id: r.id, el, w: c._cssW, h: c._cssH, tx: c._minX, ty: c._minY, placed: false, color };
    pieces[r.id] = piece;
    targets[r.id] = { x: c._minX, y: c._minY };
  });

  const saved = store.progress[currentMap.id];
  const resume = saved && !saved.finished && Array.isArray(saved.placed) && (saved.placed.length > 0 || (saved.elapsed || 0) > 0);
  game = startGame(resume && saved.order?.length ? saved.order : ids);
  if (resume) { game = { ...game, moves: saved.moves || 0, missed: saved.missed || 0 }; }
  startedAt = Date.now() - (resume ? (saved.elapsed || 0) : 0);
  if (resume) saved.placed.forEach((id) => {
    const p = pieces[id]; if (!p) return;
    const res = tryPlace(game, id, p.tx, p.ty, targets, SNAP_TOL);
    game = res.state;
    if (res.snapped) { p.placed = true; p.el.classList.add('placed'); placeEl(p, p.tx, p.ty); boardEl.appendChild(p.el); }
  });
  if (resume && saved.hintOn) hintOn = true;
  clearInterval(timer);
  timer = setInterval(tick, 250);
  tick();
  updateHud();
  applyDiff();
  setMode('puzzle');
  fitBoardView();
  layoutTray();
  // Alle Teile schon gelegt (z. B. alter Speicherstand nach «Geschafft!», bei dem finished fälschlich überschrieben wurde): Meldung zeigen, nicht stumm auf der fertigen Karte stehen bleiben.
  if (remaining(game, ids).length === 0) finish();
  else saveProgress({ finished: false });
  } finally {
    $('#pz-start').disabled = false;
  }
}

function currentTol() { return SNAP_TOL / Math.max(0.5, boardT.s); }

function dropPiece(p, clientX, clientY) {
  const b = screenToBoard(clientX, clientY);
  // Mittelpunkt des Teils (Pointer sitzt typischerweise in der Mitte beim Ziehen)
  const x = b.x - p.grabX, y = b.y - p.grabY;
  const res = tryPlace(game, p.id, x, y, targets, currentTol());
  game = res.state;
  p.el.classList.remove('held');
  if (res.already) { onSnap(p); return; }
  if (res.snapped) { onSnap(p); return; }
  // zurueck in die Leiste
  p.el.style.left = ''; p.el.style.top = ''; p.el.style.position = '';
  layoutTray();
}

function pointerDown(e, p) {
  if (p.placed) return;
  e.preventDefault();
  e.stopPropagation();
  p.el.setPointerCapture?.(e.pointerId);
  const r = p.el.getBoundingClientRect();
  // grab in Board-Koordinaten relativ zur Ecke des Teils
  const scaleNow = r.width / p.w;
  p.grabX = (e.clientX - r.left) / scaleNow;
  p.grabY = (e.clientY - r.top) / scaleNow;
  drag = { p, pointerId: e.pointerId };
  p.el.classList.add('held');
  document.body.appendChild(p.el);
  const sc = Math.max(boardT.s, 0.55);
  p.holdS = sc;
  p.el.style.transform = `scale(${sc})`;
  p.el.style.transformOrigin = '0 0';
  p.el.style.setProperty('--pz-inv', String(nameInv(sc)));
  p.el.style.margin = '0';
  p.el.style.position = 'fixed';
  p.el.style.left = (e.clientX - p.grabX * sc) + 'px';
  p.el.style.top = (e.clientY - p.grabY * sc) + 'px';
  p.el.style.zIndex = 30;
  // Hilfs-Puls am Ziel
  const slot = boardEl.querySelector(`.slot[data-id="${p.id}"]`);
  if (slot && (hintOn || diff.outlines)) slot.classList.add('pulse');
}

function pointerMove(e) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const p = drag.p;
  const sc = p.holdS || boardT.s;
  p.el.style.left = (e.clientX - p.grabX * sc) + 'px';
  p.el.style.top = (e.clientY - p.grabY * sc) + 'px';
}

function pointerUp(e) {
  if (!drag || e.pointerId !== drag.pointerId) return;
  const p = drag.p;
  boardEl.querySelector(`.slot[data-id="${p.id}"]`)?.classList.remove('pulse');
  drag = null;
  p.el.style.zIndex = '';
  dropPiece(p, e.clientX, e.clientY);
}

trayEl.addEventListener('pointerdown', (e) => {
  const el = e.target.closest('.pz-piece');
  if (!el || drag || pointers.size > 1) return;
  pointerDown(e, pieces[el.dataset.id]);
});
document.addEventListener('pointermove', (e) => {
  if (drag) pointerMove(e);
  if (pinch) pinchMove(e);
  else if (pointers.has(e.pointerId) && pointers.size === 1 && e.target.closest?.('#pz-view')) panMove(e);
});
document.addEventListener('pointerup', (e) => {
  if (drag) pointerUp(e);
  pointers.delete(e.pointerId);
  if (pinch && pointers.size < 2) pinch = null;
});
document.addEventListener('pointercancel', (e) => {
  if (drag && e.pointerId === drag.pointerId) pointerUp(e);
  pointers.delete(e.pointerId);
  pinch = null;
});

function viewPointerDown(e) {
  if (drag || e.target.closest('.pz-piece')) return;
  viewEl.setPointerCapture?.(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) startPinch();
}
function panMove(e) {
  const prev = pointers.get(e.pointerId);
  if (!prev) return;
  boardT.x += e.clientX - prev.x;
  boardT.y += e.clientY - prev.y;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  clampBoard();
  setBoardTransform();
}
function startPinch() {
  const pts = [...pointers.values()];
  if (pts.length < 2) return;
  pinch = {
    d: Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1,
    s: boardT.s,
    mid: { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 },
    t: { ...boardT },
  };
}
function pinchMove(e) {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  const pts = [...pointers.values()];
  if (!pinch || pts.length < 2) return;
  const d = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
  const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
  const ns = Math.min(5, Math.max(0.5, pinch.s * (d / pinch.d)));
  const r = viewEl.getBoundingClientRect();
  const bx = (pinch.mid.x - r.left - pinch.t.x) / pinch.t.s;
  const by = (pinch.mid.y - r.top - pinch.t.y) / pinch.t.s;
  boardT.s = ns;
  boardT.x = mid.x - r.left - bx * ns;
  boardT.y = mid.y - r.top - by * ns;
  clampBoard();
  setBoardTransform();
}
function clampBoard() {
  const r = viewEl.getBoundingClientRect();
  if (!viewSize) return;
  const w = viewSize.w * boardT.s, h = viewSize.h * boardT.s;
  const maxX = r.width * 0.7, minX = r.width * 0.3 - w;
  const maxY = r.height * 0.7, minY = r.height * 0.3 - h;
  boardT.x = Math.min(maxX, Math.max(minX, boardT.x));
  boardT.y = Math.min(maxY, Math.max(minY, boardT.y));
}
viewEl.addEventListener('pointerdown', viewPointerDown);
viewEl.addEventListener('wheel', (e) => {
  e.preventDefault();
  const ns = Math.min(5, Math.max(0.5, boardT.s * (e.deltaY < 0 ? 1.1 : 0.9)));
  const r = viewEl.getBoundingClientRect();
  const bx = (e.clientX - r.left - boardT.x) / boardT.s;
  const by = (e.clientY - r.top - boardT.y) / boardT.s;
  boardT.s = ns;
  boardT.x = e.clientX - r.left - bx * ns;
  boardT.y = e.clientY - r.top - by * ns;
  clampBoard();
  setBoardTransform();
}, { passive: false });

function restartPuzzle() {
  if (!currentMap) return;
  delete store.progress[currentMap.id];
  persist();
  $('#pz-done').hidden = true;
  startPuzzle();
}
function savePlayingProgress() {
  if (document.body.dataset.mode !== 'puzzle' || !game) return;
  if ($('#pz-done').hidden === false || remaining(game, ids).length === 0) { saveProgress({ finished: true }); return; }
  saveProgress({ finished: false });
}
$('#pz-start').addEventListener('click', () => startPuzzle());
$('#pz-restart').addEventListener('click', () => restartPuzzle());
$('#pz-info').addEventListener('click', (e) => {
  e.stopPropagation();
  const tip = $('#pz-tip');
  const intro = $('#pz-intro');
  const open = tip.hidden;
  tip.textContent = intro.textContent;
  tip.hidden = !open;
  $('#pz-info').setAttribute('aria-expanded', open ? 'true' : 'false');
});
document.addEventListener('click', (e) => {
  const tip = $('#pz-tip');
  if (!tip || tip.hidden) return;
  if (e.target.closest('#pz-tip, #pz-info')) return;
  tip.hidden = true;
  $('#pz-info').setAttribute('aria-expanded', 'false');
});
$('#pz-again').addEventListener('click', () => restartPuzzle());
$('#pz-to-map').addEventListener('click', () => { $('#pz-done').hidden = true; setMode('map'); updateStartButton(); });
$('#pz-hint').addEventListener('click', () => { hintOn = !hintOn; applyDiff(); });
$('#pz-shuffle').addEventListener('click', () => {
  if (!game) return;
  game = { ...game, order: shuffle(remaining(game, ids).concat(Object.keys(game.placed))) };
  layoutTray();
});
$('#pz-diff').addEventListener('change', (e) => {
  diff = DIFFICULTY[e.target.value] || DIFFICULTY.medium;
  store.diff = diff.id; persist();
  applyDiff();
});
$('#pz-peek').addEventListener('click', () => {
  const body = $('#pz-peek-body');
  body.innerHTML = '';
  if (master) {
    const img = document.createElement('canvas');
    img.width = master.width; img.height = master.height;
    img.getContext('2d').drawImage(master, 0, 0);
    body.appendChild(img);
  }
  // Namen als Liste darueber zeichnen wir nicht: die Studienkarte bleibt im DOM
  $('#pz-peek-dlg').hidden = false;
  // Besser: die echte Karte mit Grenzen zeigen
  peekShowMap();
});
$('#pz-peek-close').addEventListener('click', () => { $('#pz-peek-dlg').hidden = true; peekHideMap(); });

let peekHost = null;
function peekShowMap() {
  const body = $('#pz-peek-body');
  body.innerHTML = '';
  const host = document.createElement('div');
  host.style.cssText = 'width:100%;height:100%;min-height:240px';
  body.appendChild(host);
  peekHost = host;
  // Karte kurz in den Dialog verschieben
  const wrap = $('#map');
  host.appendChild(wrap);
  setTimeout(() => map.invalidateSize(), 60);
}
function peekHideMap() {
  $('#pz-map-wrap').insertBefore($('#map'), $('#pz-map-actions'));
  peekHost = null;
}

addEventListener('resize', () => {
  if (document.body.dataset.mode === 'puzzle') { fitBoardView(); layoutTray(); }
  else map.invalidateSize();
});


function renderPicker() {
  const sel = $('#pz-map-select');
  if (!sel.options.length) {
    for (const m of MAPS.filter((x) => !x.group)) {
      const o = document.createElement('option');
      o.value = m.id;
      o.textContent = m.short || m.title;
      sel.appendChild(o);
    }
    // Zweite Stufe: ein einziger Eintrag; die Gemeinden stehen erst danach in einer eigenen Auswahl
    const go = document.createElement('option');
    go.value = 'group:gebiete';
    go.textContent = GEBIETE_LABEL;
    sel.appendChild(go);
    // Fokus setzt die Auswahl kurz zurück, damit dieselbe Karte nochmals gewählt werden kann (startet neu).
    const allowReselect = (el, fn) => {
      el.addEventListener('focus', () => { el.dataset.keep = el.value; el.selectedIndex = -1; });
      el.addEventListener('blur', () => { if (el.selectedIndex < 0 && el.dataset.keep != null) el.value = el.dataset.keep; });
      el.addEventListener('change', () => { delete el.dataset.keep; fn(el.value); });
    };
    allowReselect(sel, (v) => { if (v === 'group:gebiete') selectMap(lastGebiet, { restart: true }); else selectMap(v, { restart: true }); });
    // Stufen Kanton → Bezirk → Gemeinde (erst sichtbar, wenn «Gemeinden, Orte …» gewaehlt ist)
    const kSel = $('#pz-sub-kanton'), bSel = $('#pz-sub-bezirk'), gSel = $('#pz-sub-gemeinde');
    for (const k of INDEX.kantone) kSel.appendChild(new Option(k.name, k.id));
    allowReselect(kSel, (v) => { const b = bezirke(v)[0]; if (lastOfKanton[v]) selectMap(lastOfKanton[v], { restart: true }); else if (b) selectMap(firstMapOf(v, b), { restart: true }); });
    allowReselect(bSel, (v) => { const b = bezirke(kSel.value).find((x) => x.id === v); if (b) selectMap(firstMapOf(kSel.value, b), { restart: true }); });
    allowReselect(gSel, (v) => {
      const b = bezirke(kSel.value).find((x) => x.id === bSel.value);
      selectMap(v ? `orte-${kSel.value}-${b.id}-${v}` : `gem-${kSel.value}-${b.id}`, { restart: true });
    });
  }
  const gOpt = sel.querySelector('option[value="group:gebiete"]');
  if (gOpt) gOpt.textContent = currentMap.group === 'gebiete' ? (currentMap.gemeinde ? `Orte: ${currentMap.title}` : currentMap.label) : GEBIETE_LABEL;
  const want = currentMap.group ? 'group:' + currentMap.group : currentMap.id;
  if (sel.value !== want) sel.value = want;
  fillSub();
  updateSub();
  const tip = $('#pz-tip');
  if (tip && !tip.hidden && $('#pz-intro')) tip.textContent = $('#pz-intro').textContent;
}
const bezirke = (k) => (INDEX.kantone.find((x) => x.id === k)?.bezirke || []).filter((b) => b.file);
/** Fuellt die drei Auswahlfelder passend zur aktuellen Karte (Bezirk-Feld nur bei Kantonen mit mehreren Bezirken). */
function fillSub() {
  const s = currentMap;
  if (!s || s.group !== 'gebiete') return;
  const kSel = $('#pz-sub-kanton'), bSel = $('#pz-sub-bezirk'), gSel = $('#pz-sub-gemeinde');
  lastGebiet = s.id; lastOfKanton[s.kanton] = s.id;
  kSel.value = s.kanton;
  const bl = bezirke(s.kanton);
  if (bSel.dataset.k !== s.kanton) {
    bSel.textContent = '';
    for (const b of bl) bSel.appendChild(new Option(b.unit === 'Kreise' ? `${b.name} (Stadt)` : b.name, b.id));
    bSel.dataset.k = s.kanton;
  }
  bSel.value = s.bezirk;
  $('#pz-sub-b').hidden = bl.length < 2;
  $('#pz-sub').classList.toggle('solo', bl.length < 2);
  const b = bl.find((x) => x.id === s.bezirk);
  const key = s.kanton + '/' + s.bezirk;
  if (gSel.dataset.b !== key) {
    gSel.textContent = '';
    if (b.n > 0) gSel.appendChild(new Option(b.unit === 'Kreise' ? 'Alle Kreise' : 'Alle Gemeinden', ''));
    for (const g of b.gemeinden) gSel.appendChild(new Option(g.unit === 'Kreise' ? `${g.name} – ${g.n} ${g.name === 'Winterthur' ? 'Stadtkreise' : 'Kreise'}` : `${g.name} – ${g.n} Orte`, g.id));
    gSel.dataset.b = key;
  }
  gSel.value = s.gemeinde || '';
}
function updateSub() {
  const on = currentMap?.group === 'gebiete' && document.body.dataset.mode === 'map';
  const sub = $('#pz-sub');
  if (sub) sub.hidden = !on;
  document.body.dataset.sub = on ? '1' : '0';
}

async function selectMap(id, { force = false, restart = false } = {}) {
  const spec = mapById(id);
  if (currentMap && spec.id === currentMap.id && data && (restart || !force)) {
    if (restart) {
      const wasPlaying = document.body.dataset.mode === 'puzzle';
      delete store.progress[spec.id]; persist();
      $('#pz-done').hidden = true;
      game = null; pieces = null; master = null;
      setMode('map'); updateStartButton();
      const refreshMapView = () => { fitArea(); drawOverlays(); };
      refreshMapView();
      if (wasPlaying) await startPuzzle();
    }
    return;
  }
  if (game && document.body.dataset.mode === 'puzzle') savePlayingProgress();
  currentMap = spec;
  if (spec.group === 'gebiete') lastGebiet = spec.id;
  store.mapId = spec.id;
  persist();
  renderPicker();
  $('#pz-done').hidden = true;
  setMode('map');
  $('#pz-intro').textContent = spec.intro;
  $('#pz-copy').innerHTML = spec.credit ? copyDefault.replace('Regionen aus OSM-Grenzen (ODbL)', esc(spec.credit)) : copyDefault;
  $('#pz-title').textContent = spec.title;
  document.body.dataset.calm = spec.calm ? '1' : '0';
  updateStartButton();
  const tip = $('#pz-tip'); if (tip) { tip.hidden = true; $('#pz-info').setAttribute('aria-expanded', 'false'); }
  applyData(await loadMapData(spec));
  const refreshMapView = () => { fitArea(); drawOverlays(); };
  refreshMapView();
  setTimeout(refreshMapView, 80);
  setTimeout(refreshMapView, 400);
  game = null; pieces = null; master = null;
}

diff = DIFFICULTY[store.diff] || DIFFICULTY.medium;
hintOn = !!store.hintOn;
$('#pz-diff').value = diff.id;
addEventListener('pagehide', () => savePlayingProgress());
document.addEventListener('pagehide', () => savePlayingProgress());
addEventListener('visibilitychange', () => { if (document.hidden) savePlayingProgress(); });

await selectMap(currentMap.id, { force: true });

// Fuer Tests
window.__puzzle = {
  get regions() { return regions; },
  get ids() { return ids; },
  get data() { return data; },
  get mapId() { return currentMap.id; },
  get maps() { return MAPS; },
  get mode() { return document.body.dataset.mode; },
  get state() { return game; },
  get diff() { return diff; },
  get pieces() { return pieces; },
  get targets() { return targets; },
  start: () => startPuzzle(),
  select: (id) => selectMap(id, { force: true }),
  resetProgress() { delete store.progress[currentMap.id]; persist(); updateStartButton(); },
  restart: () => restartPuzzle(),
  loadProgress(p) { store.progress[currentMap.id] = p; persist(); updateStartButton(); },
  placeCorrect(id) {
    const p = pieces[id];
    if (!p || p.placed) return false;
    const res = tryPlace(game, id, p.tx, p.ty, targets, SNAP_TOL);
    game = res.state;
    if (res.snapped) onSnap(p);
    return !!res.snapped;
  },
  placeAllBut(n = 1) {
    const left = remaining(game, ids);
    left.slice(0, Math.max(0, left.length - n)).forEach((id) => this.placeCorrect(id));
  },
  tryAt(id, x, y) {
    const p = pieces[id];
    const res = tryPlace(game, id, x, y, targets, currentTol());
    game = res.state;
    if (res.snapped) onSnap(p);
    return res;
  },
};

if ('serviceWorker' in navigator) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { /* ohne SW laeuft die Seite trotzdem */ }));
}
