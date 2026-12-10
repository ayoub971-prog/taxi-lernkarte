// Lernset «Bezirk Horgen» in der App: Gemeinde-Liste, Abzeichen und hervorgehobene Strassen auf der Karte, Quiz.
// Logik ohne Browser: horgen.js. Daten: data/horgen*.json (© OpenStreetMap-Mitwirkende, ODbL).
// Nutzt vorhandene Bausteine: Pins (renderMarkers), Quiz-Karte und Wo-/Name-Quiz (quizmode.js), Lernstand (progress.js, localStorage).
import { PLACES } from './places.js?v=22';
import { distanceM, formatDistance } from './geo.js?v=22';
import * as progress from './progress.js?v=22';
import { shuffle } from './quiz.js?v=22';
import * as H from './horgen.js?v=22';
import { $, el, toast } from './ui.js?v=22';

export function initHorgen(ctx) {
  const { L, map, store } = ctx;
  let data = null, set = null, geo = null, poi = null, houses = null, houseAt = null;
  const gemIdx = {};
  const ready = fetch('data/horgen.json?v=22').then((r) => r.json()).then((d) => {
    data = d; set = H.buildSet(d, PLACES);
    d.gemeinden.forEach((g, i) => { gemIdx[g.id] = i; });
    d.strassen.forEach((s) => { s.color = H.streetColor(gemIdx[s.gem], d.strassen.filter((x) => x.gem === s.gem).indexOf(s)); });
    ctx.refresh();
    renderFilter();
  }).catch(() => { /* ohne Daten bleibt der Rest der App unveraendert */ });
  let geoP = null, poiP = null, houseP = null;
  const loadGeo = () => (geoP ??= fetch('data/horgen-geo.json?v=22').then((r) => r.json()).then((g) => { geo = g; }).catch(() => { geoP = null; }));
  const loadPoi = () => (poiP ??= fetch('data/horgen-poi.json?v=22').then((r) => r.json()).then((g) => { poi = g.poi; }).catch(() => { poiP = null; }));
  const loadHouses = () => (houseP ??= fetch('data/horgen-hausnummern.json?v=22').then((r) => r.json()).then((g) => { houses = H.unpackHouses(g); houseAt = H.houseIndex(houses); }).catch(() => { houseP = null; }));

  // ------------------------------------------------------------ Einstellungen (localStorage ueber store)
  const cfg = () => store.state.settings;
  const streetsOn = () => cfg().hgStreets !== false;
  const housesOn = () => cfg().hgHouses !== false;
  const catOn = (id) => (cfg().hgCats && id in cfg().hgCats ? !!cfg().hgCats[id] : H.CAT_BY_ID[id].on);
  const setCat = (id, v) => store.setSetting('hgCats', { ...(cfg().hgCats || {}), [id]: v });
  const gemName = (id) => (set ? set.gemName[id] : id);
  const normal2d = () => ctx.mode === 'normal' && !ctx.gl?.active;

  // ------------------------------------------------------------ Ebenen auf der Karte
  const pane = (name, z, none) => { const p = map.createPane(name); p.style.zIndex = z; if (none) p.style.pointerEvents = 'none'; };
  pane('hgStreets', 450); pane('hgStreetLbl', 455, true); pane('hgNr', 460); pane('hgHi', 470); pane('hgHiLbl', 475, true); pane('hgBadges', 580);
  const streetGroup = L.layerGroup(), labelGroup = L.layerGroup(), nrGroup = L.layerGroup(), badgeGroup = L.layerGroup(), hl = L.layerGroup().addTo(map);
  let hiIds = new Set();
  const chainsOf = (id) => geo?.ketten?.[id] || [];
  const streetById = (id) => data?.strassen.find((s) => s.id === id);
  const lengthText = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${m} m`);

  function streetPopup(s) {
    const m = progress.mastery(store.state.progress, H.KEY.str(s.id));
    return el('div', {}, el('b', {}, s.name), el('br'), `${gemName(s.gem)} · ${lengthText(s.laengeM)}`, el('br'),
      el('small', {}, `Lernstand: ${{ rot: 'noch schwach', gelb: 'unterwegs', gruen: 'sicher' }[m]}`));
  }

  function drawStreets() {
    streetGroup.clearLayers();
    if (!data || !geo) return;
    for (const s of data.strassen) {
      const ch = chainsOf(s.id); if (!ch.length) continue;
      L.polyline(ch, { pane: 'hgStreets', color: s.color, weight: H.STREET_WEIGHT, opacity: H.STREET_OPACITY, lineCap: 'round', lineJoin: 'round', interactive: false, className: 'hg-street' }).addTo(streetGroup);
      // breite, fast unsichtbare Tippflaeche (Finger), zeigt Name und Gemeinde
      const hit = L.polyline(ch, { pane: 'hgStreets', color: '#000', weight: 26, opacity: 0.01, interactive: true, className: 'hg-street-hit' });
      hit.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        const near = houseAt ? H.nearestHouse(houseAt, e.latlng.lat, e.latlng.lng, 45) : null;
        const node = streetPopup(s);
        if (near) node.append(el('br'), el('span', {}, 'hier Nr. ' + near.n));
        L.popup({ maxWidth: 260 }).setLatLng(e.latlng).setContent(node).openOn(map);
      });
      hit.addTo(streetGroup);
    }
  }
  function drawLabels() {
    labelGroup.clearLayers();
    if (!data || !geo || !streetsOn() || map.getZoom() < H.LABEL_ZOOM) return;
    const z = map.getZoom(), b = map.getBounds().pad(0.08), sp = H.labelSpacingM(z);
    const items = [];
    for (const s of data.strassen) {
      if (hiIds.has(s.id)) continue; // hervorgehobene Strasse hat eigene, rote Namen
      const ch = chainsOf(s.id); if (!ch.length) continue;
      for (const pt of H.sampleAlong(ch, sp)) {
        if (!b.contains([pt.lat, pt.lng])) continue;
        const xy = map.latLngToContainerPoint([pt.lat, pt.lng]);
        items.push({ x: xy.x, y: xy.y, w: s.name.length * 9.6 + 8, h: 20, deg: pt.deg, prio: -s.laengeM, s, pt });
      }
    }
    for (const it of H.thinBoxes(items, 6)) {
      L.marker([it.pt.lat, it.pt.lng], { pane: 'hgStreetLbl', interactive: false, keyboard: false,
        icon: L.divIcon({ className: 'hg-lbl-wrap', html: `<span class="hg-lbl" style="--rot:${it.pt.deg}deg">${it.s.name}</span>`, iconSize: [0, 0] }) }).addTo(labelGroup);
    }
  }

  function housePopup(h) {
    return el('div', {}, el('b', {}, `${h.str} ${h.n}`), el('br'), gemName(h.gem) + (h.end ? ' · Anfang/Ende' : ''));
  }
  function drawHouses() {
    nrGroup.clearLayers();
    if (!housesOn() || !houseAt || map.getZoom() < H.HOUSE_ZOOM) return;
    const b = map.getBounds().pad(0.04);
    const list = houseAt(b.getSouth(), b.getWest(), b.getNorth(), b.getEast());
    const items = [];
    for (const h of list) {
      const xy = map.latLngToContainerPoint([h.la, h.lo]);
      const end = !!h.end;
      items.push({ x: xy.x, y: xy.y, w: String(h.n).length * (end ? 8.2 : 7.4) + (end ? 10 : 4), h: end ? 16 : 13, deg: 0, prio: end ? 0 : 2, house: h });
    }
    const kept = H.thinBoxes(items, 3).slice(0, 350);
    for (const it of kept) {
      const mk = L.marker([it.house.la, it.house.lo], { pane: 'hgNr', keyboard: false, zIndexOffset: it.house.end ? 200 : 0,
        icon: L.divIcon({ className: 'hg-nr-wrap', iconSize: [0, 0],
          html: `<span class="hg-nr${it.house.end ? ' end' : ''}">${it.house.n}</span>` }) });
      mk.bindPopup(() => housePopup(it.house), { maxWidth: 240 });
      mk.addTo(nrGroup);
    }
  }

  const badgeIcon = (c) => L.divIcon({ className: '', iconSize: [36, 36], iconAnchor: [18, 18], popupAnchor: [0, -14],
    html: `<div class="hbadge" data-c="${c.id}" style="--hb:${c.color};--hbg:${c.bg}"><span>${c.code}</span></div>` });
  function badgePopup(p) {
    const c = H.CAT_BY_ID[p.c];
    const adr = p.a || (houseAt ? (() => { const h = H.nearestHouse(houseAt, p.la, p.lo, 40); return h ? `${h.str} ${h.n}` : ''; })() : '');
    return el('div', {}, el('b', {}, p.n), el('br'), `${c.label} · ${gemName(p.g)}`, adr ? el('br') : null, adr || null);
  }
  const badgeMarkers = new Map();   // OSM-Objekt -> Marker (bleibt stehen, damit ein offenes Popup beim Verschieben nicht schliesst)
  let openBadge = null;
  function drawBadges() {
    const z = map.getZoom();
    const clear = () => { badgeGroup.clearLayers(); badgeMarkers.clear(); };
    if (!poi || !data || z < H.BADGE_ZOOM) return clear();
    const b = map.getBounds().pad(0.08);
    const items = [];
    // sichtbare Pins (44x48, Spitze unten) werden nicht ueberdeckt; Orte, die schon als Pin da sind, bekommen kein Abzeichen
    const pins = ctx.mode === 'normal' ? ctx.visiblePlaces().map((q) => ({ q, pt: map.latLngToContainerPoint([q.lat, q.lng]) })) : [];
    for (const p of poi) {
      if (!catOn(p.c) || !b.contains([p.la, p.lo])) continue;
      const pt = map.latLngToContainerPoint([p.la, p.lo]);
      if (pins.some(({ q, pt: c }) => Math.abs(pt.x - c.x) < 38 && pt.y > c.y - 62 && pt.y < c.y + 16
        || distanceM({ lat: q.lat, lng: q.lng }, { lat: p.la, lng: p.lo }) < 45)) continue;
      items.push({ x: pt.x, y: pt.y, prio: p.o === openBadge ? -2 : H.CAT_BY_ID[p.c].prio, p });
    }
    const kept = H.thin(items, H.badgeSpacing(z), 90).filter((k) => !k.pin);
    const keepKeys = new Set(kept.map((k) => k.p.o));
    for (const [k, mk] of badgeMarkers) if (!keepKeys.has(k)) { badgeGroup.removeLayer(mk); badgeMarkers.delete(k); }
    for (const k of kept) {
      if (badgeMarkers.has(k.p.o)) continue;
      const mk = L.marker([k.p.la, k.p.lo], { pane: 'hgBadges', icon: badgeIcon(H.CAT_BY_ID[k.p.c]), title: k.p.n, keyboard: false });
      mk.bindPopup(() => badgePopup(k.p), { maxWidth: 260 });
      mk.on('popupopen', () => { openBadge = k.p.o; }); mk.on('popupclose', () => { if (openBadge === k.p.o) openBadge = null; });
      mk.addTo(badgeGroup); badgeMarkers.set(k.p.o, mk);
    }
  }

  /** Alle Horgen-Ebenen neu aufbauen (Modus, Zoom, Filter). Nur auf der normalen 2D-Karte sichtbar. */
  function render() {
    const on = normal2d();
    $('#horgen-tools').hidden = !on;
    if (!on) { for (const g of [streetGroup, labelGroup, nrGroup, badgeGroup]) if (map.hasLayer(g)) map.removeLayer(g); if (!on && ctx.mode === 'normal') hl.clearLayers(); return; }
    const z = map.getZoom();
    const wantStreets = streetsOn() && z >= H.STREET_ZOOM, wantBadges = z >= H.BADGE_ZOOM && H.CATS.some((c) => catOn(c.id));
    const wantHouses = housesOn() && z >= H.HOUSE_ZOOM;
    if (wantStreets && !geo) loadGeo().then(() => { drawStreets(); render(); });
    if (wantBadges && !poi) loadPoi().then(render);
    if ((wantHouses || z >= H.HOUSE_ZOOM - 0.5) && !houses) loadHouses().then(render);
    if (wantStreets && map.hasLayer(streetGroup) === false) map.addLayer(streetGroup);
    if (!wantStreets && map.hasLayer(streetGroup)) map.removeLayer(streetGroup);
    for (const g of [labelGroup, nrGroup, badgeGroup]) if (!map.hasLayer(g)) map.addLayer(g);
    if (wantStreets && geo && !streetGroup.getLayers().length) drawStreets();
    drawLabels(); drawHouses(); drawBadges();
    ctx.layoutLabels?.();
  }
  map.on('zoomend moveend', render);
  ctx.viewListeners.push(render);

  // ---------- Hervorhebung (Strasse aus der Liste, Quiz-Antwort)
  function highlight(ids, { fit = true, labels = true } = {}) {
    hl.clearLayers();
    hiIds = new Set(ids);
    const all = [];
    const z = map.getZoom();
    const items = [];
    for (const id of ids) {
      const s = streetById(id), ch = chainsOf(id); if (!s || !ch.length) continue;
      L.polyline(ch, { pane: 'hgHi', color: '#fff', weight: 14, opacity: 0.85, lineCap: 'round', interactive: false }).addTo(hl);
      L.polyline(ch, { pane: 'hgHi', color: '#e53935', weight: 8, opacity: 0.85, lineCap: 'round', lineJoin: 'round', interactive: false, className: 'hg-hi' }).addTo(hl);
      if (labels) {
        const pts = H.sampleAlong(ch, H.labelSpacingM(Math.max(z, 14)));
        for (const pt of pts) items.push({ x: 0, y: 0, w: s.name.length * 10 + 8, h: 22, deg: pt.deg, prio: -s.laengeM, s, pt });
      }
      all.push(...ch.flat());
    }
    if (fit && all.length) map.fitBounds(L.latLngBounds(all), { padding: [50, 50], maxZoom: 16, animate: false });
    // nach fitBounds Zoom neu, Punkte in Bildschirmkoordinaten, ohne Ueberlappung
    if (labels && items.length) {
      const z2 = map.getZoom();
      const items2 = [];
      for (const it of items) {
        const xy = map.latLngToContainerPoint([it.pt.lat, it.pt.lng]);
        items2.push({ ...it, x: xy.x, y: xy.y, w: it.s.name.length * 10.5 + 8 });
      }
      for (const it of H.thinBoxes(items2, 4)) {
        L.marker([it.pt.lat, it.pt.lng], { pane: 'hgHiLbl', interactive: false, keyboard: false,
          icon: L.divIcon({ className: 'hg-lbl-wrap', html: `<span class="hg-lbl hi" style="--rot:${it.pt.deg}deg">${it.s.name}</span>`, iconSize: [0, 0] }) }).addTo(hl);
      }
      void z2;
    }
    drawLabels();
    return all.length > 0;
  }
  const clearHighlight = () => { hl.clearLayers(); hiIds = new Set(); drawLabels(); };

  // ------------------------------------------------------------ Filter und Legende (auf der Karte)
  function renderFilter() {
    const box = $('#horgen-cats'); if (!box) return;
    box.replaceChildren(...H.CATS.map((c) => el('button', { class: 'hg-cat', type: 'button', 'data-c': c.id, 'aria-pressed': String(catOn(c.id)),
      onclick: (e) => { setCat(c.id, !catOn(c.id)); e.currentTarget.setAttribute('aria-pressed', String(catOn(c.id))); render(); } },
    el('span', { class: 'hbadge sample', style: `--hb:${c.color};--hbg:${c.bg}` }, el('span', {}, c.code)), el('span', { class: 'hg-cat-name' }, c.label))));
    $('#hf-streets').checked = streetsOn();
    if ($('#hf-housenr')) $('#hf-housenr').checked = housesOn();
    $('#hf-ziele').checked = String(ctx.filter.stufe).startsWith('horgen');
  }
  $('#btn-horgen').addEventListener('click', () => {
    const f = $('#horgen-filter'); f.hidden = !f.hidden;
    $('#btn-horgen').setAttribute('aria-pressed', String(!f.hidden));
    if (!f.hidden) { renderFilter(); loadGeo(); loadPoi(); loadHouses(); }
  });
  $('#hf-close').addEventListener('click', () => { $('#horgen-filter').hidden = true; $('#btn-horgen').setAttribute('aria-pressed', 'false'); });
  $('#hf-streets').addEventListener('change', (e) => { store.setSetting('hgStreets', e.target.checked); render(); });
  $('#hf-housenr')?.addEventListener('change', (e) => { store.setSetting('hgHouses', e.target.checked); if (e.target.checked) loadHouses().then(render); else render(); });
  $('#hf-ziele').addEventListener('change', (e) => { ctx.setFilter(e.target.checked ? 'horgen' : 'alle', false); if (e.target.checked && set) map.fitBounds(L.latLngBounds(set.pool.map((p) => [p.lat, p.lng])), { padding: [40, 40] }); });
  $('#hf-open').addEventListener('click', () => openPanel());
  map.on('click', () => { /* ein Tipp ins Leere schliesst Popups (Leaflet) */ });

  // ------------------------------------------------------------ Panel «Bezirk Horgen» (Liste je Gemeinde, Quiz-Knoepfe)
  const sel = () => ($('#hg-gem').value ? 'horgen:' + $('#hg-gem').value : 'horgen');
  const count = () => Number($('#hg-count').value);
  async function openPanel(gem) {
    await ready; if (!data) return toast('Die Horgen-Daten konnten nicht geladen werden.');
    ctx.showView('horgen');
    if (gem) $('#hg-gem').value = gem;
    renderPanel();
  }
  function gemBounds(gem) {
    const pts = set.pool.filter((p) => !gem || set.gemOfPlace[p.id] === gem).map((p) => [p.lat, p.lng]);
    for (const s of data.strassen) if (!gem || s.gem === gem) pts.push([s.bbox[0], s.bbox[1]], [s.bbox[2], s.bbox[3]]);
    return L.latLngBounds(pts);
  }
  const bar = (label, s) => {
    const w = (n) => `${s.n ? (n / s.n) * 100 : 0}%`;
    return el('div', { class: 'prog' }, el('span', { class: 'lab' }, label),
      el('span', { class: 'bar' }, el('i', { class: 'g', style: `width:${w(s.gruen)}` }), el('i', { class: 'y', style: `width:${w(s.gelb)}` }), el('i', { class: 'r', style: `width:${w(s.rot)}` })),
      el('span', { class: 'pct' }, `${s.pct} %`));
  };
  const statusChip = (st) => (st === 'korrigiert' ? el('span', { class: 'hg-tag kor' }, 'korrigiert') : st === 'ergaenzt' ? el('span', { class: 'hg-tag neu' }, 'neu ergänzt') : null);

  function showZiel(p) {
    ctx.setFilter(set.gemOfPlace[p.id] ? 'horgen:' + set.gemOfPlace[p.id] : 'horgen', false); ctx.flyToPlace(p);
  }
  async function showStreet(s) {
    await loadGeo(); ctx.showView('karte');
    ctx.setFilter('horgen:' + s.gem, false);
    setTimeout(() => { highlight([s.id]); L.popup({ maxWidth: 260 }).setLatLng(s.lbl).setContent(streetPopup(s)).openOn(map); }, 80);
  }
  function learnOnMap(gem) {
    ctx.setFilter(gem ? 'horgen:' + gem : 'horgen', false); ctx.setLabels(true); ctx.showView('karte');
    store.setSetting('hgStreets', true); clearHighlight();
    setTimeout(() => { map.fitBounds(gemBounds(gem), { padding: [30, 30], maxZoom: 14 }); render(); }, 60);
  }

  function renderPanel() {
    const prog = store.state.progress, gem = $('#hg-gem').value || null;
    const sum = progress.summary(H.learnItems(data, set, gem), prog);
    $('#hg-sum').replaceChildren(bar(`${gem ? gemName(gem) : 'Ganzer Bezirk'} · ${sum.gruen}/${sum.n} sicher`, sum));
    const list = $('#hg-list'); list.replaceChildren();
    for (const g of data.gemeinden) {
      const zs = set.pool.filter((p) => set.gemOfPlace[p.id] === g.id), ss = data.strassen.filter((s) => s.gem === g.id);
      const gs = progress.summary(H.learnItems(data, set, g.id), prog);
      const d = el('details', { class: 'hg-gem', ...(g.order === 1 ? { open: true } : {}), 'data-gem': g.id },
        el('summary', {}, el('b', {}, `${g.order}. ${g.name}`), el('span', { class: 'hg-sub' }, `${zs.length} Ziele · ${ss.length} Strassen · ${gs.pct} % sicher`)),
        el('p', { class: 'hint' }, g.note),
        el('button', { class: 'btn', type: 'button', onclick: () => learnOnMap(g.id) }, `📖 ${g.name} auf der Karte lernen`),
        el('h3', {}, 'Ziele'),
        el('ul', { class: 'list' }, zs.map((p) => el('li', {}, el('button', { class: 'item', type: 'button', onclick: () => showZiel(p) },
          el('span', { class: `dot ${progress.mastery(prog, p.id)}` }),
          el('span', {}, el('span', { class: 'name' }, p.name), el('span', { class: 'sub' }, [p.type, p.address ? p.address.replace(`, ${g.name}`, '') : ''].filter(Boolean).join(' · ')), statusChip(data.ziele.find((z) => z.id === p.id)?.status)))))),
        el('h3', {}, 'Strassen'),
        el('ul', { class: 'list' }, ss.map((s) => el('li', {}, el('button', { class: 'item', type: 'button', onclick: () => showStreet(s) },
          el('span', { class: `dot ${progress.mastery(prog, H.KEY.str(s.id))}` }),
          el('span', {}, el('span', { class: 'name' }, s.name), el('span', { class: 'sub' }, `${lengthText(s.laengeM)}${H.isUniqueStreet(s) ? ' · nur hier' : ' · gibt es auch in anderen Gemeinden'}`)))))));
      list.append(d);
    }
    const con = el('details', { class: 'hg-gem' }, el('summary', {}, el('b', {}, 'Verbindungen'), el('span', { class: 'hg-sub' }, `${data.verbindungen.length} Strecken`)),
      el('ul', { class: 'list hg-con' }, data.verbindungen.map((c) => el('li', {}, el('div', { class: 'item static' }, el('span', { class: `dot ${progress.mastery(prog, H.KEY.con(c.id))}` }),
        el('span', {}, el('span', { class: 'name' }, `${c.von} → ${c.nach}`), el('span', { class: 'sub' }, `über ${c.antwort.join(' oder ')}`), el('span', { class: 'sub' }, c.note)))))));
    list.append(con);
    const kor = $('#hg-kor'); kor.replaceChildren(el('summary', {}, `Was an Ayoubs Liste geändert wurde (${data.korrekturen.length})`),
      el('ul', {}, data.korrekturen.map((k) => el('li', {}, el('b', {}, { gestrichen: 'Gestrichen: ', korrigiert: 'Korrigiert: ', ergaenzt: 'Ergänzt: ', ok: 'Geprüft: ' }[k.art] + k.was + '. '), k.text))));
    $('#hg-src').textContent = `Daten: © OpenStreetMap-Mitwirkende (ODbL), Stand ${data.fetched}. Gemeinden, Spitäler und Gemeindehäuser zusätzlich auf den offiziellen Seiten geprüft.`;
  }
  $('#hg-gem').addEventListener('change', () => data && renderPanel());
  $('#hg-back').addEventListener('click', () => ctx.showView('quiz'));
  $('#btn-horgen-open').addEventListener('click', () => openPanel());
  $('#hg-lernen').addEventListener('click', () => learnOnMap($('#hg-gem').value || null));
  $('#hg-wo').addEventListener('click', () => ctx.quiz.startQuiz('ueben_wo', sel(), count()));
  $('#hg-name').addEventListener('click', () => ctx.quiz.startQuiz('ueben_name', sel(), count()));
  $('#hg-gemq').addEventListener('click', () => startCustom('gem'));
  $('#hg-str').addEventListener('click', () => startCustom('str'));
  $('#hg-con').addEventListener('click', () => startCustom('con'));

  // ------------------------------------------------------------ Quiz: Gemeinde / Strasse zeigen / Verbindung
  const ui = ctx.quiz.ui;
  let run = null;
  ctx.quiz.onStop(() => { run = null; clearHighlight(); });

  async function startCustom(kind) {
    await ready; if (!data) return toast('Die Horgen-Daten konnten nicht geladen werden.');
    await loadGeo(); if (!geo) return toast('Die Strassen konnten nicht geladen werden.');
    const gem = $('#hg-gem').value || null;
    let pool;
    if (kind === 'gem') pool = H.gemItems(data, set).filter((x) => !gem || x.gem === gem);
    else if (kind === 'str') pool = H.strItems(data, set.gemName, gem);
    else pool = H.conItems(data).filter((x) => !gem || x.c.gems.includes(gem));
    if (!pool.length) return toast('Dafür gibt es in dieser Auswahl keine Fragen.');
    const n = count();
    const items = progress.pickWeighted(pool, store.state.progress, n > 0 ? n : pool.length);
    run = { kind, gem, n, items, i: 0, results: [], answered: false };
    ui.begin(); showQ();
  }
  const record = (id, ok, name) => { store.mutateProgress((pr) => progress.answer(pr, id, ok)); run.results.push({ id, name, correct: ok }); };
  const nextBtn = () => el('button', { class: 'btn primary', type: 'button', onclick: () => { run.i += 1; run.i >= run.items.length ? finish() : showQ(); } }, run.i + 1 >= run.items.length ? 'Ergebnis' : 'Weiter');
  const label = () => `Frage ${run.i + 1} von ${run.items.length}`;

  function showQ() {
    ui.overlay.clearLayers(); ctx.onMapClick = null; clearHighlight();
    const it = run.items[run.i]; run.answered = false;
    if (run.kind === 'gem') {
      ui.setBanner(it.text, 'Wähle die Gemeinde');
      map.fitBounds(gemBounds(null), { paddingTopLeft: [20, 100], paddingBottomRight: [20, 20], animate: false });
      const row = el('div', { class: 'opts' }, H.gemOptions(data, it.gem).map((o) => el('button', { class: 'opt', type: 'button', 'data-id': o.id, onclick: (e) => onGem(o, e.currentTarget) }, o.label)));
      ui.showCard(ui.head(label()), el('div', { class: 'qtext' }, it.text), row);
    } else if (run.kind === 'str') {
      ui.setBanner(it.text, 'Tippe auf die Strasse');
      const g = it.s.gem;
      map.fitBounds(gemBounds(g), { paddingTopLeft: [20, 100], paddingBottomRight: [20, 20], animate: false });
      ui.showCard(ui.head(label()), el('div', { class: 'qtext' }, 'Tippe auf die Karte.'));
      ctx.onMapClick = onTap;
    } else {
      ui.setBanner(it.text, 'Wähle die Strasse');
      const row = el('div', { class: 'opts' }, H.conOptions(data, it.c).map((o) => el('button', { class: 'opt', type: 'button', 'data-id': o.id, 'data-right': o.right ? '1' : '', onclick: (e) => onCon(o, e.currentTarget) }, o.label)));
      map.fitBounds(gemBounds(null), { paddingTopLeft: [20, 100], paddingBottomRight: [20, 20], animate: false });
      ui.showCard(ui.head(label()), el('div', { class: 'qtext' }, it.text), row);
    }
  }
  const opts = () => [...$('#quiz-card').querySelectorAll('.opt')];

  function onGem(o, btn) {
    if (!run || run.answered) return; run.answered = true;
    const it = run.items[run.i], ok = o.id === it.gem;
    record(it.id, ok, it.kind === 'ziel' ? it.p.name : it.s.name);
    opts().forEach((b) => { b.disabled = true; if (b.dataset.id === it.gem) b.classList.add('right'); });
    if (!ok) btn.classList.add('wrong');
    if (it.kind === 'strasse') highlight([it.s.id]);
    else L.marker([it.p.lat, it.p.lng], { icon: ctx.pinIcon(it.p, { cls: 'target' }), interactive: false }).addTo(ui.overlay), map.setView([it.p.lat, it.p.lng], 14, { animate: false });
    ui.banner().hidden = true;
    $('#quiz-card').append(el('div', { class: 'qfb ' + (ok ? 'good' : 'bad') }, ok ? 'Richtig!' : `Falsch – richtig ist ${gemName(it.gem)}.`), el('div', { class: 'row' }, nextBtn()));
  }

  function onTap(e) {
    if (!run || run.answered) return; run.answered = true; ctx.onMapClick = null;
    const it = run.items[run.i], s = it.s;
    const d = H.distToChains(e.latlng.lat, e.latlng.lng, chainsOf(s.id)), ok = d <= H.STREET_HIT_M;
    record(it.id, ok, s.name);
    L.marker(e.latlng, { icon: L.divIcon({ html: '<div class="tapdot"></div>', className: '', iconSize: [18, 18], iconAnchor: [9, 9] }), interactive: false }).addTo(ui.overlay);
    ui.banner().hidden = true;
    highlight([s.id], { fit: false });
    const ch = chainsOf(s.id).flat();
    map.fitBounds(L.latLngBounds([...ch, [e.latlng.lat, e.latlng.lng]]), { padding: [50, 50], maxZoom: 16, animate: false });
    ui.showCard(ui.head(label()), el('div', { class: 'qfb ' + (ok ? 'good' : 'bad') }, ok ? `Treffer! ${Math.round(d)} m neben der Strasse.` : `Daneben: ${formatDistance(d)} von der ${s.name} entfernt.`),
      el('div', { class: 'hint' }, `Die rote Linie ist die ${s.name} in ${gemName(s.gem)} (${lengthText(s.laengeM)}).`), el('div', { class: 'row' }, nextBtn()));
  }

  function onCon(o, btn) {
    if (!run || run.answered) return; run.answered = true;
    const it = run.items[run.i], ok = !!o.right;
    record(it.id, ok, `${it.c.von} → ${it.c.nach}`);
    opts().forEach((b) => { b.disabled = true; if (b.dataset.right) b.classList.add('right'); });
    if (!ok) btn.classList.add('wrong');
    highlight(H.conStreetIds(data, it.c));
    ui.banner().hidden = true;
    $('#quiz-card').append(el('div', { class: 'qfb ' + (ok ? 'good' : 'bad') }, ok ? 'Richtig!' : `Falsch – richtig: ${it.c.antwort.join(' oder ')}.`),
      el('div', { class: 'hint' }, it.c.note), el('div', { class: 'row' }, nextBtn()));
  }

  function finish() {
    ui.overlay.clearLayers(); ctx.onMapClick = null; ui.banner().hidden = true; clearHighlight();
    const n = run.results.length, right = run.results.filter((r) => r.correct).length, pct = n ? Math.round((right / n) * 100) : 0;
    const isBest = store.recordBest('horgen_' + run.kind, pct), wrong = run.results.filter((r) => !r.correct), again = { kind: run.kind };
    map.fitBounds(gemBounds(null), { padding: [30, 30], animate: false });
    ui.showCard(ui.head('Ergebnis'), el('div', { class: 'qtext' }, `${right} von ${n} richtig (${pct} %)${isBest ? ' – neuer Bestwert!' : ''}`),
      wrong.length ? el('div', {}, el('div', { class: 'hint' }, 'Nochmal anschauen:'), el('ol', {}, wrong.map((r) => el('li', {}, r.name)))) : el('div', { class: 'qfb good' }, 'Alles richtig!'),
      el('div', { class: 'row' }, el('button', { class: 'btn primary', type: 'button', onclick: () => startCustom(again.kind) }, 'Nochmal'), el('button', { class: 'btn', type: 'button', onclick: () => ctx.quiz.stop() }, 'Fertig')));
  }

  return {
    ready, render, renderPanel: () => data && renderPanel(), openPanel, highlight, clearHighlight, loadGeo, loadPoi, loadHouses,
    poolFor: (s) => (set ? H.poolFor(set, s) : []),
    gemOf: (p) => (set ? set.gemOfPlace[p.id] : null), gemName, isLoaded: () => !!data, data: () => data, poi: () => poi, geo: () => geo, houses: () => houses,
    summary: (gem) => (data ? progress.summary(H.learnItems(data, set, gem || null), store.state.progress) : null),
    state: () => ({ run }),
  };
}
