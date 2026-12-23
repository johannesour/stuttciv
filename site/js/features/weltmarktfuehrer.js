// Weltmarktführer mit Sitz in der Region laut Weltmarktführer-Index DACH (pipeline/build_research.py).
// Firmen, die schon als Wunder auf der Karte stehen, bekommen dort ein Kennzeichen statt eines zweiten Ortes.
import { fmt, fmtInt, fmtShort } from "../format.js";
import { wonderOfCompany } from "../core/domain/dedupe.js";

const INDEX = "Weltmarktführer-Index";
const known = rows => rows.filter(([, v]) => v != null);

export default {
  id: "weltmarktfuehrer",
  data: ["research"], optional: ["wonders"],
  install(api, { research, wonders }) {
    const byWonder = new Map(), own = [];
    for (const c of research.champions) {
      const w = wonderOfCompany(wonders?.wonders ?? [], c.name);
      if (w) byWonder.set(w.id, c); else own.push(c);
    }

    api.badge("wonder", w => byWonder.has(w.id) ? { name: "Weltmarktführer", label: byWonder.get(w.id).branche, title: INDEX } : null);

    api.layer({
      id: "champions", label: "Weltmarktführer", icon: "gold", hint: `${INDEX}, ${research.champions.length} Firmen`, on: true,
      minZoom: .22, labelZoom: 1, score: 4e5,
      sites: own.map(c => {
        const large = c.employees > 10000;
        return {
          name: c.name, x: c.x, y: c.y, city: c.city, sub: `Weltmarktführer · ${c.branche}`,
          sprite: "champion", size: large ? { civ: 11, scifi: 34 } : { civ: 9.5, scifi: 30 }, color: { civ: "#e8b923", scifi: "#ffcf4a" },
          tip: known([["Beschäftigte", c.employees == null ? null : fmtShort(c.employees)], ["Umsatz", c.revenue == null ? null : `${fmtShort(c.revenue)} €`], ["Quelle", INDEX]]),
          rows: known([["Branche", c.branche], ["Stammsitz", c.town], ["Beschäftigte", c.employees == null ? null : fmtInt(c.employees)],
            ["Umsatz", c.revenue == null ? null : `${fmt(c.revenue / 1e9, 2)} Mrd. €`], ["Quelle", `${INDEX} DACH`]]),
          links: known([["Index-Profil", c.profile], ["Wikipedia", c.wikipedia], ["Website", c.website]]).map(([label, url]) => ({ label, url })),
        };
      }),
    });
  },
};
