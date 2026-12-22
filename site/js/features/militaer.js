// Militärflächen ab 8 ha aus OpenStreetMap (pipeline/build_layers.py) als zuschaltbare Ebene
import { fmtInt } from "../format.js";

export default {
  id: "militaer",
  data: ["military"],
  install(api, { military }) {
    api.layer({
      id: "military", label: "Militär", icon: "shield", hint: "Kasernen, US-Kommandos", on: false,
      sites: military.sites.map(m => {
        const area = m.area_ha ? `${fmtInt(m.area_ha)} ha` : null;
        const operator = m.operator ?? "k. A.";
        return {
          name: m.name, x: m.x, y: m.y, city: m.city, sub: m.operator ?? "Betreiber k. A.", value: area,
          sprite: "barracks", flag: m.us ? "us" : /bundeswehr/i.test(m.operator ?? "") ? "de" : null, color: { civ: m.us ? "#5aa9e6" : "#8a9a6a", scifi: "#ff3b4a" },
          rows: [["Betreiber", operator], ["Fläche", area]].filter(([, v]) => v),
        };
      }),
    });
  },
};
