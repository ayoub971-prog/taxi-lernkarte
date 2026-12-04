# Taxi-Lernkarte

Eine kleine, **kostenlose** Web-App (PWA) zum Lernen der Orte zwischen **Wädenswil und Zürich** (linkes Zürichseeufer und Stadt Zürich). Sie läuft im Chrome-Browser (zum Beispiel auf dem Samsung Galaxy S25 Ultra), lässt sich auf den Startbildschirm installieren und braucht **kein Konto, keine Werbung, keine API-Schlüssel und keinen Server**.

Live: <https://ayoub971-prog.github.io/taxi-lernkarte/>

> **Wichtig:** Die App ist eine **freiwillige Lernhilfe**. Sie ist **nicht offiziell** und **nicht zum Navigieren** gedacht. Prüfungsregeln müssen beim **Strassenverkehrsamt Zürich** geprüft werden. Laut cab24.ch gibt es im Kanton Zürich keine Ortskundeprüfung mehr – das ist nicht amtlich bestätigt und muss beim Strassenverkehrsamt Zürich erfragt werden. Die Routen sind Lernskizzen, **keine Prüfungsrouten**.

## Funktionen

> **Stand Version 19:** **Puzzle-Neustart.** Nach dem Lösen erscheint «Geschafft!» mit den grossen Knöpfen «Nochmals» (neu mischen) und «Andere Karte». Während des Spiels gibt es in der unteren Leiste «Neu starten» (mindestens 48 px, bleibt sichtbar). Dieselbe Karte in der Auswahl erneut zu wählen startet neu. Ein Fehler, bei dem nach dem Lösen (z. B. nach dem Wechseln der App) die Meldung nicht mehr kam und alle Teile schon lagen, ist behoben.
>
> **Version 18:** **Puzzle: Kanton Zürich, Zug und Schwyz bis zur Ortschaft (nur wenn du willst).** In `puzzle.html` gibt es unter den bisherigen Karten einen einzigen neuen Eintrag «Gemeinden, Orte …». Danach erscheinen drei schlichte Stufen: **Kanton** (Zürich, Zug, Schwyz) → **Bezirk** (ZH 12, SZ 5 mit Puzzle; Zug hat keine Bezirke) → **Gemeinde** («Alle Gemeinden» = Gemeinden-Puzzle des Bezirks, oder eine Gemeinde = Ortschaften-Puzzle). Bezirk Horgen ist darin aufgegangen. Zahlen: Zürich 160 Gemeinden, Zug 11, Schwyz 30; zusammen 16 Gemeinden-/Kreise-Puzzles und 86 Orte-Puzzles (ZH 63, ZG 7, SZ 16). Stadt Zürich: 12 Kreise statt Gemeinden; Winterthur: 7 Stadtkreise statt Ortschaften. Gemeinden mit nur einer amtlichen Ortschaft haben kein Orte-Puzzle (steht im Hinweis ⓘ). Bezirke Einsiedeln und Küssnacht (je eine Gemeinde) haben nur das Orte-Puzzle, Gersau (eine Gemeinde, eine Ortschaft) nichts. Die Flächen liegen je Bezirk in `data/pz/` und werden erst beim Wählen geladen (5–45 KB gzip). Ruhige Farben (6), grosse schwarze Namen auf weissem Schild mit schmalem Farbstreifen. Gemeindegrenzen aus OSM (ODbL), Ortschaften aus dem amtlichen Ortschaftenverzeichnis von swisstopo (OGD, Quelle angeben). Die amtlichen Ortschaften folgen den Postleitzahlen, nicht den Gemeindegrenzen: in manchen Gemeinden gibt es deshalb ein Teil mit dem Namen einer Nachbargemeinde.
>
> **Version 17:** Puzzle Bezirk Horgen (9 Gemeinden) und Ortschaften (Wädenswil, Horgen, Richterswil, Thalwil), jetzt Teil von Version 18.
>
> **Version 16:** **Strassennamen und Hausnummern.** Die Namen der wichtigen Strassen stehen ab Zoom 14 öfter und grösser entlang der Linie. Ab Zoom 17 sieht man die Hausnummern (Anfangs- und Endnummer sind hervorgehoben). Im Filter «Horgen» gibt es den Schalter «Hausnummern» (standardmässig an). Daten aus OpenStreetMap (ODbL); nicht jede Nummer ist in OSM erfasst.
>
> **Stand Version 15:** **Bezirk Horgen.** Unter «Üben» gibt es «Bezirk Horgen»: Liste je Gemeinde (Wädenswil zuerst), «Wo liegt X?», «In welcher Gemeinde …?», «Zeig mir die Strasse», «Horgen nach Hirzel: über welche Strasse?», mit Lernstand. Auf der Karte zeigt der Knopf «Horgen» (oben links) den Filter: wichtige Strassen als zarte Farblinien (ab Zoom 12, Name entlang der Linie, Antippen zeigt Gemeinde) und runde Abzeichen (H Spital, AH Altersheim, Bahnhof, Hotel, Gemeindehaus, P Polizei, Einkauf, Fähre, Schule) ab Zoom 14, ausgedünnt, mit Namen beim Antippen. Daten aus OpenStreetMap (ODbL), Korrekturen an der Lernliste stehen im Panel. (Version 14 ist für den Grenzen-Fix reserviert.)
>
> **Stand Version 13:** **Puzzle-Namen klar lesbar.** Die Namen auf den Teilen (Ablage, beim Ziehen, gelegt) und in der Vorschau sind gross (etwa 20 px), schwarz und fett, mit weissem Schildchen und Umriss. Lange Namen werden umbrochen, kleine Teile behalten die grosse Schrift. Die Karte auf den Teilen ist etwas aufgehellt, die Ablage etwas höher.
>
> **Version 12:** **Puzzle in der unteren Leiste.** Der Knopf 🧩 «Puzzle» sitzt unten in der Navigationsleiste neben Karte, Orte, Üben, Fahren und Mehr. Ein Tipp öffnet die Puzzle-Seite. In der rechten Kartenspalte ist er nicht mehr. Die Leiste bleibt auf dem Handy lesbar, die Zoom-Knöpfe bleiben frei.
>
> **Version 11:** **Puzzle-Knopf rechts, eigene Puzzle-App.** Der grosse rote Knopf «Regionen-Puzzle» unten links ist weg (er hat die Zoom-Knöpfe verdeckt). Stattdessen gibt es in der rechten Spalte (neben Standort, Satellit, Namen) einen kleinen Knopf 🧩 «Puzzle». Die Puzzle-Seite ist eine eigene Web-App: Manifest `puzzle.webmanifest`, Name «Taxi-Puzzle», eigenes Symbol. Man kann sie zusätzlich zur Taxi-Lernkarte auf den Startbildschirm legen. «Zurück» führt zur Karte.
>
> **Version 10:** **Puzzle öffnet sich in der App.** Der Service Worker liefert beim Öffnen von `puzzle.html` nicht mehr die Hauptseite. In der installierten Web-App (Startbildschirm) führt «Regionen-Puzzle» jetzt auf die Puzzle-Seite, auch offline nach dem ersten Laden. HTML-Seiten werden zuerst aus dem Netz geholt, damit eine neue Version ankommt. «Zum Puzzle machen» liegt sicher über der Karte.
>
> **Version 9:** **Mehr Karte auf dem Handy.** Die Puzzle-Seite nutzt im Hochformat mindestens etwa 75 % der Höhe für die Karte (Vorschau und Puzzle). Die Kartenwahl ist ein einziges grosses Auswahlfeld in der Kopfzeile neben «Zurück», der Hinweis steckt hinter ⓘ, die Quellenangabe liegt klein auf der Karte, der Puzzle-Knopf schwebt unten über der Karte. Zoom-Knöpfe sind etwas kleiner (Pinch-Zoom bleibt). Tippflächen bleiben mindestens 48 px, die Schrift lesbar.
>
> **Version 8:** **Weitere Puzzle-Karten.** Auf der Puzzle-Seite gibt es oben eine grosse Auswahl: das bisherige **Lerngebiet** (unverändert, Standard) sowie **Kanton Zürich** (12 Bezirke), **Kanton Zug** (11 Gemeinden, keine Bezirke), **Kanton St. Gallen** (8 Wahlkreise), **Kanton Schwyz** (6 Bezirke) und **Schweiz – Kantone** (26 Kantone). Jede Karte läuft wie bisher: echte OSM-Karte mit Grenzen und Namen, «Zum Puzzle machen», maskierte Kartenausschnitte, Einrasten, Hilfe, Stufen, Zeit, Pinch-Zoom. Die Zoomstufe passt zur Grösse der Karte; bei den Kantonen steht das Kürzel, und der Name dazu, wenn genug Platz ist. Die gewählte Karte und ein angefangenes Puzzle werden gemerkt. Die Grenzen liegen als `data/regions-zh.json`, `regions-zg.json`, `regions-sg.json`, `regions-sz.json` und `regions-ch.json` im Repo (OSM, ODbL, einmalig vorbereitet) und werden erst beim Auswählen geladen.
>
> **Version 7:** **Regionen-Puzzle.** Eigene Seite `puzzle.html`, erreichbar über den grossen Knopf «🧩 Regionen-Puzzle» auf der Karte sowie unter Üben und Mehr. Zuerst siehst du die echte OSM-Karte des Lerngebiets mit den Grenzen und Namen der wichtigsten Regionen (9 Gemeinden am linken Zürichseeufer und im Sihltal, 12 Zürcher Stadtkreise). Der Knopf «🧩 Zum Puzzle machen» schneidet aus dieser Karte die Teile entlang der Regionsgrenzen aus. Die Teile werden gemischt in einer Leiste angeboten, per Finger oder S Pen an ihren Platz gezogen und rasten dort ein. Dazu: Zähler, Zeit, Hilfe (Umriss), Blick auf die Karte, Neu mischen, drei Schwierigkeitsstufen (mit/ohne Namen und Umrisse), Pinch-Zoom und Verschieben der Puzzlefläche. Offline nach dem ersten Laden (Kacheln und Daten im Service Worker). Grenzen: OpenStreetMap (ODbL), einmalig als `data/regions.json` gespeichert.
>
> **Version 6:** **Navi-Look und Satellit.** Im Fahrmodus (Auto-Navi) und im Spielmodus gibt es jetzt oben links eine grosse dunkelgrüne **Abbiegekarte** mit grossem Pfeil (geradeaus, links, rechts, leicht, scharf, wenden, Kreisel), dem Text «Richtung <Strasse>» bzw. «In 200 m links auf <Strasse>» und der Zeile «Dann: <Pfeil>». Im Spiel wird sie aus dem kürzesten Weg vom aktuellen Standort zum Ziel berechnet und bei jeder Abweichung neu (in der Pause kann die Navi-Hilfe ausgeschaltet werden, dann suchst du den Weg selber). Dazu: runder **Tacho** links unten, **weisse Leiste** unten mit Restzeit (gross, grün), Restweg, Ankunftszeit und ✕, die Route als dicke blau-violette Linie, Strassennamen-Etiketten an den nächsten Abzweigen. Die Knöpfe (Fahrersicht/Norden oben, Satellit, Karte, Mini/Pause, Zoom) sind rechts bzw. oben rechts angeordnet. In der Fahrersicht kann man die Karte verschieben; dann erscheint «🎯 Zentrieren» und die Kamera folgt erst nach dem Tippen wieder. Neu: Knopf **«🛰️ Satellit»** (Luftbild swisstopo SWISSIMAGE, © swisstopo) in der normalen Karte, im Fahrmodus und im Spielmodus, in 2D und in der Fahrersicht; die Wahl wird gemerkt. Fahrverbot-Linien und Zeichen bleiben auf dem Luftbild sichtbar.
>
> **Version 5:** **Fahrverbot-Markierung.** Wege, auf denen Autos nicht fahren dürfen (Fussgängerzonen, Fusswege, Velowege, Treppen, Feldwege, Busspuren, Wege mit «Autos verboten»), sind im Spielmodus und im Fahrmodus **rot-weiss gestrichelt** und haben an den Einfahrten ein rotes **Fahrverbot-Zeichen** (in der Fahrersicht und in der 2D-Karte). Einbahnstrassen zeigen Pfeile in der erlaubten Richtung; in der Gegenrichtung steht kurz vor der Einfahrt das Zeichen «Einfahrt verboten». Willst du im Spiel in so einen Weg oder falsch in eine Einbahnstrasse abbiegen, bleibt das Taxi auf der Strasse, es erscheint **«⛔ Fahrverbot»**, das Handy vibriert und es gibt **100 Punkte Abzug** (und den dritten Stern nicht). Im Panel «Fahren» steht «🎮 Selber fahren» jetzt ganz oben, und im Fahrmodus (Auto-Navi) startet der grosse Knopf «🎮 Selber steuern» das Spiel mit demselben Ziel.
>
> **Version 4:** Die **Fahrersicht** ist neu (Spielmodus und Fahrmodus): Die Karte dreht sich mit, die Fahrtrichtung zeigt immer nach oben, die Kamera ist schräg gekippt (ca. 58°) und das Taxi steht im unteren Drittel, so siehst du die Strasse voraus wie im Auto. Sie läuft mit MapLibre + OpenFreeMap (Strassen verstärkt, Strassennamen, **ohne 3D-Gebäude**). Der Knopf «🧭 Norden oben» / «🚗 Fahrersicht» (oben im Spiel, rechts im Fahrmodus) wechselt zwischen Fahrersicht und Karte mit Norden oben, die Wahl wird gemerkt (Standard: Fahrersicht). Ohne WebGL, ohne Internet oder wenn das Gerät zu langsam ist (unter ca. 14 Bilder pro Sekunde), bleibt die bisherige 2D-Karte (dreht mit). Die normale Karte (Lernen, Quiz, Prüfung) bleibt immer 2D. Die 3D-Gebäude und die 3D-Ansicht der normalen Karte sind weiter **AUS** (Schalter `ENABLE_3D` in `js/map3d.js`, oder `?3d=1`; Gebäude in der Fahrersicht: Einstellung `buildings3d`, noch ohne Knopf). Lenken bleibt relativ zum Auto (Links = links).

* **Karte** mit OpenStreetMap-Kacheln (Quellenangabe immer sichtbar), Leaflet **lokal im Repo** (kein CDN).
* **3D-Ansicht** (Knopf «3D»/«2D»): geneigte Karte mit **echten OSM-Gebäuden als Körper** (MapLibre GL JS lokal im Repo + OpenFreeMap-Vektorkacheln, siehe Quellen). Ohne WebGL oder ohne Internet bleibt automatisch die 2D-Karte. Quiz und Prüfung laufen immer in 2D (genaues Tippen).
* **Grosse Namen**: weisse Schrift mit dunklem Rand, 17 px, mit Symbol je Ortstyp (🚆 Bahnhof, 🏥 Spital, 🏛️ Platz, 🏢 Amt, ⛴️ Hafen, 🛍️ Einkauf). Jeder Name probiert vier Plätze um den Pin (rechts, links, oben, unten). Gibt es keinen freien Platz (z. B. Enge/Tessinerplatz, nur 59 m auseinander), bleibt nur der Pin sichtbar, bis man näher zoomt. Wichtige Orte (Amt, Bahnhof, Spital) werden zuerst platziert. «Namen» schaltet alles aus (für Üben/Prüfen).
* **34 feste Orte** in drei Lernstufen (aus dem Lern-Dossier), jeweils mit Typ (Bahnhof, Spital, Platz, Einkauf, Hafen, Amt, Ort), Adresse und Hinweis:
  * Stufe 1 Nahgebiet: Wädenswil, Au ZH, Käpfnach, Horgen, Samstagern, Richterswil, Schönenberg …
  * Stufe 2 Zürichseeachse: Oberrieden, Thalwil, Rüschlikon, Kilchberg, Wollishofen …
  * Stufe 3 Stadt Zürich: Enge, Tessinerplatz, Sihlcity, Brunau, Wiedikon, HB, Bürkliplatz, Paradeplatz, Bellevue, Triemli, Albisgütli (Tram 13 und Strassenverkehrsamt)
* **Pins mit Namen**. Die Farbe zeigt den Lernstand: **rot** = neu oder schwach, **gelb** = unterwegs, **grün** = sicher. Namen lassen sich ein- und ausschalten (zum Selbsttest).
* **Orte**: Liste mit Suche (ohne Umlaute tippbar), Filter Stufe 1/2/3/Eigene und «Nur schwache», Fortschrittsbalken pro Stufe. Antippen fliegt zum Ort.
* **Lernen → Üben → Prüfen** pro Stufe:
  * *Lernen*: Karte mit sichtbaren Namen.
  * *Üben*: «Wo ist …?» (auf die Karte tippen, Distanz in Metern, Punkte) und «Welcher Ort?» (4 Namen zur Auswahl).
  * *Prüfen*: gleiche Fragen ohne Hilfe und ohne Rückmeldung, Auswertung am Ende.
* **Heute üben**: kurze Runde mit ca. 10 Fragen, zuerst was fällig ist.
* **Wiederholung (Leitner-System)**: falsche Antworten kommen bald wieder, sichere Orte seltener. Der Lernstand liegt nur auf dem Gerät.
* **Routen A und B** einzeln ein-/ausschaltbar: A = Autobahn A3 (Wädenswil → Albisgütli), B = Seestrasse (Wädenswil → Zürich). Echte Strassengeometrie aus OpenStreetMap, gekennzeichnet als «Lernskizze, keine Prüfungsroute».
* **Stufe 4 – Prüfungssimulation**: zufällige Aufgabe «Fahre von … nach …». Route erst überlegen und laut sagen, dann **Strasse für Strasse aufdecken** («Callen») oder alles auflösen. «Gewusst» / «Noch nicht» steuert die Wiederholung. 132 vorberechnete Routen zwischen 12 häufigen Orten.
* **Fahrmodus**: Ein Taxi fährt auf der echten Route. Die Karte folgt dem Auto, ist stark herangezoomt und **dreht sich in Fahrtrichtung**. Navi-Balken mit nächstem Abbiegen, Distanz und aktueller Strasse. Start/Pause, Tempo 1×–10×, Zurück/Vor. Während der Fahrt hält das Auto an und fragt: «Wohin geht es an der nächsten Kreuzung?», «Welche Ausfahrt im Kreisel?» oder «Welcher Ort kommt als Nächstes?». Fehler kommen in die Wiederholung. Optional **Sprachansagen** (Sprachsynthese des Browsers, de-CH oder de-DE). Hochformat und Querformat.
* **Fahrmodus in 3D**: Kamera hinter dem Taxi, geneigt, dreht sich mit der Fahrtrichtung, Gebäude als Körper. Knöpfe «3D/2D», **«Karte»** (Übersicht) und **«Mini»** (Minikarte in der Ecke).
* **🎮 Spielmodus «Selber fahren»** (Menü «Fahren»): Du steuerst das Taxi selbst auf dem **echten Strassennetz** (OSM, 1500 Strassen-km, nur Hauptstrassen und Quartierstrassen rund um die Orte).
  * **Bedienung (quer halten):** rechts **GAS** und **Bremse/Rückwärts**, links **Links**/**Rechts**, dazu **Wenden** und **Neu berechnen**. Mehrere Finger gleichzeitig (z. B. Gas + Rechts), Vibration (wo das Gerät es kann, abschaltbar). **Bluetooth-Gamepad** (Gas = RT/A, Bremse = LT/B, Lenken = Stick/Steuerkreuz, Wenden = Y, Hinweis = X, Karte = Select, Pause = Start) und **Pfeiltasten** (W/A/S/D, Leertaste = Bremse, U = Wenden, H = Hinweis, M = Karte, Esc = Pause) gehen auch.
  * **Das Auto bleibt auf der Strasse:** Es fährt auf einem Graphen aus Kreuzungen und Strassenstücken. Vor einer Kreuzung wählt Links/Rechts (ein kurzes Antippen genügt) den Abzweig, ohne Eingabe geht es geradeaus. Eine Fahrhilfe bremst vor Kurven ab. Oben siehst du die möglichen Abzweige mit Strassennamen.
  * **Anzeige:** Strassenname, «📍 bei <Ort>», Tempo in km/h, **Tempolimit nur wenn OSM ein `maxspeed` hat** (rotes Schild, blinkt bei zu schnell), Pfeil und Luftlinie zum Ziel, Zeit, Fehler.
  * **Missionen:** «Fahre zum Paradeplatz» (Ziel wählbar oder zufällig, schwache Orte kommen öfter). Bei der Ankunft gibt es **Punkte und 1–3 Sterne** (Zeit, Fehler, Hinweise, Rasen). «Neu berechnen» zeigt den kürzesten Weg 12 s lang (−150 Punkte). Falsch abgebogen = Fehler. Wer 2+ Sterne holt, macht den Zielort im Lernstand sicherer, sonst bleibt er «schwach» (Wiederholung).
  * **Übersicht:** «🗺️ Karte» pausiert, wechselt in die 2D-Karte (frei zoomen/verschieben), zeigt Auto, Ziel und auf Wunsch den kürzesten Weg. «Weiterfahren» bringt die Kamera genau zurück. Optional **Minikarte** in der Ecke (Pause-Menü).
  * **Karte zoomen während der Fahrt** (Fahrmodus und Spielmodus): grosse **+ / −**-Knöpfe links (mind. 58 px, 64 px auf dem iPad), **Zwei-Finger-Pinch** auf der Karte, Mausrad und Tasten **+ / − / 0**. Die Kamera folgt dem Taxi weiter und behält den gewählten Zoom (ein Zuschlag auf den Standardzoom, Bereich Zoom 12–18, wird im Gerät gemerkt). «Standard» setzt zurück. Die Übersichtskarte funktioniert wie bisher.
  * Spieltempo ×1–4 (Pause-Menü), Ton (Piepser, standardmässig aus), Pause-Menü.
* **Eigene Orte**: lange auf die Karte drücken (ca. 0.6 Sekunden) → Name und Notiz → speichern. Bearbeiten und Löschen im Popup. Sie sind auch im Quiz dabei.
* **Mein Standort** (Geolocation) mit Liste «In der Nähe» (die drei nächsten Lernorte).
* **Sicherung**: alle eigenen Orte und der Lernstand als lesbare JSON-Datei speichern und wieder laden (Menü «Mehr»).
* **Offline-fähig**: App-Hülle, Routen, Strassennetz und MapLibre sind im Service Worker. Kartenkacheln, die du angesehen hast, bleiben moderat gespeichert (OSM-Kacheln max. 400, OpenFreeMap-Dateien max. 600, je 7 Tage). Die 3D-Karte braucht beim ersten Ansehen eines Ausschnitts Internet.
* **Stabil auf Samsung (Chrome) und iPad (Safari, «Zum Home-Bildschirm»)**: `100dvh`, Sicherheitsabstände (Notch), kein Doppeltipp-/Pinch-Zoom der Seite, `touch-action: none` und keine Textauswahl/Lupe auf den Spielknöpfen, Vibration/Gamepad/Vollbild/Ausrichtungssperre nur wenn vorhanden, Pixeldichte der 3D-Karte höchstens 2, begrenzter Kachelspeicher, bei Verlust des WebGL-Kontexts Rückfall auf 2D. Querformat für Handy und iPad (1024×768, 1366×1024). Mindestens iPadOS/iOS 15.4.

## Grenzen

* **Satellit (Version 6):** Luftbilder von swisstopo (SWISSIMAGE, kostenlos, ohne Konto, Nutzungsbedingungen <https://www.swisstopo.admin.ch/de/nutzungsbedingungen-kostenlose-geodaten-und-geodienste>: Quellenangabe «© swisstopo» Pflicht, sie steht am Knopf, bei der Leaflet-Quellenangabe und im Fahrmodus-Fusstext). Fair Use des Kartendienstes: 1'200 Anfragen pro Minute; die App lädt nur, was auf dem Bildschirm ist (Service Worker merkt höchstens 400 angesehene Kacheln für 7 Tage, kein Vorab-Laden). In der Fahrersicht werden Flächen (Land, Wasser) ausgeblendet und Strassen halbdurchsichtig; die Luftbilder haben nur in der Schweiz Daten. Übersichtskarte und Minikarte bleiben Strassenkarten. Das Luftbild ist ein Orthofoto von oben (Gebäude erscheinen nicht als 3D). Die Tacho-Anzeige im Fahrmodus zeigt das Simulationstempo 50 km/h (der Faktor 1–10× rafft nur die Zeit). «Zentrieren» gibt es nur in der Fahrersicht (in der 2D-Karte lässt sich die Karte während der Fahrt nicht verschieben).

* **Fahrverbot-Daten (Version 5):** Die Markierung kommt aus OpenStreetMap (Fahrersicht: Vektorkacheln von OpenFreeMap; 2D und Zeichen: `data/noentry.json`, einmalig über Overpass geholt). Was in OSM fehlt oder falsch eingetragen ist, fehlt auch hier. Busspuren sind nur dort sichtbar, wo OSM sie als eigenen Weg (`busway`) führt, nicht als Spur auf einer normalen Strasse. Abbiegeverbote, Ampeln und zeitlich begrenzte Sperren gibt es nicht. In der Fahrersicht sind in der Innenstadt viele Fusswege rot, das ist gewollt, kann aber unruhig aussehen.

* **Kartenkacheln brauchen beim ersten Ansehen eines Ausschnitts Internet.** Es gibt bewusst *kein* Vorab-Laden ganzer Gebiete (OSM-Kachelregeln). Ohne Netz sind nur schon gesehene Ausschnitte sichtbar.
* **Regionen-Puzzle (Version 8):** Zusätzliche Karten (ZH, ZG, SG, SZ, Schweiz) werden erst beim Auswählen geladen; alle zugehörigen JSON-Dateien liegen in der Service-Worker-Hülle. Kacheln nur nach dem Ansehen, kein Vorab-Laden. In der Schweiz-Karte sind kleine Kantone (Basel-Stadt, Appenzell, Genf) auf der Übersicht klein; man kann die Puzzlefläche zoomen. Exklaven bleiben Teil des jeweiligen Kantons oder Bezirks.
* **Regionen-Puzzle (Version 7):** Die Teile werden aus der gerade sichtbaren OSM-Karte ausgeschnitten (kein Massen-Download, kein Vorab-Laden). Beim ersten Öffnen braucht die Puzzle-Seite Internet für die Kacheln; danach liegen Seite, `regions.json` und bereits gesehene Kacheln offline bereit. Die Regionsgrenzen stammen einmalig aus OpenStreetMap (ODbL, `data/regions.json`); die App fragt Overpass nicht selbst. Teile werden nicht gedreht. Echte Samsung- und iPad-Geräte wurden nicht getestet.
* Die Routen sind **Lernskizzen** aus einer einmaligen Abfrage des öffentlichen OSRM-Demo-Servers (Stand 18.11.2026). Verkehr, Baustellen und spätere Strassenänderungen sind nicht berücksichtigt. Route B führt über die Bahnhöfe der Orte (sie wurde so gebaut, dass sie an jedem Ort vorbeikommt) und folgt deshalb nicht überall genau der Hauptstrasse. Die Fahrhinweise stammen aus OSRM und sind auf Deutsch zusammengesetzt, nicht amtlich.
* Die Koordinaten sind Punkte von OSM-Objekten (Bahnhof, Platz, Gebäude). «Zentrum»-Orte sind ungefähre Ortsmitten. «Spital Kilchberg» ist die Bushaltestelle «Kilchberg Spital».
* **3D:** Die OpenFreeMap-Kacheln haben Gebäude bis Zoom 14 und keine Höhenlinien: Das Gelände ist flach, Gebäudehöhen sind OSM-Angaben oder Schätzwerte. Unter etwa Zoom 14 sieht man keine Körper. Ein eigenes 3D-Taxi gibt es nicht (flaches Symbol).
* **Spielmodus:** Das Strassennetz ist ein einmaliger Abzug (Overpass, 19.11.2026), ohne Ampeln, Vortritt, Abbiegeverbote und Verkehr. Einbahnstrassen werden beachtet. Wohnstrassen gibt es nur im Umkreis von 450 m um die Orte und Routen. Tempolimits ohne OSM-Angabe sind Annahmen und werden nicht angezeigt. Ankunft = 70 m Luftlinie zum Ort. Das ist Spiel und Lernhilfe, **kein Fahrtraining**.
* Im Fahrmodus ist das Auto schnell: ab 6× wird die Karte weniger stark herangezoomt, und Kacheln laden verzögert nach.
* Sprachansagen hängen von den Stimmen des Geräts ab. Ohne deutsche Stimme bleibt es still.
* Getestet in headless Chrome (Software-WebGL) mit echten Touch-Ereignissen (Handy hoch/quer, iPad 1024×768 und 1366×1024) und in WebKit (Playwright). Echte Samsung-/iPad-Hardware (GPU, S Pen, GPS, Bluetooth-Gamepad, Vibration) wurde nicht getestet. Bildraten siehe `/workspace/taxi-shots/v2/fps.txt` (Software-Grafik, auf echten Geräten höher).

## Installieren (Samsung / Chrome)

1. <https://ayoub971-prog.github.io/taxi-lernkarte/> in Chrome öffnen.
2. Menü (drei Punkte) → «Zum Startbildschirm hinzufügen» → «Installieren».

**iPad/iPhone (Safari):** Seite öffnen → Teilen-Symbol → «Zum Home-Bildschirm». Die App darf in alle Richtungen drehen (Manifest `orientation: any`), für den Spielmodus quer halten. Auf Android nach dem Update die installierte App einmal neu installieren, falls sie noch im Hochformat festhängt.

## Feste Orte ergänzen

1. Koordinate bei OpenStreetMap prüfen: auf <https://www.openstreetmap.org> Rechtsklick («Adresse anzeigen») oder Nominatim `https://nominatim.openstreetmap.org/search?q=...&format=jsonv2` (höchstens 1 Anfrage pro Sekunde, eigener User-Agent; Hilfsskript `tools/nominatim-lookup.sh`).
2. In `js/places.js` eine Zeile in `PLACES` ergänzen: `p('id', stufe, 'Typ', 'Name', 'Kurzname', 'Adresse', 'Hinweis', lat, lng, 'node/123')`. Die `id` bleibt für immer gleich.
3. `npm test` (prüft Rechteck, Dubletten, Pflichtfelder).
4. Sollen für den neuen Ort Prüfungsaufgaben entstehen: in `tools/fetch-routes.mjs` die Liste `ids` erweitern und das Skript neu laufen lassen (siehe unten).
5. Neue Version veröffentlichen (siehe unten).

Eigene Orte (nur auf deinem Gerät) legst du in der App mit langem Drücken an – dafür ist kein Code nötig.

## Bezirk-Horgen-Daten neu bauen (selten)

`node tools/build-horgen.mjs`

Hausnummern: `node tools/build-horgen-hausnummern.mjs` schreibt `data/horgen-hausnummern.json` (Overpass, ODbL). Die App selbst fragt nie Overpass. holt Strassen, Abzeichen-Orte und Ziele über Overpass (`overpass.openstreetmap.fr`) und schreibt `data/horgen.json`, `data/horgen-geo.json`, `data/horgen-poi.json`. Von Hand gepflegt wird `tools/horgen-spec.mjs` (Ziele, Strassen, Verbindungen, Korrekturen). Die App selbst fragt nie Overpass. Quelle: © OpenStreetMap-Mitwirkende, ODbL.

## Puzzle-Daten Kantone neu bauen (selten)

`PC_DIR=/pfad/zu/node_modules/polygon-clipping node tools/build-puzzle-gebiete.mjs [zh|zg|sz] [bezirk-id]` schreibt `data/pz/<kanton>-<bezirk>.json` (je Bezirk eine Datei) und das Verzeichnis `js/puzzle-index.js` (nicht von Hand ändern). Gemeinden: OSM admin_level 8 über Overpass (Gemeinden eines Bezirks = Relationen innerhalb der Bezirksfläche; Einsiedeln und Gersau haben dieselbe Grenze wie ihr Bezirk und werden über den Kanton gefunden). Kreise (Stadt Zürich, Winterthur): OSM admin_level 9. Ortschaften: swisstopo «Amtliches Ortschaftenverzeichnis» über die geo.admin.ch-Identify-Schnittstelle (Rechteck des Bezirks, bei 200 Treffern geviertelt), zugeschnitten auf die OSM-Gemeindegrenze. `polygon-clipping` ist nur Bauwerkzeug (`npm i polygon-clipping` in einem Wegwerf-Ordner), die App braucht es nicht. Rohdaten werden in `/tmp/pz-cache` gemerkt (anderer Ordner mit `PZ_CACHE`). Regeln: nur echte Flächen; Gemeinden mit nur einer Ortschaft entfallen (`ausgelassen`); gleichnamige Ortschaften (mehrere PLZ) werden vereint; Kleinstflächen (unter 8 % und 0,6 km², nie unter 0,35 km²) kommen zur angrenzenden Ortschaft mit gleichem Namensanfang oder längster gemeinsamer Grenze, nicht angrenzende winzige Flächen entfallen (steht in `hinweise`); Grenz-Ringe werden aus allen Ways mit mindestens 2 Punkten gebaut, ein offener Ring bricht den Bau ab; Vereinfachung 0,00025° (Gemeinden/Kreise) und 0,00012° (Ortschaften). Die App fragt nie selber Overpass oder geo.admin.ch.

## Fahrverbot-Daten neu bauen (selten)

`bash tools/fetch-noentry-raw.sh /pfad/osm-noentry` (6 Abfragen an Overpass mit 20 s Pause, nicht kürzen), dann `node tools/build-noentry.mjs /pfad/osm-noentry /pfad/osm-raw` → `data/noentry.json`. Danach Version erhöhen.

## Routen neu berechnen (selten nötig)

`node tools/fetch-routes.mjs` fragt einmalig den öffentlichen OSRM-Demo-Server (höchstens 1 Anfrage pro Sekunde, ca. 3 Minuten) und schreibt `data/routes-ab.json` und `data/pairs.json`. Die App selbst fragt **nie** einen Routendienst. Die Daten stammen aus OpenStreetMap (© OpenStreetMap-Mitwirkende, ODbL).

## Neue Version veröffentlichen

1. Änderungen machen.
2. Versionsnummer überall gleichzeitig erhöhen: `node tools/bump-version.mjs 2` (setzt `VERSION` in `sw.js`, `APP_VERSION` in `js/app.js` und alle `?v=` in `index.html`, `manifest.webmanifest` und den Modulen). Von Hand: `VERSION` in `sw.js`, `APP_VERSION` in `js/app.js` und überall `?v=N`.
3. Neue Dateien in die Liste `ASSETS` in `sw.js` eintragen (`npm test` meldet fehlende).
4. `npm test` und optional `npm run smoke` (Browser-Test, braucht Chrome; Screenshots in `/workspace/taxi-shots`).
5. `git add -A && git commit && git push`. GitHub Pages (Branch `main`, Ordner `/`) veröffentlicht automatisch. Auf dem Handy die App einmal schliessen und neu öffnen, damit die neue Version aktiv wird.

## Code-Überblick (für die Weiterentwicklung)

Nur HTML, CSS und ES-Module, keine Build-Schritte, keine Abhängigkeiten ausser Leaflet (`vendor/leaflet/`, BSD-2) und MapLibre GL JS 5.24.1 (`vendor/maplibre/`, BSD-3, die UMD-Datei mit eingebettetem Worker; Version 6 gibt es nur als ES-Modul).

| Datei | Inhalt |
|---|---|
| `index.html`, `styles.css` | Oberfläche (Hochformat zuerst, grosse Tippflächen) |
| `js/app.js` | Karte, Pins, Orte-Liste, eigene Orte, Sicherung, Navigation |
| `js/places.js` | feste Orte (Daten + Suche), Stufen, Typen, Rechteck |
| `js/geo.js` | Distanz (Haversine), Punkte, Formatierung |
| `js/quiz.js`, `js/quizmode.js` | Quiz-Logik (rein) und Bedienung: Lernen/Üben/Prüfen/Heute/Stufe 4 |
| `js/progress.js`, `js/repeat.js` | Lernstand (6 Boxen, Ampel) und Fehlerliste für Abbiegefragen/Aufgaben |
| `js/drive.js`, `js/drivemode.js` | Fahr-Rechenkern (rein) und Fahrmodus (Karte drehen oder 3D-Kamera, Navi-Balken, Fragen) |
| `js/map3d.js` | MapLibre + OpenFreeMap: Fahrersicht-Kamera (`follow`, `jumpTo` pro Bild), Strassen verstärken, optional Gebäude, Pins, Linien, Rückfall bei fehlendem WebGL |
| `js/labels.js` | grosse Namen: vier Plätze pro Pin, Überlappungen vermeiden (für Leaflet und MapLibre) |
| `js/game.js`, `js/gamemode.js`, `js/controls.js` | Spielmodus: Graph, Fahrphysik, Missionen, Dijkstra (rein, Node-getestet) · Bedienung/HUD/Menüs · Eingabe (Touch, Tastatur, Gamepad) |
| `js/restrict.js` | Fahrverbot: rot-weisse Linien und Zeichen in der 2D-Karte, Zeichen für die Fahrersicht (Daten `data/noentry.json`) |
| `js/navi.js` | Navi-Look: Abbiegewinkel → Pfeil, Banner-Text, Restzeit/Ankunft, Pfeil-SVG (rein, Node-getestet), Strassennamen-Etiketten, freies Verschieben + «Zentrieren» |
| `js/sat.js` | Satellit: swisstopo-Kachelebene (Leaflet), Schalter für alle `.sat-btn`, Wahl in `settings.satellite` |
| `js/puzzle-logic.js` | Regionen-Puzzle (rein): Mischen, Einrasten, Zeit, Projektion, Node-getestet |
| `js/puzzle.js` | Puzzle-Seite: OSM-Karte, Ausschneiden der Teile, Ziehen, Leiste |
| `puzzle.html` / `puzzle.css` | Eigene Puzzle-Seite |
| `data/regions.json` | Regionsgrenzen Lerngebiet (OSM, ODbL), einmalig vorbereitet |
| `data/regions-zh.json` / `-zg` / `-sg` / `-sz` / `-ch` | Bezirke ZH, Gemeinden ZG, Wahlkreise SG, Bezirke SZ, 26 Kantone |
| `js/overview.js` | Übersichtskarte und Minikarte (Fahr- und Spielmodus) |
| `js/zoomctl.js` | Zoom während der Fahrt: Knöpfe, Pinch, Mausrad, Tasten, Zuschlag `settings.driveZoom` |
| `js/store.js` | localStorage, JSON-Sicherung |
| `js/ui.js` | kleine DOM-Helfer, Sprachausgabe |
| `sw.js`, `manifest.webmanifest` | Offline und Installation |
| `data/*.json` | vorberechnete Routen (`tools/fetch-routes.mjs`) und Strassennetz `graph.json` (`tools/fetch-graph-raw.sh` + `tools/build-graph.mjs`) |
| `tests/` | `places`/`logic`/`static`/`game` `.test.mjs` (Node), `browser-smoke.mjs` (2D), `browser-3d.mjs` (3D, Spiel, Übersicht, iPad), `cdp.mjs` (Helfer), `webkit-smoke.py` |

Speicher im Browser: `localStorage`-Schlüssel `taxi-lernkarte-v1` (eigene Orte, Einstellungen, Lernstand, Bestwerte, Fehlerliste).

## Tests

```
npm test          # Node-Tests: Orte (Rechteck, Dubletten), Distanz/Quiz, Lernstand, Sicherung, Routen, Fahrlogik, Service Worker
npm run smoke     # echter Chrome (headless): 2D-Test und Spiel-Test in 2D (Touch, Übersicht, iPad-Grössen, Bildrate); Screenshots in /workspace/taxi-shots und /workspace/taxi-shots/v2
node tests/browser-view.mjs   # Fahrersicht (braucht Internet): Bearing = Heading, Pitch, Umschalter, Fallback, Zoom, Übersicht, Layouts, Bildrate
node tests/browser-3d.mjs   # nur für die alte 3D-Ansicht mit Gebäuden (braucht Internet, öffnet die App mit ?3d=1)
node tests/browser-map-layout.mjs  # Puzzle-Knopf, Horgen-Knopf/Filter und Zoom ohne Ueberlappung (braucht Internet fuer OSM-Kacheln)
node tests/browser-horgen.mjs  # Bezirk Horgen: Panel, Filter, Abzeichen, Strassen, Quiz, Lernstand (braucht Internet fuer OSM-Kacheln)
node tests/browser-puzzle-neustart.mjs  # Nach dem Lösen «Nochmals»/«Andere Karte», «Neu starten» während des Spiels, alle Puzzle-Arten; Screenshots /workspace/taxi-shots/puzzle-neustart
node tests/browser-puzzle-kantone.mjs  # Puzzle-Gebiete ZH/ZG/SZ: Stufen nur auf Wunsch, alle 102 Karten laden, Namen lesbar und ohne Überdeckung, lösen, Layout Handy/Quer/iPad; Screenshots /workspace/taxi-shots/puzzle-kantone
node tests/browser-puzzle.mjs  # Regionen-Puzzle: Karte, Mischen, Einrasten, Fertig (braucht Internet fuer OSM-Kacheln)
node tests/browser-navi.mjs  # Navi-Look: Banner, Neuberechnung, Layout ohne Überdeckung (5 Grössen), Satellit 2D + Fahrersicht, Zentrieren (Fahrersicht/Satellit brauchen Internet)
node tests/browser-ban.mjs   # Fahrverbot: Panel-Reihenfolge, «Selber steuern», Sperre (Text, Vibration, Punktabzug), Markierung in 2D und Fahrersicht (Fahrersicht braucht Internet)
python3 tests/webkit-smoke.py   # WebKit (Playwright): Fehler, Layout, Touch-Eigenschaften (braucht `python3 -m playwright install webkit`)
```

## Lizenz und Quellen

MIT-Lizenz (siehe `LICENSE`). Kartendaten © OpenStreetMap-Mitwirkende (ODbL, <https://www.openstreetmap.org/copyright>). Leaflet © Volodymyr Agafonkin (BSD-2-Clause). Routen: OSRM-Demo-Server auf OSM-Daten, einmalig abgerufen.

**Puzzle-Gebiete Zürich, Zug, Schwyz** (`data/pz/*.json`): Gemeinde- und Kreisgrenzen © OpenStreetMap-Mitwirkende (ODbL). Ortschaften: Amtliches Ortschaftenverzeichnis © swisstopo (Open Government Data, freie Nutzung mit Quellenangabe, <https://www.swisstopo.admin.ch/de/nutzungsbedingungen-kostenlose-geodaten-und-geodienste>), abgerufen am 04.12.2026 und an der OSM-Gemeindegrenze zugeschnitten (vereinfacht, daher keine amtliche Grenze). Der Quellenhinweis steht in der Puzzle-Karte.

**3D-Karte – OpenFreeMap** (<https://openfreemap.org>): kostenlos, **ohne Schlüssel und ohne Konto**. Nutzungsbedingungen (Stand 14.10.2026, <https://openfreemap.org/tos/>): öffentlicher Dienst «as-is» ohne Garantie, kein automatisches Abgreifen von Daten, Offline-Downloads nur bis 3000 Kacheln/50 MB mit höchstens 4 parallelen Anfragen und eigenem User-Agent. Die App lädt **nur, was gerade angezeigt wird** (kein Vorab-Laden) und merkt sich höchstens 600 Dateien 7 Tage. Pflicht-Quellenangabe «OpenFreeMap © OpenMapTiles, Daten von OpenStreetMap» steht in der Karte. Der Dienst kann jederzeit eingestellt werden: dann bleibt die 2D-Karte. Eigene Hosting-Option: <https://github.com/hyperknot/openfreemap>. Vektordaten © OpenMapTiles (CC-BY 4.0) / OpenStreetMap-Mitwirkende (ODbL). MapLibre GL JS © MapLibre-Mitwirkende (BSD-3-Clause).

**Strassennetz für den Spielmodus** (`data/graph.json`): OpenStreetMap-Daten (ODbL), einmalig am 19.11.2026 in 6 Abfragen mit 20 s Pause über den Overpass-Server `overpass.openstreetmap.fr` geholt (`tools/fetch-graph-raw.sh`) und mit `tools/build-graph.mjs` in einen kleinen Graphen umgewandelt (Kreuzungen/Kanten, grösste zusammenhängende Komponente, 660 KB). Die App selbst fragt nie einen Overpass-Server.
