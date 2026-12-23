// Orte der Gründerszene aus OpenStreetMap (pipeline/build_startups.py): Coworking, Gründer- und Technologiezentren, Makerspaces
const SPRITE = { incubator: "incubator", innovation: "incubator", coworking: "office", maker: "maker" };

export default {
  id: "gruenderorte",
  data: ["startups"],
  install(api, { startups }) {
    api.layer({
      id: "startups", label: "Gründerorte", icon: "jobs", hint: "Inkubatoren, Coworking", on: false, minZoom: 0.25,
      sites: startups.items.map(s => ({
        name: s.name, x: s.x, y: s.y, city: s.city, sub: startups.kinds[s.kind] ?? "Gründerort",
        link: s.website ? { label: "Website", url: s.website } : null,
        sprite: SPRITE[s.kind] ?? "office", color: { civ: "#8cc152", scifi: "#9fe08a" },
      })),
    });
    api.fact("wirtschaftsfoerderung", `${startups.items.length} Coworking-Spaces, Gründer- und Technologiezentren auf der Karte (Ebene „Gründerorte“).`);
  },
};
