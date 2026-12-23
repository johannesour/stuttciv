// Erweiterungen: Jedes Thema in site/js/features/ meldet hier an, was es beiträgt. Der Kern kennt die Themen nicht.
//
//   export default {
//     id: "regionalplan",
//     data: ["regionalplan"],              // Dateien aus dem Manifest, vor install() geladen
//     optional: ["wonders"],               // ebenso, fehlt eine davon, kommt sie als null an
//     install(api, { regionalplan }) { … }
//   };
//
// api.badge(panel, obj => Badge | null)      Kennzeichen am Kopf eines Panels, bei "wonder" eine Zeile in Tooltip (Civ) und Dossier (Sci-Fi)
//   Badge:   { name, label, title?, source? }
// api.section(panel, { tab, look?, build: obj => Section | null })      look: "civ" oder "scifi", wenn nur eine Ansicht ihn zeigen soll
//   Section: { title, note?, items: [{ label, share, color, value? } | { text } | { tag }], sources?: [Quellen-IDs] }
//   share ist die Balkenlänge 0…1 (als Prozent beschriftet, außer value nennt einen anderen Text), tag ein kurzes Schildchen.
// api.fact(advisor, text, { city }?)         Satz für eine Figur im Berater-Dialog, {city} im Text wird zum Link auf die Gemeinde
// api.quote(advisor, text)                   Ausspruch dieser Figur, der letzte gilt
// api.ticker([{ label, name, text }])        Meldungen für das Laufband in Sci-Fi
// api.layer({ id, label, icon, hint, on, minZoom?, labelZoom?, score?, search?, sites?, flows?, ways?, stations?, coveredBy?, net? })
//   Zuschaltbare Ebene. Mindestens eine Art Inhalt, auch mehrere zugleich:
//   sites:    [Site]                          Orte mit Illustration
//   flows:    [{ from, to, n, color }]        Ströme zwischen Gemeinden (IDs), größte zuerst
//   ways:     [{ kind, p: [x,y,…], ref? }]    Wege, kind: motorway | primary | secondary | rail | branch | tram
//   coveredBy:{ [kind]: Ebene }               diese Wege entfallen, solange die andere Ebene sichtbar ist
//   stations: [{ name, x, y, kind }]          Bahnhöfe, kind: fern | s | halt
//   net:      { lines, segments, stops, modes, note }    Liniennetz im Netzplan-Stil (Aufbau siehe transit.js)
//   label: Text oder { civ, scifi },
//   icon: Name aus icons.js (Civ), hint: Unterzeile des Schalters (Sci-Fi), on: beim Start sichtbar? (true oder { civ, scifi }),
//   minZoom: ab welchem Zoom die Orte in Civ erscheinen (sonst 0.3), labelZoom: ab wann mit Namen (sonst 1.2),
//   score: Rang in der Civ-Suche (sonst 3, Städte zählen mit ihrer Einwohnerzahl), search: false hält die Orte aus der Suche heraus
//   Site:    { name, short?, label?, x, y, city?, sub?, value?, tip?: [[Bezeichnung, Wert?]], rows?: [[Bezeichnung, Wert]], links?: [{ label, url }],
//              sprite, flag?, size?: { civ, scifi }, minZoom?: { civ, scifi }, labelZoom?, listed?, color: { civ, scifi } }
//   short beschriftet den Ort auf der Karte und im Sci-Fi-Dossier, label nur auf der Civ-Karte. minZoom und labelZoom gehen denen der Ebene vor.
//   listed: im Sci-Fi-Dossier der Gemeinde aufführen. size ist der Radius in Civ (sonst 8) und die Breite in Sci-Fi (sonst 30).
//   x/y sind Weltkoordinaten, city die Gemeinde-ID, sprite ein Motiv aus sprites.js, flag dort die Flagge ("us", "de", sonst neutral).
//   Der Kern zeichnet die Orte, zeigt sub, value (sonst die Gemeinde) und tip im Tooltip, rows und links im Sci-Fi-Dossier
//   und nimmt sie in die Suche auf. Verlinkt werden nur http(s)-Adressen.
//
// Beiträge sind reine Daten, kein HTML: Civ und Sci-Fi zeichnen sie im eigenen Stil und maskieren alle Texte.
// Bisher gibt es die Panels "city" und "wonder" (nur Kennzeichen) und die Figuren "wirtschaftsfoerderung", "landwirtschaft" und "verkehr". Fehlt eine Erweiterung oder wirft sie, läuft der Rest weiter.

const PANELS = { badge: ["city", "wonder"], section: ["city"] }, ADVISORS = ["wirtschaftsfoerderung", "landwirtschaft", "verkehr"];
const CONTENT = ["sites", "flows", "ways", "stations"];
const perLook = (v, as) => v && typeof v === "object" ? { civ: as(v.civ), scifi: as(v.scifi) } : { civ: as(v), scifi: as(v) };

export function createRegistry() {
  const badges = [], sections = [], layers = [], facts = [], quotes = [], news = [], installed = [];

  // Beiträge erst sammeln und nach erfolgreichem install() übernehmen, damit nichts Halbes stehen bleibt
  function collect(id) {
    const own = { badges: [], sections: [], layers: [], facts: [], quotes: [], news: [] };
    const check = (kind, panel, fn) => {
      if (!PANELS[kind].includes(panel)) throw new Error(`unbekanntes Panel „${panel}“`);
      if (typeof fn !== "function") throw new Error("Funktion fehlt");
    };
    const figure = (advisor, text) => {
      if (!ADVISORS.includes(advisor)) throw new Error(`unbekannte Figur „${advisor}“`);
      if (typeof text !== "string" || !text) throw new Error("Text fehlt");
    };
    const api = Object.freeze({
      badge(panel, build) { check("badge", panel, build); own.badges.push({ id, panel, build }); },
      section(panel, { tab, look, build }) { check("section", panel, build); own.sections.push({ id, panel, tab, look, build }); },
      fact(advisor, text, { city = null } = {}) {
        figure(advisor, text);
        if (text.includes("{city}") !== (city != null)) throw new Error("{city} im Text und city gehören zusammen");
        own.facts.push({ advisor, text, city });
      },
      quote(advisor, text) { figure(advisor, text); own.quotes.push({ advisor, text }); },
      ticker(items) { if (!Array.isArray(items)) throw new Error("Meldungen fehlen"); own.news.push(...items); },
      layer(l) {
        if (!l?.id || !l.label || !(l.net || CONTENT.some(k => Array.isArray(l[k])))) throw new Error("Ebene braucht id, label und Inhalt");
        if ([...layers, ...own.layers].some(x => x.id === l.id)) throw new Error(`Ebene „${l.id}“ doppelt vergeben`);
        const content = Object.fromEntries(CONTENT.map(k => [k, l[k] ?? []]));   // fehlende Arten als leere Liste, das erspart den Looks Abfragen
        own.layers.push(Object.freeze({ net: null, coveredBy: {}, ...l, ...content, label: perLook(l.label, String), on: perLook(l.on, Boolean) }));
      },
    });
    return { api, commit() { badges.push(...own.badges); sections.push(...own.sections); layers.push(...own.layers); facts.push(...own.facts); quotes.push(...own.quotes); news.push(...own.news); installed.push(id); } };
  }

  const run = (list, obj) => list.flatMap(x => {
    try { const v = x.build(obj); return v ? [v] : []; }
    catch (e) { console.error(`Erweiterung ${x.id}: Beitrag übersprungen`, e); return []; }
  });

  return {
    installed, collect,
    layers: () => [...layers],
    facts: advisor => facts.filter(f => f.advisor === advisor).map(({ text, city }) => ({ text, city })),
    quote: advisor => quotes.findLast(q => q.advisor === advisor)?.text ?? null,
    ticker: () => [...news],
    badges: (panel, obj) => run(badges.filter(x => x.panel === panel), obj),
    // ohne tab: alle Abschnitte des Panels
    sections: (panel, obj, { tab, look } = {}) => run(sections.filter(x => x.panel === panel && (!tab || x.tab === tab) && (!look || !x.look || x.look === look)), obj),
  };
}

// loaders: Funktionen, die ein Modul liefern (() => import("./x.js")). Geladen wird parallel, installiert in Listenreihenfolge.
export async function installPlugins(loaders, data) {
  const reg = createRegistry();
  const ready = await Promise.all(loaders.map(async loader => {
    let id = "?";
    try {
      const plugin = (await loader()).default;
      id = plugin.id;
      const get = (names = [], load) => Promise.all(names.map(async n => [n, await load(n)]));
      const files = await Promise.all([get(plugin.data, n => data.load(n)), get(plugin.optional, n => data.load(n).catch(() => null))]);
      return { plugin, files: Object.fromEntries(files.flat()) };
    } catch (e) { console.warn(`Erweiterung ${id} nicht geladen: ${e.message}`); return null; }
  }));
  for (const r of ready) {
    if (!r) continue;
    try {
      if (reg.installed.includes(r.plugin.id)) throw new Error("ID doppelt vergeben");
      const c = reg.collect(r.plugin.id);
      await r.plugin.install(c.api, r.files);
      c.commit();
    } catch (e) { console.error(`Erweiterung ${r.plugin.id} nicht installiert`, e); }
  }
  return reg;
}
