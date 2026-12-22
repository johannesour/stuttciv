// Regionalplan Stuttgart und Landesentwicklungsplan: Zentrale Orte, Grünzüge, Siedlungsentwicklung, Solarparks.
// Die zugehörigen Linsen (central, greenbelt, settlement, pvreserve) kommen wie alle Linsen aus lenses.json.
import { fmtInt } from "../format.js";

export default {
  id: "regionalplan",
  data: ["regionalplan"],
  install(api, { regionalplan }) {
    const plan = c => regionalplan.gemeinden[c.id];

    api.badge("city", c => {
      const p = plan(c);
      return p?.central ? {
        name: "Zentraler Ort", label: p.central,
        title: p.central_partner ? `Doppelzentrum ${p.central_partner}` : "Zentraler Ort laut Regional- bzw. Landesentwicklungsplan",
        source: p.central_level <= 2 ? "lep_bw" : "regionalplan",   // Ober- und Mittelzentren legt das Land fest
      } : null;
    });

    api.section("city", {
      tab: "land",
      build(c) {
        const p = plan(c);
        if (!p?.settlement) return null;
        const items = [];
        if (p.green_share != null) items.push({ label: "Grünzug", share: p.green_share, color: "#5e9a3e" });
        if (p.pv_ha) items.push({ text: `${fmtInt(p.pv_ha)} ha Vorbehaltsgebiet für Solarparks.` });
        if (p.housing_focus) items.push({ text: `Schwerpunkt Wohnungsbau: ${p.housing_focus.join(", ")}` });
        if (p.industry_focus) items.push({ text: `Schwerpunkt Gewerbe: ${p.industry_focus.join(", ")}` });
        return {
          title: "Regionalplan",
          note: p.settlement === "Siedlungsbereich" ? "Siedlungsbereich: verstärktes Wachstum" : "Eigenentwicklung: nur eigener Bedarf",
          items, sources: ["regionalplan"],
        };
      },
    });
  },
};
