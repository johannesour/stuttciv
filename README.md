# Stuttciv

Die Region Stuttgart als Strategiespiel-Karte, nach dem Vorbild von [usaciv](https://karpathy.ai/usaciv/). Sie zeigt 179 Gemeinden auf einem Hex-Gitter, gebaut ausschließlich aus offenen Daten. Code und Grafik sind eigenständig.

Live: https://wrs.startup-stuttgart.de · Autor: Johannes Ellenberg · [Impressum](https://startup-stuttgart.de/impressum)

## Aufbau

```
pipeline/   Python (uv): lädt Quellen nach raw/, baut site/data/*.json
site/       statische Seite (Vanilla-JS-Module, Canvas 2D), keine Build-Tools
raw/        Download-Cache (nicht im Git)
```

## Starten

```bash
python3 pipeline/serve.py
```

Danach http://localhost:8417 öffnen.

## Neues Thema ergänzen

Themen liegen als Erweiterungen in `site/js/features/`. Vorlage ist `regionalplan.js`:

1. Ein Pipeline-Skript schreibt `site/data/<name>.json`. In `pipeline/build_manifest.py` kommt der Name zu `FEATURE`.
2. `site/js/features/<name>.js` nennt die Datei unter `data` und meldet in `install(api, daten)` Kennzeichen (`api.badge`), Panel-Abschnitte (`api.section`), Ebenen mit Orten, Strömen, Wegen oder Liniennetzen (`api.layer`), Beiträge für den Berater-Dialog (`api.fact`, `api.quote`) und Meldungen fürs Laufband (`api.ticker`) an. Beispiele für Ebenen: `militaer.js`, mit Links `gruenderorte.js`, mit Abgleich gegen die Wunder `weltmarktfuehrer.js`, mit Panel-Abschnitt und Beratersätzen `ressourcen.js`, Ströme `pendler.js`, Wege `verkehr.js`, Liniennetz `oepnv.js`. Aufbau und Felder stehen in `site/js/core/plugins.js`.
3. Eintrag in `site/js/features/index.js`.
4. `python3 pipeline/serve.py` starten und <http://127.0.0.1:8417/dev/smoke.html> öffnen: Die Seite prüft alle Steckbriefe, Dossiers, Tooltips, Legenden und Suchziele mit den echten Daten.

Civ- und Sci-Fi-Ansicht zeigen die Beiträge dann von selbst. Linsen kommen weiter aus `pipeline/build_lenses.py`.

## Daten neu bauen

```bash
pipeline/run_all.sh
```

Die Zensus-2022-Linsen (Alter, Miete, Eigentum, Leerstand, Religion, Heizung) stammen aus den frei herunterladbaren 100-m-Gitterdaten und brauchen keinen Account. Für die Regionaldatenbank (Wachstum, Steuern, Arbeitslose, Insolvenzen, Gewerbeanzeigen, Industrie) liest die Pipeline Zugangsdaten aus `.env` (`GENESIS_TOKEN` oder `GENESIS_USER`/`GENESIS_PASSWORD`). Ohne sie werden diese Schritte übersprungen.

Nicht enthalten, weil nicht maschinenlesbar verfügbar: Ergebnisse der Kommunalwahl 2024 je Gemeinde und eine vollständige Liste einzelner Startups.

## Quellen

| Quelle | Wofür |
|---|---|
| BKG VG250 | Gemeinde- und Kreisgrenzen, Ortsmittelpunkte |
| Destatis GV-ISys (31.12.2024) | Einwohner, Fläche |
| BA Gemeindedaten (30.06.2025) | Beschäftigte am Wohn- und Arbeitsort, Pendler, Betriebe |
| Pendleratlas der Statistischen Ämter (2024) | Pendlerströme, Tagesbevölkerung |
| Zensus 2022, Gitterdaten 100 m | Alter, Miete, Wohneigentum, Leerstand, Religion, Heizenergie je Hex |
| Statistisches Landesamt BW, Bericht A VI 5 (30.06.2024) | Arbeitsplätze nach Wirtschaftsbereichen, Teilzeit, Auszubildende je Gemeinde |
| Regionaldatenbank (GENESIS) | Bevölkerung 2025, Gewerbesteuer 2016–2024, Einkommensteueranteil, Flächennutzung, Arbeitslose, Übernachtungen, Studierende, Insolvenzen, Gewerbeanzeigen, Niederlassungen, Industrie |
| Regionalplan Stuttgart, XPlanung (Geoportal Raumordnung BW) | Unter- und Kleinzentren, Grünzüge, Siedlungsentwicklung, Flächen für Solarparks |
| Landesentwicklungsplan BW 2002 | Oberzentrum und Mittelzentren |
| Marktstammdatenregister (Bundesnetzagentur) | Solaranlagen, Speicher, Windkraft und Großanlagen je Gemeinde |
| Wikipedia (Infoboxen) | Bürgermeister und Landräte |
| abgeordnetenwatch.de, Bundeswahlleiterin | Bundestagsabgeordnete je Wahlkreis |
| VGR der Länder (Kreise) | BIP, Erwerbstätige nach Branchen, verfügbares Einkommen |
| Bundeswahlleiterin (BTW 2025) | Zweitstimmen und Wahlbeteiligung je Gemeinde |
| Copernicus DEM GLO-30 | Höhe, Relief |
| ESA WorldCover 2021 | Wald, Acker, Grünland, Bebauung |
| VVS-Netz in OpenStreetMap | S-Bahn- und Stadtbahnlinien, Haltestellen |
| Weltmarktführer-Index DACH | Weltmarktführer mit Sitz in der Region (nur Fakten, mit Link aufs Profil) |
| OpenStreetMap (Geofabrik) | Flüsse, Straßen, Schiene, Bahnhöfe, Weinberge, Streuobst, Kraftwerke, Coworking- und Gründerzentren |
| Wikidata | Fakten zu kuratierten Wundern, Hochschulen und Konzernsitzen |

Jede Datei wird mit URL, Abrufdatum und SHA-256 in `pipeline/sources_registry.json` festgehalten und in der App unter „Quellen“ angezeigt. `pipeline/validate.py` prüft die Plausibilität.

## Tests

```bash
npm install
npx playwright install chromium firefox webkit
npm test            # Unit- und Datentests, danach Frontend-Tests lokal
npm run test:live   # Frontend- und Sicherheitstests gegen wrs.startup-stuttgart.de
```

- `tests/unit`: Module (Formatierung, Hexgitter, Kamera, Linsen, S-Bahn-Netz, Sprites) und Integrität von `site/data`
- `tests/e2e`: Laden, Footer, Erstbesuch, Suche, Deeplinks, Ebenen, Linsen, Hilfe/Quellen, Ziehen, Sci-Fi-Look auf 11 Geräteprofilen (Chrome, Firefox, Safari, iPad, iPhone, Android); Sicherheitstest mit präparierten Daten, Header-Prüfung
- `pipeline/validate.py`: Plausibilität der Daten

## Mitmachen

Fehler gefunden, eine Quelle vermisst oder eine Idee für eine neue Linse? Beiträge sind willkommen:

- **Issue** anlegen: https://github.com/johannesour/stuttciv/issues, gern mit Gemeinde, Ebene und Quelle.
- **Pull Request**: Repo forken, Änderung in einem eigenen Branch, kurz beschreiben, was sich ändert und woher die Daten stammen.
- Neue Daten bitte nur aus offen lizenzierten Quellen und über die Pipeline (`pipeline/`), damit jede Zahl auf URL, Abrufdatum und Prüfsumme zurückgeht. Personenbezogene Angaben nur für öffentliche Amtsträger.

Mit einem Beitrag stimmst du zu, dass er unter den unten genannten Lizenzen veröffentlicht wird.

## Lizenz

Freie Nutzung für nicht-kommerzielle Zwecke, Namensnennung erforderlich.

| Teil | Lizenz |
|---|---|
| Quellcode (`site/js`, `site/css`, `pipeline/`) | [PolyForm Noncommercial 1.0.0](LICENSE.md) |
| Eigene Texte, Illustrationen und Kartengestaltung | [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/deed.de) |
| Daten in `site/data/` | Lizenzen der jeweiligen Quellen, siehe „Quellen“ in der App und `site/quellen.html` |
| Aus OpenStreetMap abgeleitete Daten in `site/data/` (Gewässer, Straßen, Schiene, Haltestellen, S- und Stadtbahnnetz, Weinberge, Streuobst, Gewerbe- und Gründerorte; v. a. `world.json`, `infrastructure.json`, `transit.json`, `resources.json`, `districts.json`, `startups.json`) | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/), © OpenStreetMap-Mitwirkende |

Die Daten können nicht unter eine Nicht-kommerziell-Klausel gestellt werden, sie stehen unter den Lizenzen ihrer Quellen: Aus OpenStreetMap abgeleitete Daten unter der [ODbL](https://opendatacommons.org/licenses/odbl/) (© OpenStreetMap-Mitwirkende, Weitergabe unter gleichen Bedingungen), Daten des BKG und der Statistikämter unter [dl-de/by-2-0](https://www.govdata.de/dl-de/by-2-0), ESA WorldCover unter CC BY 4.0, das Höhenmodell unter der Copernicus-DEM-Lizenz. Wer Daten aus `site/data/` weiterverwendet, übernimmt die Pflichtvermerke, insbesondere „© BKG (Jahr des Datenbezugs) dl-de/by-2-0 (Daten verändert)“, „produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.“ und „© Daten aus dem Geoportal Raumordnung Baden-Württemberg“. Für kommerzielle Nutzung des Codes oder der Gestaltung bitte beim Autor anfragen.

© 2026 Johannes Ellenberg
