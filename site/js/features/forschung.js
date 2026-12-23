// Forschungseinrichtungen aus Wikidata und kuratierter Auswahl (pipeline/build_research.py).
// Institute, die schon als Wunder auf der Karte stehen, erscheinen hier nicht noch einmal.
import { wonderById } from "../core/domain/dedupe.js";

const SPRITE = { dlr: "aerospace", hpc: "datacenter", industry: "hq" };
const LARGE = new Set(["dlr", "industry"]);

export default {
  id: "forschung",
  data: ["research"], optional: ["wonders"],
  install(api, { research, wonders }) {
    api.layer({
      id: "research", label: "Forschung", icon: "sci", hint: "Fraunhofer, MPI, DLR, Industrie-F&E", on: true, labelZoom: 1.1, score: 4e5,
      sites: research.institutes.filter(i => !wonderById(wonders?.wonders ?? [], i.id)).map(i => ({
        name: i.name, short: i.short, x: i.x, y: i.y, city: i.city, sub: research.kinds[i.kind] ?? "Forschung",
        sprite: /WINSENT/.test(i.short) ? "wind" : SPRITE[i.kind] ?? "lab",   // Windtestfeld
        size: { civ: LARGE.has(i.kind) ? 10.5 : 9, scifi: 30 }, color: { civ: "#7fc8ff", scifi: "#7fc8ff" },
        tip: i.desc ? [[i.desc]] : [],
        rows: [...(i.name !== i.short ? [["Einrichtung", i.name]] : []), ...(i.desc ? [["Beschreibung", i.desc]] : [])],
        links: [["Wikipedia", i.wikipedia], ["Website", i.website]].filter(([, url]) => url).map(([label, url]) => ({ label, url })),
      })),
    });
  },
};
