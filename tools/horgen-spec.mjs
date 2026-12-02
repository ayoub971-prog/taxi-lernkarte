// Handgepflegte Vorgabe fuer tools/build-horgen.mjs: welche Ziele, Strassen und Verbindungen gelernt werden.
// Alles hier ist gegen OpenStreetMap und offizielle Seiten geprueft (siehe `korrekturen`/`gestrichen` und UEBERGABE.md).
// Koordinaten, Adressen und die Gemeinde-Zuordnung kommen NICHT von hier, sondern aus OSM (build-horgen.mjs).
// status: 'ok' (Ayoubs Liste stimmt), 'korrigiert' (Name/Gemeinde angepasst), 'ergaenzt' (neu, von uns, markiert).

const ok = 'ok', kor = 'korrigiert', erg = 'ergaenzt';
// z(id, gemeinde-in-Ayoubs-Liste, Typ, Name, Label, osm|ref, extra)
const z = (id, gemAyoub, type, name, label, src, extra = {}) => ({ id, gemAyoub, type, name, label, ...(src.startsWith('ref:') ? { ref: src.slice(4) } : { osm: src }), ...extra });

export const SPEC = {
  gemeinden: [
    { id: 'waedenswil', order: 1, note: 'Zuerst lernen: grösste Gemeinde, seit 2019 mit Schönenberg und Hütten.' },
    { id: 'horgen', order: 2, note: 'Seit 2018 mit Hirzel. Spital, Bahnhof und Fähre.' },
    { id: 'thalwil', order: 3, note: 'Zusammen mit Oberrieden lernen.' },
    { id: 'oberrieden', order: 4, note: 'Zwischen Thalwil und Horgen.' },
    { id: 'richterswil', order: 5, note: 'Mit Samstagern und Burghalden.' },
    { id: 'adliswil', order: 6, note: 'Im Sihltal.' },
    { id: 'langnau', order: 7, note: 'Langnau am Albis mit Gattikon und Sihlwald-Nähe.' },
    { id: 'kilchberg', order: 8, note: 'Am Stadtrand von Zürich.' },
    { id: 'rueschlikon', order: 9, note: 'Zwischen Thalwil und Kilchberg.' },
  ],

  ziele: [
    // ---- Wädenswil ----
    z('waedenswil', 'waedenswil', 'Bahnhof', 'Wädenswil (Bahnhof)', 'Wädenswil', 'ref:waedenswil', { status: ok }),
    z('au-zh', 'waedenswil', 'Bahnhof', 'Au ZH (Bahnhof)', 'Au ZH', 'ref:au-zh', { status: ok }),
    z('w-zuerisee-center', 'waedenswil', 'Einkauf', 'Zürisee Center', 'Zürisee Center', 'way/120209393', { status: ok, note: 'Einkaufszentrum an der Rütistrasse.' }),
    z('w-oberdorf', 'waedenswil', 'Einkauf', 'Zentrum Oberdorf', 'Zentrum Oberdorf', 'node/1836743264', { status: kor, vorher: 'Einkaufszentrum Zentrum Oberdorf', k: 'In OSM nur als Parking «Zentrum Oberdorf» (Wädenswil, Oberdorf) bestätigt, kein eigenes Einkaufszentrum. Punkt = Parking.', note: 'Oberdorf: Parkhaus und Läden beim Stadthaus.' }),
    z('w-schloss', 'waedenswil', 'Ort', 'Schloss Wädenswil', 'Schloss Wädenswil', 'way/931750575', { status: ok, note: 'Auf dem Hügel über der Stadt (Forschungsanstalt, Hochschule).' }),
    z('w-strandbad', 'waedenswil', 'Ort', 'Strandbad Rietliau', 'Strandbad Rietliau', 'way/98635386', { status: ok, address: 'Seeweg 64' }),
    z('w-hafen-rietliau', 'waedenswil', 'Hafen', 'Hafen Rietliau', 'Hafen Rietliau', 'way/98633716', { status: kor, vorher: 'Seerettungsdienst/Hafen', k: 'Der Seerettungsdienst sitzt in Horgen, nicht in Wädenswil. Für Wädenswil bleibt der Hafen Rietliau.', note: 'Hafen am See bei der Rietliau.' }),
    z('w-campus-reidbach', 'waedenswil', 'Amt', 'ZHAW Campus Reidbach', 'Campus Reidbach', 'node/11037266739', { status: kor, vorher: 'Reidbachhalle', k: 'Eine «Reidbachhalle» gibt es in OSM und auf der Gemeindeseite nicht; im Reidbach-Quartier liegt der ZHAW Campus Reidbach.', note: 'Hochschulstandort im Reidbach-Quartier.' }),
    z('w-stadthaus', 'waedenswil', 'Amt', 'Stadthaus Wädenswil', 'Stadthaus', 'way/146301282', { status: erg, k: 'Neu: Stadtverwaltung (Florhofstrasse 6), häufiges Ziel.', note: 'Stadtverwaltung Wädenswil.' }),
    z('waedenswil-zentrum', 'waedenswil', 'Ort', 'Wädenswil (Zentrum)', 'Wädenswil Zentrum', 'ref:waedenswil-zentrum', { status: ok }),
    z('schloss-au', 'waedenswil', 'Ort', 'Schloss Au (Halbinsel Au)', 'Schloss Au', 'ref:schloss-au', { status: ok }),
    z('schoenenberg', 'waedenswil', 'Ort', 'Schönenberg ZH', 'Schönenberg', 'ref:schoenenberg', { status: ok, note: 'Seit 2019 Teil von Wädenswil, Bergdorf über der Schönenbergstrasse.' }),
    z('w-huetten', 'waedenswil', 'Ort', 'Hütten (Dorf)', 'Hütten', 'node/240043928', { status: erg, k: 'Neu: Hütten (seit 2019 Teil von Wädenswil) fehlte als Ziel.', note: 'Bergdorf südlich von Schönenberg, seit 2019 Teil von Wädenswil.' }),
    // ---- Horgen ----
    z('horgen', 'horgen', 'Bahnhof', 'Horgen (Bahnhof)', 'Horgen', 'ref:horgen', { status: kor, vorher: 'Bahnhof Horgen See', k: 'Der Seebahnhof heisst im Fahrplan und in OSM nur «Horgen» (kein «Horgen See»).' }),
    z('h-oberdorf', 'horgen', 'Bahnhof', 'Horgen Oberdorf (Bahnhof)', 'Horgen Oberdorf', 'node/1273321595', { status: ok, note: 'Haltestelle der Sihltalbahn-Linie an der Oberdorfstrasse, oberhalb des Seebahnhofs.' }),
    z('see-spital-horgen', 'horgen', 'Spital', 'See-Spital Horgen', 'See-Spital', 'ref:see-spital-horgen', { status: ok, address: 'Asylstrasse 19', note: 'Einziges Akutspital der Region mit Notfall. Adresse Asylstrasse 19 stimmt.' }),
    z('h-gemeindehaus', 'horgen', 'Amt', 'Gemeindehaus Horgen', 'Gemeindehaus', 'way/31697924', { status: ok, address: 'Bahnhofstrasse 10', note: 'Adresse Bahnhofstrasse 10 stimmt (OSM und Gemeindeseite).' }),
    z('h-bezirksgericht', 'horgen', 'Amt', 'Bezirksgericht Horgen', 'Bezirksgericht', 'node/6241153753', { status: ok }),
    z('faehre-horgen', 'horgen', 'Hafen', 'Fähre Horgen–Meilen', 'Fähre Horgen–Meilen', 'ref:faehre-horgen', { status: ok }),
    z('h-schinzenhof', 'horgen', 'Einkauf', 'Schinzenhof', 'Schinzenhof', 'way/31697962', { status: ok, note: 'Geschäftshaus mit Läden und Parking im Dorfkern, an der Alten Landstrasse.' }),
    z('h-bocken', 'horgen', 'Ort', 'Landgut Bocken', 'Landgut Bocken', 'node/13829082624', { status: ok, note: 'Hotel und Seminarort am See zwischen Horgen und Wädenswil.' }),
    z('h-sust', 'horgen', 'Ort', 'Ortsmuseum Sust', 'Sust Museum', 'node/259768716', { status: ok, note: 'Ortsmuseum Sust am Dorfplatz.' }),
    z('h-horgenberg', 'horgen', 'Ort', 'Horgenberg', 'Horgenberg', 'node/1388717365', { status: ok, note: 'Ortsteil oberhalb von Horgen, Lage ungefähr.' }),
    z('h-hirzel', 'horgen', 'Ort', 'Hirzel (Dorf)', 'Hirzel', 'node/29973136', { status: erg, k: 'Neu als Ziel: Hirzel (seit 2018 Teil von Horgen) fehlte unter den Zielen.', note: 'Dorf auf der Höhe; seit 2018 Teil von Horgen.' }),
    z('kaepfnach', 'horgen', 'Ort', 'Käpfnach (Horgen)', 'Käpfnach', 'ref:kaepfnach', { status: ok }),
    // ---- Thalwil ----
    z('thalwil', 'thalwil', 'Bahnhof', 'Thalwil (Bahnhof)', 'Thalwil', 'ref:thalwil', { status: ok }),
    z('t-gemeindehaus', 'thalwil', 'Amt', 'Gemeindehaus Thalwil', 'Gemeindehaus', 'way/38728719', { status: ok, address: 'Alte Landstrasse 112' }),
    z('t-boenicenter', 'thalwil', 'Einkauf', 'Bönicenter', 'Bönicenter', 'way/34281619', { status: ok, address: 'Bönirainstrasse 4' }),
    z('t-seeanlage-farb', 'thalwil', 'Ort', 'Seeanlage Farb', 'Seeanlage Farb', 'way/95851770', { status: ok }),
    z('thalwil-zentrum', 'thalwil', 'Ort', 'Thalwil (Zentrum)', 'Thalwil Zentrum', 'ref:thalwil-zentrum', { status: ok }),
    // ---- Oberrieden ----
    z('oberrieden', 'oberrieden', 'Bahnhof', 'Oberrieden (Bahnhof)', 'Oberrieden', 'ref:oberrieden', { status: kor, vorher: 'Bahnhof Oberrieden See', k: 'Der Seebahnhof heisst «Oberrieden» (Fahrplan und OSM), nicht «Oberrieden See».' }),
    z('o-dorf', 'oberrieden', 'Bahnhof', 'Oberrieden Dorf (Bahnhof)', 'Oberrieden Dorf', 'node/1273164743', { status: ok }),
    z('o-gemeindehaus', 'oberrieden', 'Amt', 'Gemeindehaus Oberrieden', 'Gemeindehaus', 'way/44115969', { status: ok, address: 'Alte Landstrasse 32' }),
    // ---- Richterswil / Samstagern ----
    z('richterswil', 'richterswil', 'Bahnhof', 'Richterswil (Bahnhof)', 'Richterswil', 'ref:richterswil', { status: ok }),
    z('samstagern', 'richterswil', 'Bahnhof', 'Samstagern (Bahnhof)', 'Samstagern', 'ref:samstagern', { status: ok, note: 'Ortsteil von Richterswil im Hinterland.' }),
    z('r-burghalden', 'waedenswil', 'Bahnhof', 'Burghalden (Bahnhof)', 'Burghalden', 'node/3080372082', { status: kor, vorher: 'Bahnhof Burghalden (bei Wädenswil)', k: 'Der Bahnhof Burghalden liegt in Richterswil, nicht in Wädenswil.', note: 'Haltestelle der Seelinie am Ortsrand von Richterswil.' }),
    z('r-gemeindeverwaltung', 'richterswil', 'Amt', 'Gemeindeverwaltung Richterswil', 'Gemeindehaus', 'way/25808833', { status: ok, address: 'Seestrasse 19' }),
    z('r-horn', 'richterswil', 'Ort', 'Horn (Richterswil)', 'Horn', 'node/281384749', { status: ok, note: 'Landzunge am See in Richterswil; Punkt = Café Horn.' }),
    z('r-strandbad', 'richterswil', 'Ort', 'Strandbad Richterswil', 'Strandbad Richterswil', 'way/98599508', { status: ok, address: 'Strandweg' }),
    z('r-dorfzentrum', 'richterswil', 'Ort', 'Richterswil (Dorfzentrum)', 'Dorfzentrum', 'node/294171945', { status: ok }),
    // ---- Adliswil ----
    z('a-bahnhof', 'adliswil', 'Bahnhof', 'Adliswil (Bahnhof)', 'Adliswil', 'node/1265111168', { status: ok, note: 'Endstation der Sihltalbahn S4 und der S10 vom HB.' }),
    z('a-stadthaus', 'adliswil', 'Amt', 'Stadthaus Adliswil', 'Stadthaus', 'way/967985318', { status: ok, note: 'Stadtverwaltung Adliswil.' }),
    z('a-felsenegg', 'adliswil', 'Ort', 'Luftseilbahn Adliswil–Felsenegg (Talstation)', 'Luftseilbahn Felsenegg', 'way/113718028', { status: ok, address: 'Zelgstrasse 80' }),
    z('a-sunnemaert', 'adliswil', 'Einkauf', 'Center Sunnemärt', 'Center Sunnemärt', 'way/238114269', { status: erg, k: 'Neu: Einkaufszentrum beim Bahnhof (Albisstrasse 10), häufiges Ziel.', address: 'Albisstrasse 10' }),
    // ---- Langnau am Albis ----
    z('l-bahnhof', 'thalwil', 'Bahnhof', 'Langnau-Gattikon (Bahnhof)', 'Langnau-Gattikon', 'node/1265472081', { status: kor, vorher: 'Bahnhof Gattikon (Thalwil)', k: 'Es gibt keinen «Bahnhof Gattikon»: der Bahnhof heisst Langnau-Gattikon und liegt in Langnau am Albis, nicht in Thalwil.', note: 'Sihltalbahn S4, Ortsteil Gattikon grenzt an Thalwil.' }),
    z('l-gemeindehaus', 'langnau', 'Amt', 'Gemeindehaus Langnau am Albis', 'Gemeindehaus', 'way/28289646', { status: ok, address: 'Neue Dorfstrasse 14' }),
    z('l-sihlwald', 'langnau', 'Bahnhof', 'Sihlwald (Bahnhof)', 'Sihlwald', 'node/1265471983', { status: ok, note: 'Haltestelle beim Wildnispark Zürich.' }),
    z('l-besucherzentrum', 'langnau', 'Ort', 'Wildnispark Zürich Sihlwald (Besucherzentrum)', 'Besucherzentrum Sihlwald', 'node/5713322925', { status: ok }),
    // ---- Kilchberg ----
    z('kilchberg', 'kilchberg', 'Bahnhof', 'Kilchberg (Bahnhof)', 'Kilchberg', 'ref:kilchberg', { status: ok }),
    z('k-lindt', 'kilchberg', 'Ort', 'Lindt Home of Chocolate', 'Lindt Home of Chocolate', 'way/715436712', { status: ok, address: 'Schokoladenplatz 1', note: 'Schokoladenmuseum von Lindt & Sprüngli, am See.' }),
    z('k-gemeindehaus', 'kilchberg', 'Amt', 'Gemeindehaus Kilchberg', 'Gemeindehaus', 'node/445817754', { status: ok }),
    z('k-sanatorium', 'kilchberg', 'Spital', 'Sanatorium Kilchberg (Klinik)', 'Sanatorium Kilchberg', 'way/673614566', { status: erg, k: 'Neu: Das See-Spital Kilchberg ist als Spital geschlossen (Akutmedizin seit 2023 in Horgen). In Kilchberg bleibt die Klinik Sanatorium Kilchberg.', address: 'Alte Landstrasse 70' }),
    // ---- Rüschlikon ----
    z('rueschlikon', 'rueschlikon', 'Bahnhof', 'Rüschlikon (Bahnhof)', 'Rüschlikon', 'ref:rueschlikon', { status: ok }),
    z('rue-gemeindehaus', 'rueschlikon', 'Amt', 'Gemeindehaus Rüschlikon', 'Gemeindehaus', 'way/48195003', { status: ok, address: 'Pilgerweg 29' }),
    z('rue-park', 'rueschlikon', 'Ort', 'Park im Grüene', 'Park im Grüene', 'way/30296202', { status: ok, address: 'Alsenstrasse 40', note: 'Park mit Restaurant und Seminarhotel oberhalb von Rüschlikon.' }),
  ],

  // Strassen je Gemeinde (nur Namen, die es dort in OSM wirklich gibt)
  strassen: {
    waedenswil: ['Zugerstrasse', 'Seestrasse', 'Schönenbergstrasse', 'Einsiedlerstrasse', 'Etzelstrasse', 'Florhofstrasse', 'Oberdorfstrasse', 'Hirzelstrasse', 'Auweg'],
    horgen: ['Seestrasse', 'Alte Landstrasse', 'Bahnhofstrasse', 'Zugerstrasse', 'Einsiedlerstrasse', 'Asylstrasse', 'Bergstrasse', 'Tödistrasse', 'Waldeggstrasse', 'Seeblickstrasse'],
    thalwil: ['Gotthardstrasse', 'Alte Landstrasse', 'Seestrasse', 'Zürcherstrasse', 'Dorfstrasse', 'Tischenloostrasse', 'Gattikonerstrasse'],
    richterswil: ['Seestrasse', 'Zugerstrasse', 'Dorfstrasse', 'Bergstrasse', 'Etzelstrasse', 'Samstagernstrasse'],
    adliswil: ['Sihltalstrasse', 'Zürichstrasse', 'Albisstrasse'],
  },
  // zusaetzlich abgefragt (nur zum Pruefen, wo ein Name sonst noch vorkommt)
  suche: ['Rietwisstrasse', 'Wädenswilerstrasse'],
  // Strassen, die in OSM nur als kleine Wege (service/track) eingetragen sind
  alleWege: ['Auweg'],

  // Verbindungen: `antwort` = akzeptierte Strassen, `gems` = Gemeinden, in denen die Strasse hervorgehoben wird
  verbindungen: [
    { id: 'v-horgen-waedenswil', von: 'Horgen', nach: 'Wädenswil', antwort: ['Seestrasse'], gems: ['horgen', 'waedenswil'], note: 'Hauptstrasse 3 am linken Seeufer.' },
    { id: 'v-horgen-hirzel', von: 'Horgen', nach: 'Hirzel', antwort: ['Zugerstrasse'], gems: ['horgen'], note: 'Von Horgen über die Zugerstrasse hinauf nach Hirzel.', k: 'Ayoubs «Zugerstrasse/Hirzelstrasse» korrigiert: die Hirzelstrasse liegt in Wädenswil und gehört zur Schönenberg-Route, nicht zur Strecke Horgen–Hirzel.' },
    { id: 'v-waedenswil-schoenenberg', von: 'Wädenswil', nach: 'Schönenberg', antwort: ['Schönenbergstrasse'], gems: ['waedenswil'], note: 'Im Dorf Schönenberg heisst sie später Wädenswilerstrasse.' },
    { id: 'v-waedenswil-richterswil', von: 'Wädenswil', nach: 'Richterswil', antwort: ['Seestrasse'], gems: ['waedenswil', 'richterswil'], note: 'Hauptstrasse 3 am Seeufer.' },
    { id: 'v-waedenswil-autobahn', von: 'Wädenswil', nach: 'Autobahn A3', antwort: ['Zugerstrasse'], gems: ['waedenswil'], note: 'Zugerstrasse, dann Rietwisstrasse zum A3-Anschluss Wädenswil.' },
    { id: 'v-thalwil-horgen', von: 'Thalwil', nach: 'Horgen', antwort: ['Seestrasse', 'Alte Landstrasse'], gems: ['thalwil', 'horgen'], note: 'Seestrasse (Hauptstrasse 3); die Alte Landstrasse läuft durch Oberrieden.' },
    { id: 'v-thalwil-adliswil', von: 'Thalwil', nach: 'Adliswil', antwort: ['Albisstrasse', 'Sihltalstrasse'], gems: ['thalwil', 'adliswil'], note: 'Kürzeste Route: über Rüschlikon und die Albisstrasse; mit Umweg über Langnau die Sihltalstrasse.', k: 'Ayoubs «Sihltalstrasse» ist nur die Route über Langnau; die kürzeste Strecke Thalwil–Adliswil führt über die Albisstrasse. Beide gelten als richtig.' },
    { id: 'v-horgen-zuerich', von: 'Horgen', nach: 'Zürich', antwort: ['Seestrasse', 'A3'], gems: ['horgen', 'thalwil'], note: 'Seestrasse (Hauptstrasse 3) oder Autobahn A3 ab Thalwil.' },
    { id: 'v-richterswil-samstagern', von: 'Richterswil', nach: 'Samstagern', antwort: ['Samstagernstrasse', 'Bergstrasse'], gems: ['richterswil'], note: 'Samstagernstrasse oder Bergstrasse (Kantonsstrasse 388).', k: 'Die Routenabfrage nimmt meist die Bergstrasse; die Samstagernstrasse stimmt auch. Beide gelten.' },
    { id: 'v-thalwil-langnau', von: 'Thalwil', nach: 'Langnau-Gattikon', antwort: ['Gattikonerstrasse'], gems: ['thalwil', 'langnau'], note: 'Gattikonerstrasse von Thalwil hinauf nach Gattikon.', neu: true },
    { id: 'v-adliswil-sihlcity', von: 'Adliswil', nach: 'Sihlcity', antwort: ['Albisstrasse', 'Zürichstrasse'], gems: ['adliswil'], note: 'Albisstrasse/Zürichstrasse nach Norden, dann Autobahn A3 und Allmendstrasse.', neu: true },
  ],

  korrekturen: [
    { was: 'Spital Thalwil', art: 'gestrichen', text: 'Gibt es nicht. In Thalwil steht kein Spital; das nächste ist das See-Spital Horgen.' },
    { was: 'Spital Wädenswil / Gesundheitsstandorte', art: 'gestrichen', text: 'Das Spital Wädenswil ist seit 2005 geschlossen (Zusammenlegung mit Horgen im See-Spital). Notfall: See-Spital Horgen.' },
    { was: 'See-Spital Kilchberg', art: 'gestrichen', text: 'Als Spital geschlossen (Akutmedizin seit 2023 in Horgen, Standort Kilchberg bis Ende 2025). Bleibt: Sanatorium Kilchberg (Klinik).' },
    { was: 'Spital-/Gesundheitsstandorte Adliswil', art: 'gestrichen', text: 'Adliswil hat kein Spital; nächstes: See-Spital Horgen oder Triemli.' },
    { was: 'Sihlcity-Verbindung (Adliswil)', art: 'korrigiert', text: 'Kein Ziel in Adliswil, sondern eine Verbindung: jetzt als Verbindung Adliswil–Sihlcity geführt (Sihlcity ist ein bestehender Ort).' },
    { was: 'Hirzelstrasse (Horgen)', art: 'korrigiert', text: 'Gibt es in Horgen nicht; die Hirzelstrasse liegt in Wädenswil (Zufahrt Schönenberg/Hirzel-Seite). Unter Wädenswil geführt.' },
    { was: 'Bergstrasse (Wädenswil)', art: 'gestrichen', text: 'In Wädenswil in OSM nicht vorhanden (Bergstrasse gibt es in Horgen, Richterswil, Thalwil, Kilchberg).' },
    { was: 'Seeblickstrasse (Wädenswil)', art: 'korrigiert', text: 'Gibt es nur in Horgen, nicht in Wädenswil. Unter Horgen geführt.' },
    { was: 'Bahnhofstrasse (Adliswil)', art: 'gestrichen', text: 'In Adliswil in OSM nicht vorhanden (Bahnhofstrasse gibt es in Horgen, Thalwil, Wädenswil, Oberrieden, Kilchberg, Rüschlikon).' },
    { was: 'Auweg (Wädenswil)', art: 'ok', text: 'Stimmt, aber nur als kleine Wege (in OSM keine Hauptstrasse); in der Karte als schmale Linie.' },
    { was: 'Hinweis «Hirzel zu Horgen, Hütten und Schönenberg zu Wädenswil»', art: 'ok', text: 'Stimmt: Hirzel seit 2018 bei Horgen, Hütten und Schönenberg seit 2019 bei Wädenswil. Bezirk Horgen hat damit 9 Gemeinden.' },
  ],
  gestrichen: ['Spital Thalwil', 'Spital Wädenswil', 'See-Spital Kilchberg', 'Spital Adliswil', 'Bergstrasse Wädenswil', 'Bahnhofstrasse Adliswil'],
  poiAus: ['Spar Express', 'Mehrzweckhalle Pünt', 'Cantina Theresa', 'Tanne Schweizerische Stiftung für Taubblinde', 'SWS Rehabilitationszentrum Sunedörfli'],
};
