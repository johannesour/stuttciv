// Straßen, Schienen, Bahnhöfe, Flughafen und Häfen aus OpenStreetMap (pipeline/build_layers.py)
const ROAD = { 3: "motorway", 2: "primary", 1: "secondary" }, RAIL = { main: "rail", branch: "branch", stadtbahn: "tram" };

export default {
  id: "verkehr",
  data: ["infrastructure"],
  install(api, { infrastructure: inf }) {
    api.layer({
      id: "transport", label: "Verkehr", icon: "car", hint: "Bahn, Autobahn, Flughafen", on: { civ: true, scifi: false },
      ways: [...inf.roads.map(r => ({ kind: ROAD[r.c], p: r.p, ref: r.ref })), ...inf.rail.map(r => ({ kind: RAIL[r.k], p: r.p }))].filter(w => w.kind),
      coveredBy: { tram: "transit" },   // Stadtbahngleise nur, wenn das Liniennetz nicht darüberliegt
      stations: inf.stations,
      sites: [
        ...inf.airports.map(a => ({
          name: a.name, label: "Flughafen", x: a.x, y: a.y, city: a.city, sub: `Verkehrsflughafen (${a.id})`, sprite: "airport", listed: true,
          rows: [["Klasse", a.hub === "international" ? "Internationaler Flughafen" : "Flughafen"]],
          size: { civ: 12, scifi: 36 }, minZoom: { civ: .2 }, labelZoom: .5, color: { civ: "#efe6cf", scifi: "#ffffff" },
        })),
        ...inf.ports.map(p => ({
          name: p.name, x: p.x, y: p.y, city: p.city, sub: p.type ?? "Hafen", sprite: "port", listed: true, rows: [["Typ", p.type ?? "Hafen"]],
          size: { civ: 9, scifi: 36 }, minZoom: { civ: .45 }, labelZoom: 1, color: { civ: "#5aa9e6", scifi: "#ffffff" },
        })),
      ],
    });
    api.section("city", {
      tab: "work", look: "civ",
      build(c) {
        const own = inf.stations.filter(s => s.city === c.id);
        return own.length ? { title: "Bahnhöfe", note: String(own.length), items: [{ text: own.map(s => s.name).join(" · ") }], sources: ["osm"] } : null;
      },
    });
    if (inf.stations.length) api.fact("verkehr", `${inf.stations.length} Bahnhöfe und Haltepunkte auf der Karte.`);
  },
};
