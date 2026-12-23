// Pendlerströme zwischen Gemeinden der Region ab 1.000 Erwerbstätigen (Pendleratlas, pipeline/build_layers.py) als Ebene mit Strömen,
// als Abschnitt im Steckbrief und als Stimme des Verkehrsministers
import { fmtInt, fmtPct } from "../format.js";
import { KREIS_COLORS } from "../core/domain/kreis.js";

export default {
  id: "pendler",
  data: ["commuters", "cities"],
  install(api, { commuters, cities }) {
    const byId = new Map(cities.map(c => [c.id, c]));
    // absteigend nach Größe; Ströme mit unbekannter Gemeinde lassen sich nicht zeichnen
    const routes = commuters.routes.filter(r => byId.has(r.from) && byId.has(r.to)).sort((a, b) => b.n - a.n);
    const color = id => KREIS_COLORS[byId.get(id).kreis], name = id => byId.get(id).name;

    api.layer({
      id: "commuters", label: { civ: "Pendler", scifi: "Transitströme" }, icon: "route", hint: "Pendler", on: { civ: false, scifi: true },
      flows: routes.map(r => ({ from: r.from, to: r.to, n: r.n, color: color(r.to) })),
    });

    const block = (title, list, other) => {
      const top = list.slice(0, 6);
      return top.length ? { title, sources: ["pendleratlas"], items: top.map(r => ({ label: name(r[other]), share: r.n / top[0].n, value: fmtInt(r.n), color: color(r[other]) })) } : null;
    };
    const section = build => api.section("city", { tab: "work", look: "civ", build });
    section(c => block("Größte Pendlerströme hierher", routes.filter(r => r.to === c.id), "from"));
    section(c => block("Größte Pendlerströme von hier", routes.filter(r => r.from === c.id), "to"));
    section(c => routes.some(r => r.from === c.id || r.to === c.id) ? null
      : { title: "Pendlerströme", items: [{ text: `Kein Pendlerstrom von oder nach ${c.name} erreicht 1.000 Erwerbstätige.` }], sources: ["pendleratlas"] });

    const [top] = routes;
    if (!top) return;
    api.quote("verkehr", `Jeden Morgen fahren ${fmtInt(top.n)} Menschen von ${name(top.from)} nach ${name(top.to)}. Das ist unsere wichtigste Handelsroute.`);
    api.fact("verkehr", `${routes.length} Pendlerströme zwischen Gemeinden übersteigen 1.000 Erwerbstätige.`);
    const day = c => c.day_pop / c.population - 1, byDay = cities.filter(c => c.day_pop && c.population).sort((a, b) => day(b) - day(a));
    if (byDay.length) {
      api.fact("verkehr", `Stärkster Magnet: {city}, tagsüber ${fmtPct(day(byDay[0]), 0)} mehr Menschen als nachts.`, { city: byDay[0].id });
      api.fact("verkehr", `Größte Schlafstadt: {city} mit ${fmtPct(-day(byDay.at(-1)), 0)} weniger Menschen am Tag.`, { city: byDay.at(-1).id });
    }
    api.ticker(routes.slice(0, 8).map(r => ({ label: "Transit", name: `${name(r.from)} → ${name(r.to)}`, text: `${fmtInt(r.n)} Pendler/Tag` })));
  },
};
