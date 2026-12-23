// Ressourcen: Kraftwerke, Großanlagen je Gemeinde, Steinbrüche, Mineralquellen, Wein und Streuobst
// (pipeline/build_layers.py aus OpenStreetMap, pipeline/build_energy.py aus dem Marktstammdatenregister).
import { fmt, fmtInt } from "../format.js";

const SPRITE = { thermal: "powerplant", hydro: "hydro", solar: "solar", quarry: "quarry", mineral: "spring", wine: "vineyard", orchard: "orchard",
  mastr_solar: "solar", mastr_wind: "wind", mastr_bio: "biogas", mastr_storage: "battery" };
// Zoom, ab dem die Art in Civ erscheint: Prägendes früh, Häufiges später
const MIN_ZOOM = { thermal: .2, wine: .2, mastr_wind: .2, orchard: .45, quarry: .45, mastr_solar: .45, mastr_bio: .45, mastr_storage: .45 };
const amount = r => r.value ? `${fmt(r.value, r.value < 10 ? 1 : 0)} ${r.unit}` : null;

export default {
  id: "ressourcen",
  data: ["resources", "cities"],
  install(api, { resources, cities }) {
    const { items, summary } = resources;
    const types = new Map(resources.types.map(t => [t.id, t])), cityName = new Map(cities.map(c => [c.id, c.name]));

    api.layer({
      id: "resources", label: "Ressourcen", icon: "gem", hint: "Kraftwerke, Wein, Quellen", on: { civ: true, scifi: false },
      labelZoom: 1.4, search: false,   // Namen wie „Steinbruch“ kommen vielfach vor
      sites: items.map(r => {
        const t = types.get(r.type), value = amount(r);
        return {
          name: r.name, label: [r.name.replace(/^(Weinberge|Streuobstwiesen) /, ""), value].filter(Boolean).join(" · "),
          x: r.x, y: r.y, city: r.city, sub: t.name, value,
          tip: [value ? [r.detail, cityName.get(r.city)] : [r.detail]],   // ohne Menge steht die Gemeinde schon in der ersten Zeile
          rows: [[r.unit === "ha" ? "Fläche" : "Leistung", r.value == null ? null : `${fmt(r.value, 1)} ${r.unit}`], ["Details", r.detail], ["Typ", t.description]].filter(([, v]) => v),
          sprite: SPRITE[r.type] ?? "factory", size: { civ: 9, scifi: 26 }, minZoom: { civ: MIN_ZOOM[r.type] ?? .6, scifi: .3 },
          color: { civ: t.color, scifi: t.color }, listed: t.category === "energy",
        };
      }),
    });

    // Sci-Fi führt die Energieanlagen schon als Signaturen der Gemeinde auf (listed)
    api.section("city", {
      tab: "overview", look: "civ",
      build(c) {
        const own = items.filter(r => r.city === c.id);
        return own.length ? { title: "Ressourcen", items: own.map(r => ({ tag: [types.get(r.type).name, amount(r)].filter(Boolean).join(" · ") })) } : null;
      },
    });

    const top = type => items.filter(r => r.type === type).sort((a, b) => b.value - a.value)[0];
    const wine = top("wine"), orchard = top("orchard");
    if (wine) api.fact("landwirtschaft", `Größte Weinbaugemeinde: {city} mit ${fmtInt(wine.value)} ha Reben.`, { city: wine.city });
    if (orchard) api.fact("landwirtschaft", `Meiste Obstwiesen: {city} mit ${fmtInt(orchard.value)} ha.`, { city: orchard.city });
    if (summary?.wine && summary.orchard) api.fact("landwirtschaft", `${fmtInt(summary.wine.value)} ha Rebfläche und ${fmtInt(summary.orchard.value)} ha Streuobst in OSM erfasst.`);
  },
};
