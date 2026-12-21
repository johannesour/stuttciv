// Quellenseite (quellen.html): Daten aus data/sources.json, Rechtseinordnung hier gepflegt
import { fmt, fmtInt, esc, safeUrl, credit } from "./format.js";

const fmtBytes = b => b == null ? "–" : b >= 1e9 ? fmt(b / 1e9, 1) + " GB" : b >= 1e6 ? fmt(b / 1e6, b >= 1e8 ? 0 : 1) + " MB" : fmt(b / 1e3, 0) + " kB";

const DL_DE_BY = "https://www.govdata.de/dl-de/by-2-0";
const L = {
  dl: { name: "Datenlizenz Deutschland – Namensnennung 2.0", url: DL_DE_BY, level: "ok", commercial: true, sa: false },
  ccby: { name: "CC BY 4.0", url: "https://creativecommons.org/licenses/by/4.0/deed.de", level: "ok", commercial: true, sa: false },
  ccbysa: { name: "CC BY-SA 4.0", url: "https://creativecommons.org/licenses/by-sa/4.0/deed.de", level: "ok", commercial: true, sa: true },
  cc0: { name: "CC0 1.0", url: "https://creativecommons.org/publicdomain/zero/1.0/deed.de", level: "ok", commercial: true, sa: false },
  odbl: { name: "ODbL 1.0", url: "https://opendatacommons.org/licenses/odbl/1-0/", level: "ok", commercial: true, sa: true },
  amtlich: { name: "Amtliches Werk, gemeinfrei (§ 5 UrhG)", url: "https://www.gesetze-im-internet.de/urhg/__5.html", level: "ok", commercial: true, sa: false },
  quelle: { name: "Nutzungsbedingungen: Weitergabe mit Quellenangabe", url: null, level: "terms", commercial: true, sa: false },
  copdem: { name: "Copernicus DEM GLO-30 Licence", url: "https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM", level: "terms", commercial: true, sa: false },
  keine: { name: "Keine offene Lizenz", url: null, level: "check", commercial: null, sa: false },
};

// Einordnung je Quelle: Lizenz, Pflichten bei der Weitergabe, Hinweise. Neue Quellen ohne Eintrag erscheinen als „noch nicht eingeordnet“.
// Pflichtvermerke im Wortlaut stehen im Quellenregister (Feld attribution) und werden von dort angezeigt.
const RIGHTS = {
  gv_isys: { lic: L.dl, duty: "Quellenvermerk „Statistisches Bundesamt (Destatis)“ mit Lizenzhinweis." },
  ba_gemband: { lic: L.quelle, duty: "Quellenvermerk „Statistik der Bundesagentur für Arbeit“.",
    note: "Die BA erlaubt Vervielfältigung und Verbreitung, auch auszugsweise, mit Quellenangabe. Kleine Werte sind vom Herausgeber aus Datenschutzgründen geschwärzt. In der App erscheinen sie als „geheim“." },
  svb_bw: { lic: L.quelle, duty: "Quellenvermerk „Statistisches Landesamt Baden-Württemberg“.",
    note: "Das Landesamt erlaubt Vervielfältigung und Verbreitung mit Quellenangabe." },
  pendleratlas: { lic: L.dl, duty: "Quellenvermerk „Statistische Ämter des Bundes und der Länder“ mit Lizenzhinweis." },
  vgrdl: { lic: L.dl, duty: "Quellenvermerk „Arbeitskreis VGR der Länder“ mit Lizenzhinweis." },
  genesis: { lic: L.dl, duty: "Quellenvermerk „Statistische Ämter des Bundes und der Länder, Regionaldatenbank“ mit Lizenzhinweis.",
    note: "Der Abruf braucht ein kostenloses Konto. Das Token liegt nur lokal und wird nicht veröffentlicht." },
  zensus: { lic: L.dl, duty: "Quellenvermerk „Statistische Ämter des Bundes und der Länder, Zensus 2022“ mit Lizenzhinweis.",
    note: "Gitterzellen mit wenigen Personen sind vom Herausgeber geheim gehalten oder gerundet. Wir rechnen nur auf Hexes und Gemeinden hoch." },
  mastr: { lic: L.dl, duty: "Quellenvermerk „Bundesnetzagentur, Marktstammdatenregister“ mit Lizenzhinweis.",
    note: "Übernommen sind nur Zählungen und Leistungen je Gemeinde, keine Betreiberdaten." },
  regionalplan: { lic: L.dl, duty: "Pflichtvermerk an deutlich erkennbarer Stelle: „© Daten aus dem Geoportal Raumordnung Baden-Württemberg, Stand …“. Er steht in den Legenden der Linsen und im Gemeinde-Panel.",
    note: "Auf GovData ist keine Lizenz eingetragen. Die Lizenz steht im Download-Feed des Geoportals Raumordnung BW." },
  lep_bw: { lic: L.amtlich, duty: "Keine Pflicht. Wir nennen den Landesentwicklungsplan 2002 trotzdem als Quelle.",
    note: "Die Liste der Ober- und Mittelzentren ist von Hand aus dem Plan übernommen (pipeline/zentrale_orte_lep.csv). Der Plan ist als Rechtsverordnung verbindlich und damit ein amtliches Werk." },
  btw25: { lic: L.quelle, duty: "Quellenvermerk „© Die Bundeswahlleiterin, Wiesbaden 2025“." },
  btw25_wkr: { lic: L.dl, duty: "Quellenvermerk „Die Bundeswahlleiterin“ mit Lizenzhinweis." },
  abgeordnetenwatch: { lic: L.cc0, duty: "Keine Pflicht. Wir verlinken trotzdem die Profile.",
    note: "Personenbezogene Angaben, aber nur zu öffentlichen Amtsträgern in ihrer Funktion." },
  wikipedia_people: { lic: L.ccbysa, duty: "Namensnennung „Wikipedia-Autorinnen und -Autoren“ mit Link auf den Artikel.",
    note: "Übernommen sind nur Fakten (Name, Amt, Partei), keine Texte. Fakten selbst sind nicht urheberrechtlich geschützt, die Weitergabe-gleich-Pflicht greift daher praktisch nicht. Personenbezug nur bei öffentlichen Amtsträgern." },
  vg250: { lic: L.dl, duty: "Quellenvermerk nach BKG-Vorgabe mit Jahr des letzten Datenbezugs und „Daten verändert“, weil wir die Grenzen auf Hexes umrechnen. „BKG“ und „dl-de/by-2-0“ müssen auf einer Webseite verlinkt sein. Steht in der Fußzeile, im Quellen-Dialog und hier." },
  copdem: { lic: L.copdem, duty: "Pflichtvermerk der Lizenz für veränderte Daten (wir mitteln die Höhe je Hex). Steht in der Legende der Höhen-Linse, im Quellen-Dialog und hier.",
    note: "Die Lizenz ist frei und erlaubt auch kommerzielle Nutzung. Sie ist aber eine eigene Lizenz und keine Standardlizenz." },
  worldcover: { lic: L.ccby, duty: "Namensnennung „© ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium“." },
  osm: { lic: L.odbl, duty: "Namensnennung „© OpenStreetMap-Mitwirkende“ mit Link auf openstreetmap.org/copyright. Abgeleitete Datenbanken müssen ebenfalls unter ODbL stehen.",
    note: "Linien, Haltestellen und Flächen aus OSM liegen aufbereitet in site/data/. Diese Dateien sind abgeleitete Datenbanken und stehen unter ODbL. Das README sagt das ausdrücklich." },
  wikidata: { lic: L.cc0, duty: "Keine Pflicht. Wir nennen Wikidata trotzdem." },
  wikidata_people: { lic: L.cc0, duty: "Keine Pflicht. Wir nennen Wikidata trotzdem.", note: "Personenbezug nur bei öffentlichen Amtsträgern." },
  wmfi: { lic: L.keine, duty: "Quellenangabe mit Link auf das jeweilige Profil.",
    note: "Übernommen sind nur einzelne Fakten (Unternehmen, Sitz, Branche, Beschäftigte, Umsatz), jeweils mit Link auf das Profil. Fakten sind nicht urheberrechtlich geschützt. Die Liste selbst kann aber als Datenbank geschützt sein (§ 87b UrhG). Wir nutzen nur den kleinen Ausschnitt mit Sitz in der Region.",
    todo: "Weltmarktführer-Index: um eine ausdrückliche Erlaubnis bitten oder die Auswahl auf Wikidata stützen." },
};

const REJECTED = [
  { title: "RegioRISS – Regionales Rauminformationssystem des Verbands Region Stuttgart", url: "https://www.region-stuttgart.org/de/informationen-downloads/geoinformation/",
    what: "Rund 300 ArcGIS-Dienste, darunter Regionalplan, Windkraft-Vorranggebiete, Lärmkarten, Strukturdaten.",
    why: "Keine Lizenz angegeben, das Impressum erlaubt nur private Vervielfältigung. Wir nutzen die Dienste nur zur Kontrolle unserer Zahlen, zum Beispiel Anzahl der Zentralen Orte und Grünzug-Fläche, und veröffentlichen nichts daraus. Den Regionalplan beziehen wir stattdessen offen lizenziert als XPlanung-Datensatz." },
];

const LEVEL = { ok: ["ok", "Offen"], terms: ["terms", "Frei mit Auflage"], check: ["check", "Prüfen"], none: ["none", "Nicht eingeordnet"] };
const badge = lv => `<span class="badge ${LEVEL[lv][0]}">${LEVEL[lv][1]}</span>`;
const yesNo = v => v == null ? "unklar" : v ? "ja" : "nein";
const licLink = (lic, raw) => lic?.url ? `<a href="${safeUrl(lic.url)}" target="_blank" rel="noopener">${esc(lic.name)}</a>` : esc(lic?.name ?? raw);

async function main() {
  const sources = await fetch("data/sources.json").then(r => r.json());
  const rows = sources.map(s => ({ s, r: RIGHTS[s.id], lv: RIGHTS[s.id]?.lic.level ?? "none" }));

  const files = sources.flatMap(s => s.files ?? []);
  const dates = files.map(f => f.retrieved).filter(Boolean).sort();
  const count = lv => rows.filter(x => x.lv === lv).length;
  document.getElementById("stats").innerHTML = [
    [sources.length, "Quellen"], [files.length, "Dateien"], [fmtBytes(files.reduce((a, f) => a + (f.bytes ?? 0), 0)), "heruntergeladen"],
    [count("ok"), "offen"], [count("terms"), "frei mit Auflage"], [count("check") + count("none"), "zu prüfen"],
    [dates.length ? `${dates[0]} – ${dates.at(-1)}` : "–", "abgerufen"],
  ].map(([v, l]) => `<div><b>${esc(String(v))}</b><span>${esc(l)}</span></div>`).join("");

  document.querySelector("#matrix tbody").innerHTML = rows.map(({ s, r, lv }) => `<tr>
    <td><a href="#q-${esc(s.id)}">${esc(s.title)}</a></td><td>${licLink(r?.lic, s.license)}</td><td>${badge(lv)}</td>
    <td>${yesNo(r?.lic.commercial)}</td><td>${r?.lic.sa ? "ja" : "nein"}</td></tr>`).join("");

  const todos = rows.filter(x => x.r?.todo).map(x => `<li><a href="#q-${esc(x.s.id)}">${esc(x.s.publisher)}</a>: ${esc(x.r.todo)}</li>`);
  todos.push(...rows.filter(x => !x.r).map(x => `<li><a href="#q-${esc(x.s.id)}">${esc(x.s.title)}</a>: Rechtslage noch nicht eingeordnet (Eintrag in <code>site/js/quellen.js</code> fehlt).</li>`));
  document.getElementById("todo").innerHTML = todos.length ? todos.join("") : "<li>Keine.</li>";

  document.getElementById("sources").innerHTML = rows.map(({ s, r, lv }) => `<article class="src" id="q-${esc(s.id)}">
    <header><h3>${esc(s.title)}</h3>${badge(lv)}</header>
    <dl>
      <dt>Herausgeber</dt><dd>${esc(s.publisher)}${s.homepage ? ` · <a href="${safeUrl(s.homepage)}" target="_blank" rel="noopener">Website</a>` : ""}</dd>
      ${s.vintage ? `<dt>Stand</dt><dd>${esc(s.vintage)}</dd>` : ""}
      <dt>Genutzt für</dt><dd>${(s.used_for ?? []).map(esc).join(", ") || "–"}</dd>
      <dt>Lizenz</dt><dd>${licLink(r?.lic, s.license)}${r && r.lic.name !== s.license ? `<br><small>laut Register: ${esc(s.license)}</small>` : ""}</dd>
      <dt>Pflichten</dt><dd>${esc(r?.duty ?? "–")}</dd>
      ${s.attribution ? `<dt>Pflichtvermerk</dt><dd class="attr">${credit(s)}</dd>` : ""}
      ${r?.note ? `<dt>Hinweis</dt><dd>${esc(r.note)}</dd>` : ""}
      ${r?.todo ? `<dt>Offen</dt><dd class="todo-item">${esc(r.todo)}</dd>` : ""}
    </dl>
    <details><summary>${fmtInt(s.files?.length ?? 0)} ${s.files?.length === 1 ? "Datei" : "Dateien"}</summary><ul class="files">${(s.files ?? []).map(f => `<li>
      <a href="${safeUrl(f.url)}" target="_blank" rel="noopener">${esc(f.file)}</a>
      <span>abgerufen ${esc(f.retrieved ?? "–")} · ${fmtBytes(f.bytes)}</span><code title="SHA-256">${esc(f.sha256)}</code></li>`).join("")}</ul></details>
  </article>`).join("");

  document.getElementById("rejected").innerHTML = REJECTED.map(x => `<article class="src">
    <header><h3><a href="${safeUrl(x.url)}" target="_blank" rel="noopener">${esc(x.title)}</a></h3>${badge("check")}</header>
    <dl><dt>Inhalt</dt><dd>${esc(x.what)}</dd><dt>Warum nicht</dt><dd>${esc(x.why)}</dd></dl></article>`).join("");

  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}

main().catch(e => {
  document.getElementById("sources").innerHTML = `<p class="note">Quellen konnten nicht geladen werden: ${esc(e.message)}</p>`;
});
