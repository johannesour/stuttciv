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
// api.section(panel, { tab, build: obj => Section | null })
//   Section: { title, note?, items: [{ label, share, color } | { text }], sources?: [Quellen-IDs] }
//   share ist ein Anteil 0…1.
// api.fact(advisor, text)                    Satz für eine Figur im Berater-Dialog
// api.layer({ id, label, icon, hint, on, minZoom?, labelZoom?, score?, sites: [Site] })      zuschaltbare Ebene mit Orten
//   icon: Name aus icons.js (Civ), hint: Unterzeile des Schalters (Sci-Fi), on: beim Start sichtbar?,
//   minZoom: ab welchem Zoom die Orte in Civ erscheinen (sonst 0.3), labelZoom: ab wann mit Namen (sonst 1.2),
//   score: Rang in der Civ-Suche (sonst 3, Städte zählen mit ihrer Einwohnerzahl)
//   Site:    { name, short?, x, y, city?, sub?, value?, tip?: [[Bezeichnung, Wert?]], rows?: [[Bezeichnung, Wert]], links?: [{ label, url }],
//              sprite, flag?, size?: { civ, scifi }, color: { civ, scifi } }
//   short beschriftet den Ort auf der Karte und im Sci-Fi-Dossier, size ist der Radius in Civ (sonst 8) und die Breite in Sci-Fi (sonst 30).
//   x/y sind Weltkoordinaten, city die Gemeinde-ID, sprite ein Motiv aus sprites.js, flag dort die Flagge ("us", "de", sonst neutral).
//   Der Kern zeichnet die Orte, zeigt sub, value (sonst die Gemeinde) und tip im Tooltip, rows und links im Sci-Fi-Dossier
//   und nimmt sie in die Suche auf. Verlinkt werden nur http(s)-Adressen.
//
// Beiträge sind reine Daten, kein HTML: Civ und Sci-Fi zeichnen sie im eigenen Stil und maskieren alle Texte.
// Bisher gibt es die Panels "city" und "wonder" (nur Kennzeichen) und die Figur "wirtschaftsfoerderung". Fehlt eine Erweiterung oder wirft sie, läuft der Rest weiter.

const PANELS = { badge: ["city", "wonder"], section: ["city"] }, ADVISORS = ["wirtschaftsfoerderung"];

export function createRegistry() {
  const badges = [], sections = [], layers = [], facts = [], installed = [];

  // Beiträge erst sammeln und nach erfolgreichem install() übernehmen, damit nichts Halbes stehen bleibt
  function collect(id) {
    const own = { badges: [], sections: [], layers: [], facts: [] };
    const check = (kind, panel, fn) => {
      if (!PANELS[kind].includes(panel)) throw new Error(`unbekanntes Panel „${panel}“`);
      if (typeof fn !== "function") throw new Error("Funktion fehlt");
    };
    const api = Object.freeze({
      badge(panel, build) { check("badge", panel, build); own.badges.push({ id, panel, build }); },
      section(panel, { tab, build }) { check("section", panel, build); own.sections.push({ id, panel, tab, build }); },
      fact(advisor, text) {
        if (!ADVISORS.includes(advisor)) throw new Error(`unbekannte Figur „${advisor}“`);
        if (typeof text !== "string" || !text) throw new Error("Text fehlt");
        own.facts.push({ advisor, text });
      },
      layer(l) {
        if (!l?.id || !l.label || !Array.isArray(l.sites)) throw new Error("Ebene braucht id, label und sites");
        if ([...layers, ...own.layers].some(x => x.id === l.id)) throw new Error(`Ebene „${l.id}“ doppelt vergeben`);
        own.layers.push(Object.freeze({ ...l, on: !!l.on }));
      },
    });
    return { api, commit() { badges.push(...own.badges); sections.push(...own.sections); layers.push(...own.layers); facts.push(...own.facts); installed.push(id); } };
  }

  const run = (list, obj) => list.flatMap(x => {
    try { const v = x.build(obj); return v ? [v] : []; }
    catch (e) { console.error(`Erweiterung ${x.id}: Beitrag übersprungen`, e); return []; }
  });

  return {
    installed, collect,
    layers: () => [...layers],
    facts: advisor => facts.filter(f => f.advisor === advisor).map(f => f.text),
    badges: (panel, obj) => run(badges.filter(x => x.panel === panel), obj),
    // ohne tab: alle Abschnitte des Panels
    sections: (panel, obj, tab) => run(sections.filter(x => x.panel === panel && (tab === undefined || x.tab === tab)), obj),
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
