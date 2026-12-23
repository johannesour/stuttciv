// Liniennetz der S-Bahn und Stadtbahn (VVS) aus OpenStreetMap-Routen (pipeline/build_transit.py)
export default {
  id: "oepnv",
  data: ["transit"],
  install(api, { transit }) {
    api.layer({
      id: "transit", label: "S- & U-Bahn", icon: "train", hint: `VVS-Liniennetz, ${transit.lines.length} Linien`, on: true,
      net: {
        lines: transit.lines, segments: transit.segments, stops: transit.stops,
        modes: { s: "S-Bahn", u: "Stadtbahn" },
        note: "Liniennetz aus OpenStreetMap-Routen des VVS (S-Bahn: DB Regio, Stadtbahn: SSB).",
      },
    });
  },
};
