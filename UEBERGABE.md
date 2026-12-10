# Übergabe: Taxi-Lernkarte (Prompt für eine andere KI)

> Kopiere diese ganze Datei in ChatGPT, Claude, Gemini oder Copilot und hänge das Repo (oder die Dateien) an. Du bekommst dann eine KI, die das Projekt versteht und weiterbauen kann.

## 1. Deine Rolle und die Regeln

Du bist Entwickler:in für eine kleine, **kostenlose** Web-App. Halte dich an diese Regeln:

1. **Antworte in einfachem Deutsch** (Schweizer Schreibweise: **«ss» statt «ß»**, z. B. «Strasse», «gross»). Kurze Sätze, keine Fachwörter ohne Erklärung. Der Benutzer ist kein Programmierer.
2. **Keine Kosten.** Keine bezahlten Dienste, keine API-Schlüssel, keine Konten, keine Karten-Abos, keine Server. Nur was gratis und ohne Anmeldung geht.
3. **Keine KI in der App** (kein Chatbot, keine KI-Schnittstelle). Die App rechnet nur mit festem Code und Daten.
4. **Nichts kaputt machen:** Erst lesen, dann ändern. Vor jeder Änderung `npm test` laufen lassen, danach wieder. Alte Funktionen (Quiz, Prüfung, eigene Orte, Fahrmodus, Offline) müssen weiter gehen.
5. **Kein Build-Schritt, keine neuen Abhängigkeiten** (nur HTML, CSS, ES-Module). Fremde Bibliotheken liegen **lokal** in `vendor/`, nie von einem CDN.
6. **Quellen und Lizenzen** immer beachten und sichtbar angeben (OpenStreetMap, OpenFreeMap). **Keine Massen-Downloads** von Kartenkacheln.
7. Die App ist eine **Lernhilfe, kein Navi und kein Fahrtraining**. Das muss im Text so bleiben.
8. Nach jeder Änderung **Version erhöhen** (siehe Abschnitt 7), sonst sehen Handy und iPad die neue Version nicht.
9. Sag ehrlich, was du **nicht** testen konntest (echtes Samsung, echtes iPad).

## 1b. Stand: Fahrersicht an, 3D-Gebäude AUS, Fahrverbot-Markierung (Version 5), Navi-Look + Satellit (Version 6), Regionen-Puzzle (Version 7), weitere Karten + Schweiz (Version 8), kompaktes Handy-Layout (Version 9), Puzzle-Navigation in der Web-App (Version 10), Puzzle als eigene Startbildschirm-App (Version 11), Puzzle-Tab in der unteren Leiste (Version 12), lesbare Puzzle-Namen (Version 13), Bezirk Horgen (Version 15), Strassennamen und Hausnummern (Version 16), Puzzle Bezirk Horgen und Ortschaften (Version 17), Puzzle-Gebiete Zürich/Zug/Schwyz (Version 18), Puzzle-Neustart (Version 19)

* **Fokus-Modus beim Trainieren (Branch `feat/training-fokus` ab v21/main, lokal, nicht gepusht):** Ayoub: «unnötige Knöpfe transparent … maximales Display nutzen». Auf `training.html` gilt während einer laufenden Übungsrunde (`body[data-fokus="1"]`, gesetzt in `startSession`, beendet in `done` und `showStart`): die Kopfzeile `#tr-bar` (Zurück, Titel, Zähler, Ende) und die Karten-Knöpfe Luftbild, «Ganze Gegend» und Zoom +/− sind **ausgeblendet**. Sichtbar bleiben die Frage (etwas kompakter, 20 px), die Antwortknöpfe (mind. 48 px), «Weiter» und ein kleiner Knopf «✕ Ende» (`#tr-exit`, 52 px hoch) oben rechts auf der Karte, der zur Übersicht führt. Am Ende der Runde («Geschafft») und auf der Übersicht ist alles wieder normal. Optional: auf Android-Chrome mit Touch wird beim Start der Runde `requestFullscreen()` versucht (nur aus einem Tipp heraus); auf iPad/iPhone-Safari gibt es das nicht, dort bleibt es beim Ausblenden (sicherer Fallback). Safe-Area wird mit `env(safe-area-inset-*)` berücksichtigt. Handy 412×915: Karte während der Frage 652,5 → 724 px (+71,5 px). Altes Quiz in `index.html`: während einer Quiz-Runde (`#app[data-mode="quiz"]`, auch Horgen-Quiz und Prüfungsaufgabe) ist die untere Leiste ausgeblendet, «Beenden» in der Quiz-Karte 40 → 48 px; Karte 656,4 → 709,4 px (+53 px). Nach «Beenden»/«Fertig» ist die Leiste wieder da. Tests: neuer Schritt in `tests/browser-training.mjs`, Ergänzungen in `tests/browser-smoke.mjs`; der Satellit-Test läuft jetzt auf der Übersicht, `tests/browser-horgen.mjs` beendet die Runde vor dem nächsten Schritt.

* **Quiz-Karte kompakt (Branch `feat/quiz-kompakt` ab `feat/neuheiten`, lokal, noch nicht veröffentlicht):** Ayoub: «Die Schaltflächen sind zu gross». Die Quiz-Karte `#quiz-card` unten in der Haupt-App ist kompakter (nur `styles.css`): Antwortknöpfe `.opt` 56 → 52 px hoch (nie unter 48 px), Schrift 16 → 18 px, Abstand zwischen den Knöpfen 8 → 6 px, Innenabstand der Karte oben/unten 10 → 6 px, Abstand um die Frage-Zeile 6 → 3/4 px. Lange Namen brechen um statt abgeschnitten zu werden (Spalten gleich breit mit `minmax(0, 1fr)`, seitlicher Innenabstand 2 px, damit z. B. «Schönenbergstrasse» in eine Zeile passt). Gilt für alle Quiz-Arten mit dieser Karte (Welcher Ort, Wo ist, Prüfen, Horgen-Quiz). Fahrmodus (`#drive-q`), Puzzle, Trainingsseite und untere Leiste unverändert. Handy 412×915: Quiz-Karte 220,6 → 197,6 px, Karte sichtbar 633,4 → 656,4 px (+23 px). Version bleibt 20; beim Veröffentlichen zusammen mit Neuheiten auf 21 erhöhen.

* **Neuheiten (Branch `feat/neuheiten`, lokal, noch nicht veröffentlicht):** Die Trainingsseite `training.html` heisst jetzt «Neuheiten» (Überschrift «Neuheiten · Training», Titel «Neuheiten: Training»). Verhalten, Namen-Ansicht («Alle Ziele mit Namen» beim Start, während der Frage keine Zielnamen, nach der Antwort der Name, bei «Weiter» wieder weg) und der eigene Lernstand (`taxi-lernkarte-training-v1`) sind unverändert; der Link `training.html` funktioniert weiter, «← Zurück» führt zu `index.html`. Einstieg aus der App: eine hervorgehobene Karte `.card.neu-card` mit grossem Knopf `<a class="btn primary big neu-btn" href="training.html">🆕 Neuheiten</a>` (64 px hoch, 22 px Schrift) und dem Satz «Hier ist das neue Training …», **ganz oben im Bereich «Üben»** (`#btn-neuheiten-quiz`) und **ganz oben im Bereich «Mehr»** (`#btn-neuheiten-mehr`). Die untere Leiste bleibt bei 6 Knöpfen. Stil in `styles.css` (`.neu-card`, `.neu-btn`, `.neu-hint`). Alle Dateien standen schon im Service Worker (`index.html`, `training.html`, `training.css`, `js/training*.js`, `styles.css`), also offline nutzbar. Tests: `tests/neuheiten.test.mjs`, `tests/browser-neuheiten.mjs`. **Beim Veröffentlichen die Version von 20 auf 21 erhöhen** (`node tools/bump-version.mjs 21`), weil live Version 20 ist.

* **Puzzle-Neustart (ab Version 19):** Nach dem Lösen bleibt «Geschafft!» sichtbar (z-index 5000, auch nach Sichtbarkeitswechsel: `savePlayingProgress` überschreibt `finished: true` nicht mehr). Knöpfe «Nochmals» (`#pz-again`, mischt neu) und «Andere Karte» (`#pz-to-map`). Während des Spiels `#pz-restart` «Neu starten» in der unteren Leiste (sticky links, mind. 48 px). Dieselbe Karte erneut in der Auswahl wählen (`restart: true`, Fokus setzt die Auswahl kurz zurück) startet neu. Ein gespeichertes fertiges Puzzle ohne `finished` (alter Fehlerstand) zeigt beim Fortsetzen wieder «Geschafft!». Test: `tests/browser-puzzle-neustart.mjs`.

* **Puzzle-Gebiete Kanton Zürich, Zug, Schwyz (ab Version 18, enthält den Bezirk Horgen aus Version 17):** Ein einziger zusätzlicher Eintrag «Gemeinden, Orte …» in der Puzzle-Kartenauswahl (`group:gebiete`). Danach drei Auswahlfelder `#pz-sub-kanton` → `#pz-sub-bezirk` (bei Zug versteckt, `.solo`) → `#pz-sub-gemeinde` («Alle Gemeinden» oder eine Gemeinde). Karten-Ids: `gem-<kanton>-<bezirk>` (Gemeinden bzw. Kreise eines Bezirks) und `orte-<kanton>-<bezirk>-<gemeinde>`; sie werden aus dem Verzeichnis `js/puzzle-index.js` (ERZEUGT, `INDEX`) in `js/puzzle-logic.js` aufgebaut (`mapById`, `resolveMapId`, `GEBIET_IDS`, Ids aus Version 17 werden übersetzt). `MAPS` bleibt bei den 6 alten Karten. Pro Bezirk eine Datei `data/pz/<kanton>-<bezirk>.json` (`regions` = Gemeinden/Kreise, `orte[gemeinde]` = Ortschaften/Kreise, `ausgelassen`, `hinweise`, `licence`), erst beim Wählen geladen; der Service Worker merkt nur gewählte Bezirke (`/data/pz/`, nicht vorab). Zahlen: ZH 12 Bezirke/160 Gemeinden, ZG 11, SZ 6 Bezirke/30 Gemeinden; 16 Gemeinden-/Kreise-Puzzles, 86 Orte-Puzzles (ZH 63 inkl. Winterthur-Stadtkreise, ZG 7, SZ 16). Stadt Zürich = 12 Kreise (OSM admin_level 9, als Bezirk-Puzzle), Winterthur = 7 Stadtkreise statt Ortschaften. Regel: Gemeinde mit nur einer amtlichen Ortschaft → kein Orte-Puzzle; Bezirk mit nur einer Gemeinde → kein Gemeinden-Puzzle (SZ: Einsiedeln, Küssnacht nur Orte; Gersau nichts, keine Datei). Ruhige Palette `CALM` (6 Farben, pro Teil Feld `c`, Nachbarn verschieden), Namen nach v13 (20 px, schwarz, fett, weisses Schild + Farbstreifen); Namen der Vorschau werden bei ruhigen Karten gegeneinander verschoben (`nudgeLabels`, weicht Auswahl, Start-Knopf, Quellenangabe und Zoom aus). Bau: `tools/build-puzzle-gebiete.mjs` (siehe README). Quellen: OSM (ODbL) und swisstopo Ortschaftenverzeichnis (OGD). Tests: `tests/puzzle-gebiete.test.mjs`, `tests/browser-puzzle-kantone.mjs`. Grenzen: Ortschaften folgen den PLZ, nicht den Gemeindegrenzen (manche Gemeinden haben ein Teil mit Nachbarnamen, z. B. Oberägeri/Rothenthurm); die Flächen sind vereinfacht (ca. 20–30 m bzw. 13 m), nicht amtlich verbindlich. Der Branch `fix/puzzle-grenzen` (Ring-Fehler bei kurzen Ways) ist **nicht** gemerged und wartet auf Ayoub; der neue Bau-Code hat den Fehler nicht (Ways ab 2 Punkten). Die alten Bezirksringe in `data/regions-zh.json`/`regions-sz.json` (Bau mit dem Fehler, z. B. Gersau) werden nicht für die neuen Puzzles verwendet.

* **Strassennamen wiederholt und Hausnummern (ab Version 16):** Die Namen der wichtigen Strassen stehen ab Zoom 14 mehrfach entlang der Linie (Abstand je Zoom etwa 180–240 px, mindestens 280 m), 16 px, schwarz/fett, weisses Halo, ohne Überlappung. Ab Zoom 17 erscheinen die Hausnummern (klein, Anfang und Ende einer Strasse etwas grösser umrandet). Tipp auf eine Nummer oder eine Strasse zeigt die Adresse; Abzeichen bekommen die Adresse aus OSM oder der nächsten Nummer. Filter-Schalter «Hausnummern» (standardmässig an, Einstellung `hgHouses`). Daten: `data/horgen-hausnummern.json` (OSM, ODbL, `node tools/build-horgen-hausnummern.mjs`, nur sichtbarer Ausschnitt wird gezeichnet). OSM hat Lücken: nicht jede Nummer ist erfasst.

* **Bezirk Horgen (ab Version 15):** Lernliste von Ayoub (`/workspace/taxi-input/horgen-liste-ayoub.md`), gegen OSM/Overpass und offizielle Seiten geprüft, korrigiert und in die App eingebaut. **Warum Version 15:** Version 14 ist für den Grenzen-Fix (`fix/puzzle-grenzen`, Worktree `/workspace/taxi-lernkarte-grenzfix`, nicht gemerged, Ayoub: «warte») reserviert; dieser Zweig bleibt unberührt und gut mergebar (Konflikte höchstens bei den `?v=`-Zahlen: danach `node tools/bump-version.mjs 16` und neu testen). Ein Merge ändert `data/regions.json`; die Ziele werden mit den alten Grenzen zugeordnet, an der Grenze kann eine Zuordnung minimal abweichen (Test `horgen.test.mjs` zeigt es; ggf. `node tools/build-horgen.mjs` neu laufen lassen).
  * **Daten (OSM, ODbL, im Repo):** `data/horgen.json` (9 Gemeinden mit Reihenfolge, 55 Ziele mit Status `ok`/`korrigiert`/`ergaenzt`, 35 wichtige Strassen mit Länge, Beschriftungspunkt und Winkel, 11 Verbindungen, Korrekturliste, Quellenangabe), `data/horgen-geo.json` (Linien aller Wege je Strasse und Gemeinde, auf 3 m vereinfacht), `data/horgen-poi.json` (Abzeichen: ca. 28 Altersheime, 15 Hotels, 19 Bahnhöfe, 10 Gemeindehäuser, 10 Polizei, 3 Spitäler, 4 Einkauf, 1 Fähre, 95 Schulen). Geo und POI werden erst beim ersten Bedarf geladen.
  * **Neu bauen:** `node tools/build-horgen.mjs` (Overpass `overpass.openstreetmap.fr`, Zwischenspeicher `HORGEN_CACHE`, Standard `/tmp/horgen-cache`; `--discover` listet Strassennamen je Gemeinde). Von Hand gepflegt wird nur `tools/horgen-spec.mjs` (Gemeinden, Ziele, Strassen, Verbindungen, Korrekturen, `poiAus` = falsche OSM-Treffer). Die App fragt nie Overpass.
  * **Code:** `js/horgen.js` (reine Logik: Kategorien, Ausdünnen, Abstände, Auswahl, Fragen), `js/horgenmode.js` (Oberfläche: Panel «Bezirk Horgen» unter Üben, Knopf `#btn-horgen` oben links mit Filter/Legende, Strassen, Abzeichen, Quiz). Einbau in `app.js` über `ctx.horgen`; vorhandene Quiz-/Lernstand-Technik wird wiederverwendet (`quizmode.js` bekam `stopHooks`, `ui`, `onStop` und den Ablenker-Pool).
  * **Karte:** Abzeichen (runde Plaketten H, AH, Bahnhof, Hotel, Gemeindehaus, P, Einkauf, Fähre, Sch) ab Zoom 14, nach Dichte ausgedünnt (Mindestabstand nach Zoom, keine Überlappung, weichen Pins und Pin-Namen aus), Antippen zeigt Namen und Gemeinde, Kategorien im Filter ein/aus (Schule standardmässig aus). Wichtige Strassen ab Zoom 12 als pastellige Linien (6 Farben, 6 px, Deckkraft 0.5, Nachbarn abwechselnd), Name entlang der Linie ab Zoom 15, Antippen zeigt Name, Gemeinde, Länge; je Gemeinde zusammengefasst (gleiche «Seestrasse» in mehreren Gemeinden bleibt getrennt). Eigene Leaflet-Panes `hgStreets`, `hgHi`, Abzeichen-Gruppe diff-basiert (offene Popups bleiben).
  * **Üben:** «Wo liegt X?» und «Welcher Ort ist das?» (Ziele der Gemeinde oder des Bezirks), «In welcher Gemeinde …?» (nur eindeutige Strassen und Ziele, deren Name die Gemeinde nicht verrät), «Zeig mir die Y-Strasse» (Tipp auf die Karte, Strasse wird rot markiert), «Horgen nach Hirzel: über welche Strasse?» (4 Antworten, mehrere richtige Namen möglich, Strasse wird markiert). Lernstand im bestehenden localStorage-Objekt (`taxi-lernkarte-v1`) mit Schlüsseln `<ortid>`, `str:<id>`, `gem:<id>`, `con:<id>`; Einstellungen `hgStreets` (Strassen an/aus) und `hgCats` (Kategorien). Bestwerte `horgen_gem`, `horgen_str`, `horgen_con` unter «Mehr».
  * **Tests:** `tests/horgen.test.mjs` (15 Node-Tests: Daten, Korrekturen, Geometrie, POI, Logik), `tests/browser-horgen.mjs` (22 Schritte, 412×915 und Querformat, Screenshots nach `/workspace/taxi-shots/horgen/`), `tests/browser-map-layout.mjs` prüft zusätzlich, dass Horgen-Knopf und Filter nichts überdecken.
  * **Korrekturen an Ayoubs Liste** stehen in der App (Panel → «Korrekturen an der Liste») und in `data/horgen.json` (`korrekturen`): kein Spital Thalwil, kein Spital Wädenswil (seit 2005 zu), See-Spital Kilchberg als Spital zu (Sanatorium Kilchberg bleibt), Bahnhof «Langnau-Gattikon» liegt in Langnau, Burghalden in Richterswil, Hirzelstrasse in Wädenswil, Seeblickstrasse nur in Horgen, keine Bergstrasse in Wädenswil, keine Bahnhofstrasse in Adliswil, «Zentrum Oberdorf» nur als Parking, keine Reidbachhalle, Seebahnhöfe heissen nur «Horgen»/«Oberrieden», Sihlwald in Horgen. Bestätigt: See-Spital Horgen Asylstrasse 19, Gemeindehaus Horgen Bahnhofstrasse 10.

* **Lesbare Puzzle-Namen (ab Version 13):** Namen in Vorschau (`.pz-map-label`), Ablage, beim Ziehen und auf gelegten Teilen (`.pz-piece .nm`) sowie Slot-Namen: 20 px, schwarz, fett, weisses Schildchen und Halo. Schrift bleibt per `scale(1 / --pz-s)` bildschirmgross, auch wenn das Teil oder das Brett skaliert ist. Lange Namen umbrechen, dürfen über den Rand stehen. Kartenteil etwas entsättigt und aufgehellt. Ablage im Hochformat 112 px, Teile etwas grösser. Tests: `tests/browser-puzzle-labels.mjs` (412×915, alle sechs Karten).
* **Puzzle-Tab in der Leiste (ab Version 12):** `#btn-puzzle` ist ein gleichwertiger Tab in `#nav` (`<a class="nav-btn" href="puzzle.html">`, zwischen Üben und Fahren), nicht mehr in `#map-tools`. `showView` bindet nur `.nav-btn[data-view]`. Leiste mit sechs Tabs: auf 412×915 mind. 48 px hoch, ohne horizontalen Überlauf; im Querformat `--nav-h: 48px`. Tests: `tests/browser-map-layout.mjs` (Leiste, Zoom frei, iPad). Unter Üben und Mehr bleiben die Listen-Links.
* **Puzzle als eigene App (ab Version 11):** Der grosse rote `#btn-puzzle` unten links ist entfernt (überdeckte Leaflet-Zoom −). Einstieg auf der Karte: kleiner `.tool`-Knopf 🧩 «Puzzle» in `#map-tools` (rechts, gleicher Stil wie Standort/Satellit/Namen). Unter Üben und Mehr bleiben die bisherigen Listen-Links. Eigene PWA: `puzzle.webmanifest` (Name/short_name «Taxi-Puzzle», `start_url` `./puzzle.html?v=…`, `scope` `./puzzle.html`, `id` `./taxi-puzzle` — anders als die Haupt-App `id`/`scope` `./`). Icons `icons/puzzle.svg` / `puzzle-192.png` / `puzzle-512.png` / `puzzle-maskable-512.png`. `puzzle.html` verweist auf dieses Manifest und `apple-mobile-web-app-title` «Taxi-Puzzle». Service Worker speichert Manifest und Icons vor; Navigation-Fix aus Version 10 bleibt. «Zurück» (`#pz-back`) führt nach `index.html`. Tests: `tests/browser-map-layout.mjs` (keine Überlappung mit Zoom, Zoom klickbar, Link zur Puzzle-Seite), `tests/static.test.mjs` (Manifest getrennt). Anleitung «Taxi-Puzzle auf den Startbildschirm»: Abschnitt 6b.
* **Puzzle in der Web-App (ab Version 10):** Der Service Worker darf Navigationen zu `puzzle.html` nicht mit `index.html` beantworten (`sw.js` `shellName` / `page`: Netz zuerst, offline die richtige Seite). Sonst bleibt man in der installierten App auf der Hauptkarte. `puzzle.js` registriert denselben Service Worker. Regression: `tests/browser-puzzle-sw.mjs` (Klick von der Karte, Touch auf «Zum Puzzle machen», alle Karten im Auswahlfeld, Offline, Upgrade vom alten SW).
* **Kompaktes Puzzle-Layout (ab Version 9):** Im Hochformat (Ziel: Karte ≥ 75 % der Höhe). Kartenwahl als `<select id="pz-map-select">` in der Kopfzeile (mind. 48 px), Hinweis `#pz-info` / `#pz-tip`, Quellenangabe `#pz-copy` als Overlay auf der Karte, schwebender `#pz-start`. Puzzle-Modus: flachere Teileablage (100 px) und eine Werkzeugzeile ohne Umbruch. Zoom-Knöpfe 40 px (Pinch bleibt). Querformat und iPad: Karte ebenfalls vollflächig, kein seitliches Textfeld mehr. Tests in `tests/browser-puzzle.mjs` (412×915 und iPad 1024×768).
* **Weitere Puzzle-Karten (ab Version 8): Auswahl oben auf `puzzle.html` (`#pz-maps`): Lerngebiet (Standard, unverändert) plus Kanton Zürich (12 Bezirke), Kanton Zug (11 Gemeinden), Kanton St. Gallen (8 Wahlkreise), Kanton Schwyz (6 Bezirke), Schweiz – Kantone (26). Daten in `data/regions-zh.json` usw., erst beim Auswählen geladen (`js/puzzle.js` `selectMap` / `loadMapData`). Katalog, Beschriftung (`pieceLabel`: Kantone Kürzel + Name je nach Platz) und Speicher (`STORE_KEY` `taxi-puzzle-v8`, gewählte Karte, Fortschritt, Bestzeit) in `js/puzzle-logic.js`. Bau: `tools/build-region-maps.mjs` (eine Overpass-Abfrage pro Datei, 20 s Pause). Zoom ohne Mindeststufe 10, damit die Schweiz und grosse Kantone passen. Tests: `tests/puzzle.test.mjs` (pro Karte), `tests/browser-puzzle.mjs` (pro Karte Screenshot in Arbeit, Fortschritt merken).
* **Regionen-Puzzle (ab Version 7):** eigene Seite `puzzle.html` (Zurück-Knopf zur `index.html`). Einstieg: grosser Knopf `#btn-puzzle` unten links auf der Karte sowie Karten unter Üben und Mehr. Zuerst Leaflet-OSM-Karte des Lerngebiets mit Regionsgrenzen und Namen; «🧩 Zum Puzzle machen» schneidet die sichtbare Karte mit den Polygonen aus (`js/puzzle.js`). Logik (Mischen, Einrasten mit Toleranz 28 px, Zeit, Schwierigkeit) in `js/puzzle-logic.js`, getestet in `tests/puzzle.test.mjs`. Daten: `data/regions.json` (21 Regionen, OSM-Relationen, ODbL, einmalig mit `tools/build-regions.mjs` / Overpass, die App fragt Overpass nie selbst). Teile in der Leiste, Finger/S Pen, Hilfe-Umriss, Karten-Blick, Neu mischen, drei Stufen (Namen/Umrisse), Pinch-Zoom der Fläche. Bestzeit in `localStorage`. Tests: `tests/browser-puzzle.mjs`.
* **Navi-Look (ab Version 6):** `js/navi.js` (rein, Node-getestet in `tests/navi.test.mjs`): `turnKey(angle)` → Pfeil-Art, `naviBanner(manöver, s, {dest})` → Text/Pfeil/«Dann», `etaInfo`, `arrowSvg`, `driveManeuvers` (aus OSRM-Schritten, Fahrmodus). Im Spiel berechnet `game.js` `pathManeuvers(g, car, targetNode, name)` die Manöver und die Route vom Standort (kürzester Weg in Sekunden, gleiche Dijkstra wie «Neu berechnen»); `gamemode.js` `updateNavi()` rechnet neu, sobald die Kante oder Richtung des Autos wechselt (`g.nav = {key, res, man, line}`), zeichnet die Route (`#5b3df5`, Leaflet + `gl.setLine('navi')`) und füllt Karte `#game-navi`, Leiste `#game-eta`. Navi-Hilfe an/aus: `settings.gameNavi` (Pause-Menü, `#app[data-navi]`). Fahrmodus: `d.man` aus `driveManeuvers`, Karte `#drive-hud` (IDs `#turn-text`, `#turn-dist`, `#street-now` bleiben), Leiste `#drive-eta`, Tacho `#drive-speed` (zeigt konstant 50 km/h = Simulationstempo). Etiketten an Abzweigen: `ctx.naviUi.setLabels` (Leaflet `.turn-label`, MapLibre-Ebene `taxi-turn-labels`, Schrift «Noto Sans Bold» aus dem OpenFreeMap-Stil).
* **Layout (Version 6):** nur CSS am Ende von `styles.css` («Version 6: Navi-Look»): Seitenknoepfe `.side-btn` mit `--i` (Hochformat: Spalte rechts; Querformat: Reihe oben rechts), Zoom darunter, Abbiegekarte + Meta in `.navi-col`/`.g-top`, Tacho und «Zentrieren» hängen mit `bottom: 100%` an `#drive-bottom` bzw. `#game-bottom` (kein Überlappen bei wechselnder Höhe), Minikarte links unter der Karte (flaches Querformat: oben Mitte). `tests/browser-navi.mjs` prüft Überdeckungen/«im Bild» für 360×740, 915×412, 412×915, 1024×768, 1366×1024 (Spiel- und Fahrmodus). Wer Elemente hinzufügt, nimmt sie in `GAME_SELS`/`DRIVE_SELS` auf.
* **Zentrieren:** `ctx.freeLook` (nur Fahrersicht): MapLibre-`dragstart` mit `originalEvent` → `ctx.onUserPan` → Kamera folgt nicht mehr, das Auto wird mit `ctx.placeCarFree` an seiner Geo-Position gezeichnet, `.recenter` erscheint; Tipp darauf, Zoomknopf oder Pinch → `setFreeLook(false)` und `viewListeners` setzen die Kamera neu.
* **Satellit:** `js/sat.js` (`ctx.sat`, `ctx.osmLayer`), URL `https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg` (`SAT_URL` in `map3d.js`). Leaflet: Kachelebene statt OSM. MapLibre: Rasterquelle `swisstopo` + Ebene `taxi-sat` direkt über dem Hintergrund (`map3d.js` `applySat`): Flächen (fill/fill-extrusion) aus, Linien (Strassen) auf Deckkraft 0.5, **nicht** angefasst werden `taxi-ban*`, `taxi-gates*`, `ln-*` und alle Textebenen. Service Worker: eigener Cache `taxi-lernkarte-satellite` (max. 400, 7 Tage). Lizenz/Quellenangabe siehe Abschnitt 5.

* **Fahrverbot (ab Version 5):** `data/graph.json` enthält nur befahrbare Strassen (access/motor_vehicle=no|private sind ausgeschlossen, Einbahnen als Kanten ohne Rückrichtung `ow`). Deshalb kann das Spielauto nie in einen verbotenen Weg fahren. Verbotene Wege kommen aus `data/noentry.json` (gebaut mit `tools/fetch-noentry-raw.sh` + `tools/build-noentry.mjs`: Fusswege, Velowege, Wege, Treppen, Feldwege, Reitwege, Busways, Fussgängerzonen, access/motor_vehicle=no; nur Stücke ±90 m um Graph-Knoten, Douglas-Peucker 2 m; `gates` = `[Knotenindex, lat·1e5, lng·1e5, Peilung, Art]`). `js/restrict.js` (`ctx.restrict`: start/stop/update/isActive) zeichnet in der 2D-Karte rot-weisse Linien (`#d32f2f` + weiss gestrichelt) und `.ban-sign`-Zeichen im Umkreis (Zeichen 260 m, Linien 420 m, Update höchstens alle 1 s/40 m). In der Fahrersicht zeichnet `map3d.js` die Linien direkt aus den OpenFreeMap-Vektorkacheln (Quelle `openmaptiles`, Ebene `transportation`: class path/pedestrian/track/busway oder access=no, Ebenen `taxi-ban-red`/`taxi-ban-dash`) und die Zeichen als GeoJSON-Ebene `taxi-gates-sym` (`setGates`). Einbahn-Pfeile kommen vom Stil «liberty» selbst; das Zeichen «Einfahrt verboten» in Gegenrichtung stammt aus dem Graph (nur Spielmodus).
* **Sperre (nur Spielmodus):** `game.js` `buildBlocked` (Knoten → gesperrte Peilungen aus Einbahnköpfen und Gates) und im `step()` das Ereignis `noentry`, wenn an einer Kreuzung zu einer gesperrten Seite gelenkt wird und kein erlaubter Ast innerhalb 40° liegt. `gamemode.js`: Zähler `violations`, Banner `#ban-alert`, Ton, Vibration, `rate()` zieht 100 Punkte pro Verstoss ab. Das Taxi bleibt auf erlaubter Kante.
* **Knöpfe:** «Selber fahren» steht zuoberst im Panel «Fahren»; `#drv-self` im Fahrmodus startet `ctx.game.start({ targetId })` mit demselben Ziel (`destId` in `drivemode.js`).
* Test: `tests/browser-ban.mjs`, Node-Tests in `tests/game.test.mjs`. Grenzen: Busspuren nur als eigener Weg; OSM-Lücken; keine Abbiegeverbote/Zeiten; Fahrersicht in der Innenstadt rot-lastig; nicht auf echtem Gerät getestet.

* **Fahrersicht (ab Version 4):** Im Spielmodus und Fahrmodus fährt eine MapLibre-Kamera hinter dem Taxi: `Bearing = Heading` (weich geglättet in `gamemode.js`/`drivemode.js`), `Pitch` 58°, das Taxi im unteren Drittel, pro Bild ein `jumpTo` (`gl.follow` in `js/map3d.js`, keine gestapelten Animationen). Standard an (`settings.driverView`, Umschalter `.view-toggle`: `#g-view` im Spiel, `#drv-3d` im Fahrmodus, Funktion `ctx.toggleDriverView`). Aus = Leaflet-Karte mit Norden oben und drehendem Auto. Die Gebäude-Ebene `building-3d` ist versteckt (`settings.buildings3d` oder `ENABLE_3D` schalten sie ein), Strassen werden mit eigenen Ebenen `taxi-road-*` verstärkt (`boldRoads`).
* **Rückfälle auf die 2D-Karte** (die auch mitdreht): kein WebGL, Stil nicht ladbar (kein Internet), `webglcontextlost`, zu langsam (`slowWatch` in `app.js`: zwei Messfenster à 4 s unter 14 fps, nicht bei `navigator.webdriver`, setzt `ctx.glSlow`), Übersichtskarte offen (immer 2D).
* **`want3d()` in `js/app.js`** entscheidet, welche Karte aktiv ist. Die normale Karte, Quiz und Prüfung sind immer 2D. `ENABLE_3D` (Standard `false`, oder `?3d=1`) schaltet nur die alte 3D-Ansicht der normalen Karte frei. `node tests/browser-3d.mjs` testet diese alte Ansicht (zuletzt 18 von 19 grün, der Fehler ist per CSS behoben, voller Lauf steht aus).
* Offen: Test auf echtem Samsung/iPad (Bildrate der Fahrersicht), Knopf «Gebäude 3D» (nur Einstellung `buildings3d`), Strassennamen-Lesbarkeit in der Fahrersicht prüfen.

## 2. Ziel und Benutzer

* **Benutzer:** Ayoub Weder, lernt für die Taxi-Ortskenntnis im Raum **Wädenswil – Zürich** (linkes Zürichseeufer und Stadt Zürich).
* **Geräte:** **Samsung Galaxy S25 Ultra (Chrome)** und **iPad (Safari, zum Home-Bildschirm hinzugefügt)**. Hochformat und Querformat (iPad 1024×768, 1366×1024).
* **Die App soll:** Orte und ihre Lage auf der Karte lernen (Lernen → Üben → Prüfen), Routen und Strassennamen «callen» üben, und im **Spielmodus** mit Bildschirm-Knöpfen (wie ein Nintendo, auf dem Sofa) selber auf dem echten Strassennetz fahren.
* **Immer gratis, ohne KI, ohne Schlüssel.** Daten bleiben nur auf dem Gerät (localStorage).
* Offizielle Prüfungsregeln: nicht Teil der App. Laut cab24.ch gibt es im Kanton Zürich keine Ortskundeprüfung mehr (nicht amtlich bestätigt, beim Strassenverkehrsamt Zürich erfragen). Die App ist eine freiwillige Lernhilfe.

## 3. Live und Repo

* **Live:** <https://ayoub971-prog.github.io/taxi-lernkarte/>
* **Repo (öffentlich):** <https://github.com/ayoub971-prog/taxi-lernkarte> (Branch `main`, GitHub Pages veröffentlicht den Ordner `/` automatisch nach jedem Push, dauert ca. 1 Minute).
* **Aktuelle Version:** 6 (`VERSION` in `sw.js`, `APP_VERSION` in `js/app.js`, `?v=6` in HTML und Modulen).
* Lizenz: MIT.

## 4. Architektur

* **Statische PWA**, reines JavaScript (ES-Module), **kein Build**, kein Framework. Zum Testen: `python3 -m http.server` im Repo-Ordner und `http://localhost:8000` öffnen.
* **Hybrid-Karte:**
  * **Leaflet 1.9.4** (2D, `vendor/leaflet/`) ist die Basis: Quiz-Tippen, Prüfung, eigene Orte, Routen, alles in 2D.
  * **MapLibre GL JS 5.24.1** (3D, `vendor/maplibre/`, UMD-Datei, wird erst beim ersten 3D-Gebrauch geladen) liegt als Overlay `#map3d` darüber. Stil: `https://tiles.openfreemap.org/styles/liberty`. Quelle «building-3d» wird als Körper (`fill-extrusion`) gezeichnet, Farbe nach Höhe, POI-Ebenen versteckt. MapLibre-Zoom = Leaflet-Zoom − 1.
  * `#app[data-gl="3d"|"2d"]` zeigt, welche Karte aktiv ist. `ctx.gl` (aus `js/map3d.js`) hat u. a. `ensure`, `setPlaces`, `setLine`, `setEnd`, `follow`, `flyTo`, `fitPoints`, `syncFrom2D`, `syncTo2D`.
  * 3D ist an, wenn `settings.view3d !== false`, WebGL da ist und keine Übersicht offen ist, in den Modi normal, Fahren, Spiel. Quiz und Prüfung sind immer 2D.
  * **Rückfall auf 2D:** kein WebGL, Stil nicht ladbar (eine Wiederholung nach 1,5 s), `webglcontextlost`.
  * Grenzen für Handy/iPad: Pixeldichte max. 2, `maxTileCacheSize` 80, `maxPitch` 75, `fadeDuration` 0, `renderWorldCopies` false.
* **Globales Objekt `ctx`** (in `js/app.js`, im Browser als `window.__taxi` erreichbar, wird von den Tests benutzt) verbindet die Module: `ctx.map`, `ctx.gl`, `ctx.quiz`, `ctx.drive`, `ctx.game`, `ctx.overview`, `ctx.store`, `ctx.progress`, `ctx.applyView()`, `ctx.viewListeners`.
* **Spielmodus:**
  * `data/graph.json`: kompaktes Strassennetz aus OSM (10 911 Knoten, 12 687 Kanten, ca. 1500 km, 660 KB). Format: `{v, src, cls, n:[lat1e5,lng1e5,…], names, e:[[a,b,cls,maxspeed,nameIdx,oneway,len,innerDeltas]]}`.
  * `js/game.js` (rein, ohne DOM, in Node getestet): Graph aufbauen, nächster Knoten, Dijkstra (Meter oder Sekunden), Abzweig-Auswahl (`optionsAt`, `pickOption`), Fahrphysik `step` (Gas 4,2 m/s², Bremse −10, Rückwärts nach 0,35 s, Auslaufen, Fahrhilfe bremst vor Kreuzungen, Lenk-Eingabe gilt 2,5 s), Fehler-Erkennung (Abzweig >80 m schlechter als der beste), Missionen, Punkte und Sterne.
  * `js/gamemode.js`: Oberfläche, Spielschleife (`requestAnimationFrame`), Menüs (Intro, Pause, Ergebnis), Anzeige (Strasse, Ort, km/h, Tempolimit-Schild nur bei OSM-`maxspeed`, Kreuzungsvorschau, Kompassfeil), Hinweis (kürzester Weg 12 s, −150 Punkte), Wenden (nur unter 20 km/h, nicht auf Einbahnstrassen), Ergebnis geht in den Lernstand (`progress.answer`).
  * `js/controls.js`: Eingabe. Pointer-Events mit `setPointerCapture` je Finger (Multitouch), Tastatur, Gamepad-API, Vibration und Ton nur wenn vorhanden.
  * Punkte: `1000 − Überzeit·4 − Fehler·120 − Hinweise·150 − Rasen·8` (mind. 100). 3 Sterne: Zeit ≤ 1,7·Richtzeit + 15 s, 0 Fehler, 0 Hinweise. 2 Sterne: ≤ 2,6·Richtzeit + 30 s und ≤ 2 Fehler. Ankunft: 70 m Luftlinie zum Ort. «Tempo ×» (1–4, Standard 2) macht die Spielzeit schneller, nicht die angezeigten km/h.
* **Zoom während der Fahrt** (`js/zoomctl.js`, ab Version 3): Plus/Minus-Knöpfe `#zoom-ctl` (links), Pinch (Touch-Ereignisse in der Capture-Phase auf `#stage`, damit Leaflet nicht mitzoomt), Mausrad, Tasten +/-/0. Gewählter Zuschlag `delta` (−5…+2, Schritte 0,25) wird zum Standardzoom von `drivemode.js`/`gamemode.js` addiert (`ctx.zoomctl.zoom(base)`, Grenzen 12–18) und in `settings.driveZoom` gespeichert. Nur 2D (3D-Kamera unverändert).
* **Übersicht** (`js/overview.js`): Knopf «Karte» pausiert, wechselt in 2D (ohne die Einstellung zu ändern), zeigt Auto und Ziel (+ Hinweisweg), frei zoomen/schieben. «Weiterfahren» bringt die Kamera zurück. **Minikarte** (eigene kleine Leaflet-Karte) ist optional.
* **Grosse Namen** (`js/labels.js`): `layoutLabels(container)` probiert je Pin vier Plätze (rechts, links, oben, unten), nach Wichtigkeit (Amt, Bahnhof, Spital, Platz, Hafen, Einkauf, Ort), alle Pins sind Hindernisse, ohne freien Platz bekommt der Name die Klasse `.hide`. Gleicher Code für Leaflet und MapLibre.
* **Service Worker** (`sw.js`): App-Hülle vorab im Cache (Liste `ASSETS`), OSM-Kacheln max. 400 (7 Tage), OpenFreeMap-Dateien max. 600 (7 Tage, Cache `taxi-lernkarte-vtiles`), Stil/Schriften «Netz zuerst».
* **iPad/Safari-Härtung:** Meta-Tags `apple-mobile-web-app-*`, `viewport-fit=cover`, Sicherheitsabstände (`env(safe-area-inset-*)`), `100vh` mit `100dvh`, `touch-action: none` + `user-select: none` + `-webkit-touch-callout: none` auf Spielknöpfen, `gesturestart` unterdrückt, Manifest `orientation: any`.

### Dateien

| Datei / Ordner | Inhalt |
|---|---|
| `index.html`, `styles.css` | Oberfläche, alle Ansichten und Dialoge, Spiel-HUD und Knöpfe |
| `js/app.js` | Start, Karte, Pins, `ctx`, 2D/3D-Umschalten (`applyView`), Orte-Liste, eigene Orte, Sicherung |
| `js/places.js` | die 34 festen Orte (Daten, Typ, Stufe, Suche), Rechteck |
| `js/geo.js` | Distanz, Punkte, Formatierung |
| `js/quiz.js`, `js/quizmode.js` | Quiz-Logik (rein) und Bedienung: Lernen/Üben/Prüfen/Heute/Stufe 4 |
| `js/progress.js`, `js/repeat.js` | Lernstand (6 Boxen, Ampel), Wiederholung |
| `js/drive.js`, `js/drivemode.js` | Fahrmodus (Taxi fährt Route, Navi-Balken, Fragen), mit 3D-Kamera |
| `js/map3d.js` | MapLibre-Steuerung (Gebäude, Pins, Linien, Kamera) |
| `js/labels.js` | Namen ohne Überlappung |
| `js/game.js`, `js/gamemode.js`, `js/controls.js` | Spielmodus (siehe oben) |
| `js/restrict.js` | Fahrverbot-Markierung (2D-Linien, Zeichen, Daten für die Fahrersicht) |
| `js/navi.js` | Navi-Look (Manöver, Banner, Restzeit, Etiketten, Zentrieren) |
| `js/sat.js` | Satellit (swisstopo) |
| `js/puzzle-logic.js` / `js/puzzle.js` | Regionen-Puzzle (Logik / Seite) |
| `puzzle.html` / `puzzle.css` | Eigene Puzzle-Seite |
| `training.html` / `training.css`, `js/training.js`, `js/training-logic.js` | Seite «Neuheiten» (Training): Orte, Strassen, Verbindungen, Hausnummern üben, eigener Lernstand (`taxi-lernkarte-training-v1`) |
| `data/regions.json` | Regionsgrenzen Lerngebiet (OSM, ODbL) |
| `js/horgen.js`, `js/horgenmode.js` | Bezirk Horgen: Logik (rein) und Oberfläche (Panel, Filter, Abzeichen, Strassen, Quiz) |
| `data/horgen.json`, `data/horgen-geo.json`, `data/horgen-poi.json`, `data/horgen-hausnummern.json` | Horgen-Daten (OSM, ODbL): Ziele/Strassen/Verbindungen, Strassenlinien, Abzeichen-POI, Hausnummern |
| `data/regions-zh.json` u. a. | ZH-Bezirke, ZG-Gemeinden, SG-Wahlkreise, SZ-Bezirke, CH-Kantone |
| `js/overview.js` | Übersichtskarte und Minikarte |
| `js/zoomctl.js` | Zoom während der Fahrt (Knöpfe, Pinch, Mausrad, Tasten) |
| `js/store.js`, `js/ui.js` | localStorage (Schlüssel `taxi-lernkarte-v1`), kleine DOM-Helfer, Sprachausgabe |
| `sw.js`, `manifest.webmanifest`, `icons/` | Offline und Installation |
| `data/routes-ab.json`, `data/pairs.json`, `data/graph.json`, `data/noentry.json` | Routen A/B, Aufgabenpaare (Stufe 4), Strassennetz |
| `vendor/leaflet/`, `vendor/maplibre/` | Fremdcode lokal samt Lizenz |
| `tools/` | `bump-version.mjs`, `fetch-routes.mjs`, `fetch-graph-raw.sh`, `build-graph.mjs`, `fetch-noentry-raw.sh`, `build-noentry.mjs`, `nominatim-lookup.sh`, `build-regions.mjs`, `build-region-maps.mjs`, `build-horgen.mjs` + `horgen-spec.mjs`, `build-horgen-hausnummern.mjs` |
| `tests/` | siehe Abschnitt 6 |
| `README.md` | Anleitung für den Benutzer (Deutsch) |

## 5. Datenquellen und ihre Bedingungen

| Quelle | Wofür | Bedingungen |
|---|---|---|
| **OpenStreetMap-Kacheln** `tile.openstreetmap.org` | 2D-Karte | Tile Usage Policy: keine Massen-Downloads, kein Vorab-Laden, Quellenangabe «© OpenStreetMap-Mitwirkende» sichtbar. Die App speichert nur angesehene Kacheln (max. 400). |
| **OpenFreeMap** `tiles.openfreemap.org` (Stil «liberty») | 3D-Gebäude und Vektorkarte | Gratis, **ohne Schlüssel und Konto** (Stand 19.11.2026, <https://openfreemap.org/tos/>). Pflicht-Quellenangabe «OpenFreeMap © OpenMapTiles, Daten von OpenStreetMap» (steht in der Karte). Automatisches Abgreifen verboten, Offline-Download nur bis 3000 Kacheln/50 MB, max. 4 parallel, eigener User-Agent. Die App lädt nur, was angezeigt wird. Dienst ohne Garantie, kann wegfallen (dann 2D). Vektordaten © OpenMapTiles (CC-BY 4.0) und OSM (ODbL). |
| **OSM-Daten über Overpass** (`overpass.openstreetmap.fr`) | einmalig für `data/graph.json` | ODbL. Nur zur Bauzeit, 6 Abfragen mit 20 s Pause, eigener User-Agent. Die App fragt nie selber Overpass. |
| **OSM-Daten über Overpass** (zweite Abfrage) | einmalig für `data/noentry.json` | wie oben (ODbL, 6 Abfragen, 20 s Pause, eigener User-Agent). Die App fragt auch dafür nie selber. |
| **OSM-Daten über Overpass** (Regionsgrenzen) | einmalig für `data/regions.json` | ODbL. Bauzeit mit `tools/build-regions.mjs` (eine Abfrage `out geom`, eigener User-Agent). 21 Relationen: 9 Gemeinden und 12 Stadtkreise. Die App fragt nie selber Overpass. |
| **OSM-Daten über Overpass** (Kantons- und Bezirkskarten) | einmalig für `data/regions-zh.json`, `regions-zg.json`, `regions-sg.json`, `regions-sz.json`, `regions-ch.json` | ODbL. Bauzeit mit `tools/build-region-maps.mjs` (eine Abfrage je Datei, 20 s Pause, eigener User-Agent). Die App fragt nie selber Overpass. |
| **OSM Gemeinde-/Kreisgrenzen und swisstopo Ortschaftenverzeichnis** (Overpass bzw. `api3.geo.admin.ch` Identify) | einmalig für `data/pz/*.json` und `js/puzzle-index.js` | OSM: ODbL. swisstopo: Open Government Data, Quellenangabe Pflicht (steht in der Puzzle-Karte), Bauzeit mit `tools/build-puzzle-gebiete.mjs`. Die App fragt nie selber. |
| **swisstopo SWISSIMAGE** (`wmts.geo.admin.ch`, WMTS 3857, Zoom bis 20) | Satellit-Knopf | Kostenlose Geodaten (OGD): freie Nutzung auch kommerziell, **Quellenangabe «© swisstopo» Pflicht** (<https://www.swisstopo.admin.ch/de/nutzungsbedingungen-kostenlose-geodaten-und-geodienste>, Stand 20.11.2026). Kein Schlüssel, kein Konto. Fair Use BGDI: 1'200 Anfragen/Minute (<https://www.geo.admin.ch/de/allgemeine-nutzungsbedingungen-bgdi/>), bei übermässiger Nutzung kann der Zugang eingeschränkt werden. Laden nur sichtbarer Kacheln, kein Vorab-Laden. |
| **OSRM-Demo-Server** | einmalig für `data/routes-ab.json` | Wenige Abfragen von Hand, Daten bleiben im Repo. |
| **Nominatim** | einmalig für Adressen/Koordinaten der Orte | 1 Abfrage pro Sekunde, eigener User-Agent. |
| **Leaflet** (BSD-2), **MapLibre GL JS** (BSD-3) | Karten-Bibliotheken | Lizenzdateien liegen in `vendor/`. |

Die App selber ruft im Betrieb **nur** `tile.openstreetmap.org`, `tiles.openfreemap.org` und (Satellit) `wmts.geo.admin.ch` auf. Der Test `tests/static.test.mjs` prüft, dass im Code keine anderen Server stehen.

## 6. Tests ausführen

```bash
npm test                              # Node-Tests (72, inkl. 15 für Horgen): Orte, Quiz, Lernstand, Routen, Service Worker, Spiel-Kern (Graph, Dijkstra, Physik, Autopilot, Missionen)
node tests/browser-smoke.mjs          # echter Chrome headless, 2D, Handyformat, Screenshots nach /workspace/taxi-shots
node tests/browser-2d.mjs             # Auslieferung ohne 3D: Namen, Spielmodus 2D (Touch, Mehrfinger), Zoom während der Fahrt, Übersicht, Minikarte, iPad-/Handy-Layouts, Bildrate (12 Schritte)
node tests/browser-map-layout.mjs   # Puzzle-Knopf, Horgen-Knopf/Filter und Zoom ohne Ueberlappung, Zoom klickbar
node tests/browser-horgen.mjs         # Bezirk Horgen: Panel, Liste, Filter/Legende, Abzeichen, Strassen, fünf Quizarten, Lernstand, Querformat (22 Schritte)
node tests/browser-puzzle.mjs        # Regionen-Puzzle: Karte, Mischen, Einrasten, Fertig (OSM-Kacheln, Internet)
node tests/browser-navi.mjs          # Navi-Look: Banner, Neuberechnung, Layout ohne Überdeckung (5 Grössen), Satellit 2D + Fahrersicht, Zentrieren (braucht Internet für Fahrersicht/Satellit)
node tests/browser-ban.mjs           # Fahrverbot: Panel, «Selber steuern», Sperre, Markierung 2D und Fahrersicht (Fahrersicht braucht Internet)
node tests/browser-view.mjs           # Fahrersicht (braucht Internet): Bearing = Heading, Pitch, Umschalter, Fallback, Zoom, Übersicht, Layouts, Bildrate
node tests/browser-3d.mjs             # alte 3D-Ansicht (öffnet die App mit ?3d=1) 3D, Namen, Fahrmodus 3D, Spielmodus mit echten Touch-Ereignissen, Übersicht, Minikarte, iPad-/Handy-Layouts, Bildrate; Screenshots nach /workspace/taxi-shots/v2 (SHOTS_DIR änderbar)
python3 tests/webkit-smoke.py         # WebKit (Playwright): Fehler, Layout, Touch-Eigenschaften, Spielstart
```

* Die Browser-Tests brauchen Chrome/Chromium (suchen `google-chrome`/`chromium`) und starten selbst einen kleinen Webserver. Sie nutzen **Software-WebGL** (SwiftShader). Bildraten daraus sind nur relative Werte (auf echten Geräten viel höher).
* `tests/cdp.mjs` ist der gemeinsame Helfer (Chrome DevTools Protocol): `ev`, `waitFor`, `shot`, `click`, `touch(type, points)`, `viewport`, `step`.
* WebKit: `python3 -m playwright install webkit` (unter Linux fehlen evtl. Systembibliotheken). Das Testbuild hat **kein TLS und kein WebGL mit Netz**: 3D-Stil wird dort nicht geladen, es bleibt bei 2D. Das ist **nicht Safari selbst**.
* Der Willkommensdialog `#dlg-intro` erscheint 300 ms nach dem Start und blockiert Klicks: Tests setzen `introSeen` oder klicken «Verstanden».
* Hinweis: Wenn du Dateien hinzufügst, trage sie in `ASSETS` in `sw.js` ein (der Test meldet fehlende).

## 6b. Taxi-Puzzle auf den Startbildschirm (Samsung, Chrome)

So legt Ayoub das Puzzle als **eigenes Symbol** neben die Taxi-Lernkarte:

1. Das Handy mit dem Internet verbinden.
2. In **Chrome** die Puzzle-Seite öffnen: <https://ayoub971-prog.github.io/taxi-lernkarte/puzzle.html>  
   Oder die Taxi-Lernkarte öffnen und unten in der Leiste auf **🧩 Puzzle** tippen.
3. Rechts oben auf die **drei Punkte** tippen.
4. **«Zum Startbildschirm hinzufügen»** oder **«App installieren»** tippen.
5. Den Namen **«Taxi-Puzzle»** so lassen und hinzufügen.
6. Auf dem Startbildschirm erscheint ein eigenes Puzzle-Symbol. Die Taxi-Lernkarte bleibt daneben, wenn sie schon installiert ist.

Beim ersten Mal die App einmal ganz schliessen und wieder öffnen (manchmal erst beim zweiten Start). Ohne Internet geht es danach, sobald die Seite einmal geladen wurde.

**iPad (Safari):** Die gleiche Puzzle-Seite öffnen, auf die Teilen-Taste tippen, dann **«Zum Home-Bildschirm»**.

## 7. Neue Version veröffentlichen

1. Änderungen machen, `npm test` und die Browser-Tests laufen lassen.
2. `node tools/bump-version.mjs 14` (Zahl = neue Version; aktuell ist 13). Das setzt `VERSION` in `sw.js`, `APP_VERSION` in `js/app.js` und alle `?v=` in `index.html`, `manifest.webmanifest` und den Modulen.
3. `git add -A && git commit -m "..." && git push` (Branch `main`). GitHub Pages baut automatisch.
4. Prüfen: <https://ayoub971-prog.github.io/taxi-lernkarte/sw.js> zeigt die neue `VERSION`; Dateien wie `js/app.js?v=5` geben 200.
5. Auf Handy/iPad die App einmal ganz schliessen und neu öffnen (Service Worker wechselt beim zweiten Start). Bei Manifest-Änderungen (z. B. Ausrichtung) die installierte App neu installieren.
6. Strassennetz neu bauen (selten): `bash tools/fetch-graph-raw.sh /pfad/osm-raw` (6 Abfragen, ca. 3 Minuten, Pausen nicht kürzen), dann `node tools/build-graph.mjs /pfad/osm-raw` → `data/graph.json`, dann `npm test`.

## 8. Bekannte Grenzen

* **3D:** OpenFreeMap-Gebäude gibt es ab Zoom 14, Höhen sind OSM-Angaben oder Schätzwerte. Das Gelände ist flach. Das Taxi ist ein flaches Symbol, kein 3D-Modell. 3D braucht beim ersten Ansehen Internet. Der Dienst kann ändern oder wegfallen.
* **Spielmodus:** keine Ampeln, kein Vortritt, keine Abbiegeverbote, kein Verkehr. Einbahnstrassen werden beachtet. Wohnstrassen sind nur im Umkreis von 450 m um Orte und Routen im Netz. Tempolimits ohne OSM-`maxspeed` werden nicht angezeigt. Das Netz ist ein Abzug vom 19.11.2026.
* **Nicht auf echter Hardware getestet:** Samsung S25 Ultra, iPad (GPU, Bildrate, Gamepad, Vibration, Home-Bildschirm-App). Gemessen wurde nur mit Software-Grafik. Safari auf dem iPad kann sich anders verhalten als WebKit-Testbuilds (z. B. Vollbild/Ausrichtungssperre gibt es auf dem iPhone nicht; iPadOS 15.4+ nötig).
* Vibration (`navigator.vibrate`) gibt es auf iOS nicht. Das ist gewollt (nur wenn vorhanden).
* Quiz und Prüfung gibt es nur in 2D.
* Das Strassennetz-Routing ist ein Spielhilfsmittel, nicht für echte Navigation.
* Die Bildrate wurde nur in Software-GL gemessen (z. B. ca. 11–17 fps im Handyformat, 6–9 fps auf iPad-Grössen). Auf echten GPUs sollte es deutlich besser sein, ist aber **nicht bestätigt**.

## 9. Offene Ideen und nächste Schritte

1. **Echte Geräte testen** (S25 Ultra, iPad): Bildrate, Griffigkeit der Knöpfe, Lesbarkeit der Namen in der Sonne. Fehler als Screenshot festhalten. Wenn nötig `maxPitch`, Pixeldichte oder Gebäude-Zoom weiter senken.
2. **Karten-Stil leichter machen** (nur Gebäude, Wasser, Strassen), wenn die Bildrate auf dem iPad zu tief ist.
3. **Fahrspass:** Ampeln und Vortritt als einfache Regeln, Verkehr als wenige fahrende Autos, Taxi-Gäste (Abholen/Absetzen), Tageszeit.
4. **Missionsarten:** «Fahre Route A/B», «Fahre über …», Zeitlimit-Modus, Tageshighscore.
5. **Lernen mit dem Spiel verknüpfen:** Fehlermissionen automatisch aus schwachen Orten, Wiederholungs-Plan «Heute fahren».
6. **Bessere Namen in 3D:** Strassennamen im Spiel auf der Karte (nur sichtbare), Platz-Beschriftung nach Wichtigkeit je Zoom.
7. **Eigenes Hosting der Vektorkacheln** (OpenFreeMap ist selbst hostbar), falls der öffentliche Dienst wegfällt. Nur wenn es gratis bleibt.
8. **Offline-Paket für 3D** (kleine Region, bis 3000 Kacheln/50 MB, 4 parallel, eigener User-Agent, einmalig und nur auf Wunsch des Benutzers).
9. **Zugänglichkeit:** grössere Schrift als Einstellung, Farbenblind-Modus für rot/gelb/grün.
10. **Aufräumen:** `js/app.js` ist gross und könnte in kleinere Module geteilt werden (ohne Funktionen zu verlieren).

## 10. So arbeitest du mit dem Projekt (Kurz-Ablauf für dich)

1. Lies `README.md`, diese Datei und die Dateien, die du ändern willst.
2. Starte `npm test`. Alles muss grün sein.
3. Mach **kleine** Änderungen, erkläre dem Benutzer in einfachem Deutsch, was du tust.
4. Teste nach jeder Änderung. Browser-Tests mit `node tests/browser-3d.mjs`, wenn Karte, Spiel oder Layout betroffen sind.
5. Version erhöhen, committen, pushen, live prüfen (Abschnitt 7).
6. Schreibe am Ende eine kurze Zusammenfassung: Was ist neu, was wurde getestet, was **nicht**.
