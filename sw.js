// Service Worker der Taxi-Lernkarte.
//  - App-Huelle (HTML, CSS, JS, Leaflet, Routen-Daten, Icons) wird beim Installieren zwischengespeichert -> App startet offline.
//  - OSM-Kartenkacheln: nur Kacheln, die du wirklich angesehen hast, werden gemerkt (max. 400, 7 Tage).
//    KEIN Vorab-Laden ganzer Gebiete (OSM-Kachelregeln). Beim allerersten Ansehen eines Ausschnitts braucht es Internet.
//  - Satellit (swisstopo SWISSIMAGE, wmts.geo.admin.ch): ebenfalls nur angesehene Kacheln (max. 400, 7 Tage), kein Vorab-Laden.
//  - Regionen-Puzzle (puzzle.html): Karte, Logik, regions.json und regions-zh/zg/sg/sz/ch.json liegen in der Huelle.
//    Eigene installierbare App: puzzle.webmanifest + Puzzle-Icons, start_url puzzle.html.
//    Navigation zu puzzle.html darf NICHT index.html liefern (sonst oeffnet sich das Puzzle in der installierten App nicht).
//    HTML-Seiten (index.html, puzzle.html) werden zuerst aus dem Netz geholt, offline aus dem Cache der richtigen Seite.
//  - 3D-Ansicht: Vektorkacheln, Stil, Schriften und Symbole von tiles.openfreemap.org werden ebenfalls nur gemerkt, wenn du sie
//    angesehen hast (max. 600 Dateien, 7 Tage). Auch hier: kein Vorab-Laden.
// NEUE VERSION VEROEFFENTLICHEN: VERSION erhoehen (am einfachsten: node tools/bump-version.mjs 2).
const VERSION = '18';
const SHELL = `taxi-lernkarte-shell-v${VERSION}`;
const TILES = 'taxi-lernkarte-tiles';
const MAX_TILES = 400;
const VTILES = 'taxi-lernkarte-vtiles';
const MAX_VTILES = 600;
const STILES = 'taxi-lernkarte-satellite';
const MAX_STILES = 400;
const TILE_MAX_AGE_MS = 7 * 24 * 3600 * 1000;

const ASSETS = [
  './', 'index.html', 'puzzle.html', 'puzzle.css?v=18', 'styles.css?v=18', 'manifest.webmanifest?v=18', 'puzzle.webmanifest?v=18',
  'icons/icon.svg?v=18', 'icons/icon-192.png?v=18', 'icons/icon-512.png?v=18', 'icons/icon-maskable-512.png?v=18',
  'icons/puzzle.svg?v=18', 'icons/puzzle-192.png?v=18', 'icons/puzzle-512.png?v=18', 'icons/puzzle-maskable-512.png?v=18',
  'vendor/leaflet/leaflet.css?v=18', 'vendor/leaflet/leaflet.js?v=18',
  'vendor/leaflet/images/layers.png', 'vendor/leaflet/images/layers-2x.png', 'vendor/leaflet/images/marker-icon.png', 'vendor/leaflet/images/marker-icon-2x.png', 'vendor/leaflet/images/marker-shadow.png',
  'js/app.js?v=18', 'js/places.js?v=18', 'js/geo.js?v=18', 'js/quiz.js?v=18', 'js/store.js?v=18', 'js/progress.js?v=18', 'js/repeat.js?v=18',
  'js/drive.js?v=18', 'js/drivemode.js?v=18', 'js/map3d.js?v=18', 'js/labels.js?v=18', 'js/game.js?v=18', 'js/gamemode.js?v=18', 'js/overview.js?v=18', 'js/zoomctl.js?v=18', 'js/restrict.js?v=18', 'js/navi.js?v=18', 'js/sat.js?v=18', 'js/puzzle-logic.js?v=18', 'js/puzzle-index.js?v=18', 'js/puzzle.js?v=18', 'js/controls.js?v=18', 'js/quizmode.js?v=18', 'js/ui.js?v=18', 'js/horgen.js?v=18', 'js/horgenmode.js?v=18',
  'vendor/maplibre/maplibre-gl.css?v=18', 'vendor/maplibre/maplibre-gl.js?v=18',
  'data/routes-ab.json?v=18', 'data/horgen.json?v=18', 'data/horgen-geo.json?v=18', 'data/horgen-poi.json?v=18', 'data/horgen-hausnummern.json?v=18', 'data/pairs.json?v=18', 'data/graph.json?v=18', 'data/noentry.json?v=18', 'data/regions.json?v=18', 'data/regions-zh.json?v=18', 'data/regions-zg.json?v=18', 'data/regions-sg.json?v=18', 'data/regions-sz.json?v=18', 'data/regions-ch.json?v=18',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('taxi-lernkarte-shell-') && k !== SHELL) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname === 'tile.openstreetmap.org') return e.respondWith(tile(req, TILES, MAX_TILES));
  if (url.hostname === 'wmts.geo.admin.ch') return e.respondWith(tile(req, STILES, MAX_STILES));   // Satellit (swisstopo): nur angesehene Kacheln, max. 400, 7 Tage
  if (url.hostname === 'tiles.openfreemap.org') {
    const isTile = /\.(pbf|png)$/.test(url.pathname) && /^\/(planet|natural_earth)\//.test(url.pathname);
    return e.respondWith(isTile ? tile(req, VTILES, MAX_VTILES) : networkFirst(req));   // Stil/TileJSON/Schriften: aktuell bevorzugen
  }
  // Puzzle-Gebiete (Bezirke von ZH/ZG/SZ): nur der gewaehlte Bezirk wird geladen und danach fuer offline gemerkt (je 5-45 KB gzip).
  if (url.origin === location.origin && url.pathname.includes('/data/pz/')) {
    return e.respondWith(caches.match(req).then((r) => r || fetch(req).then((res) => { if (res.ok) { const c = res.clone(); caches.open(SHELL).then((ch) => ch.put(req, c)); } return res; })));
  }
  if (url.origin !== location.origin) return; // alles andere (z. B. Nominatim) nie anfassen
  if (req.mode === 'navigate' || req.destination === 'document') return e.respondWith(page(req));
  e.respondWith(caches.match(req).then((r) => r || fetch(req)));
});

/** Welche HTML-Seite gehört zu dieser Navigation? */
function shellName(req) {
  const path = new URL(req.url).pathname;
  return /(?:^|\/)puzzle\.html$/.test(path) ? 'puzzle.html' : 'index.html';
}

/** HTML zuerst aus dem Netz, offline die richtige zwischengespeicherte Seite (nicht immer index.html). */
async function page(req) {
  const name = shellName(req);
  try {
    const res = await fetch(req);
    if (res && res.ok) {
      const cache = await caches.open(SHELL);
      await cache.put(name, res.clone());
      return res;
    }
  } catch { /* offline oder Netzfehler */ }
  return (await caches.match(name)) || (await caches.match(req)) || Response.error();
}

async function stamp(res) { // Zeitstempel in die zwischengespeicherte Antwort schreiben
  const h = new Headers(res.headers); h.set('x-cached-at', String(Date.now()));
  return new Response(await res.blob(), { status: res.status, statusText: res.statusText, headers: h });
}

async function tile(req, name, max) {
  const cache = await caches.open(name);
  const hit = await cache.match(req);
  if (hit && Date.now() - Number(hit.headers.get('x-cached-at') || 0) < TILE_MAX_AGE_MS) return hit;
  try {
    const res = await fetch(req);
    if (res.ok && res.type !== 'opaque') {
      await cache.put(req, await stamp(res.clone()));
      const keys = await cache.keys();
      if (keys.length > max) await Promise.all(keys.slice(0, keys.length - max + 40).map((k) => cache.delete(k)));
    }
    return res;
  } catch {
    return hit || Response.error(); // offline und nie gesehen: leere Kachel
  }
}

async function networkFirst(req) {
  const cache = await caches.open(VTILES);
  try {
    const res = await fetch(req);
    if (res.ok && res.type !== 'opaque') await cache.put(req, await stamp(res.clone()));
    return res;
  } catch {
    return (await cache.match(req)) || Response.error();
  }
}
