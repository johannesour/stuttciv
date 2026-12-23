// Suchliste für beide Looks. Jeder Eintrag sagt, was er ist und was ein Treffer auslöst, die Looks fliegen nur noch hin.
//   { type, label, sub, score, ref, sel?, tab?, layer?, at? }
//   sel: Auswahl für den Store, layer: Ebene, die dafür sichtbar sein muss, at: Weltkoordinaten, falls es keine Auswahl gibt
import { fmtShort } from "../../format.js";

export function searchPool({ cities, kreise, region, wonders }, layers) {
  const out = [], cityName = new Map(cities.map(c => [c.id, c.name]));
  const city = c => ({ kind: "city", id: c.id }), join = (...a) => a.filter(Boolean).join(" · ");
  for (const c of cities) out.push({ type: "city", label: c.name, sub: join(fmtShort(c.population), kreise[c.kreis].short), score: c.population, ref: c, sel: city(c) });
  kreise.forEach((k, i) => {
    out.push({ type: "kreis", label: k.name, sub: k.ags === "08111" ? "Stadtkreis" : "Landkreis", score: 1e7, ref: k, sel: { kind: "kreis", id: i } });
    if (k.landrat) out.push({ type: "person", label: k.landrat.name, sub: `${k.landrat.title} ${k.name}`, score: 3e5, ref: k, sel: { kind: "kreis", id: i } });
  });
  for (const w of wonders?.wonders ?? []) out.push({ type: "wonder", label: w.name, sub: w.kind_label, score: 5e5, ref: w, sel: { kind: "wonder", id: w.id }, layer: "wonders" });
  for (const c of cities) if (c.mayor && !c.mayor.vacant) out.push({ type: "person", label: c.mayor.name, sub: `${c.mayor.title} ${c.name}`, score: 2e5, ref: c, sel: city(c) });
  for (const m of region.mdb ?? []) {
    const c = cities.find(c => c.wahlkreise?.includes(m.wk));
    if (c) out.push({ type: "person", label: m.name, sub: join("MdB", `WK ${m.wk} ${region.wahlkreise[m.wk] ?? ""}`.trim()), score: 1e5, ref: c, sel: city(c), tab: "politics" });
  }
  const stops = [];
  for (const l of layers.ext) for (const s of l.net?.stops ?? []) {
    stops.push(s);
    out.push({ type: "stop", label: s.name, sub: join(l.net.modes[s.mode], s.l.map(i => l.net.lines[i].ref).join(" ")), score: 1.5, ref: s, sel: layers.selOf("stop", s), layer: l.id });
  }
  for (const l of layers.ext) {
    // Bahnhöfe, die schon als Haltestelle des Liniennetzes in der Liste stehen, nicht doppelt anbieten
    for (const s of l.stations) if (s.kind !== "halt" && !stops.some(x => samePlace(x, s))) out.push({ type: "station", label: s.name, sub: "Bahnhof", score: 1, ref: s, layer: l.id, at: [s.x, s.y] });
    if (l.search !== false) for (const s of l.sites) {
      out.push({ type: "site", label: s.short && s.short !== s.name ? `${s.short} – ${s.name}` : s.name, sub: join(l.label.civ, cityName.get(s.city)), score: l.score ?? 3, ref: s, sel: layers.selOf("site", s), layer: l.id });
    }
  }
  return out;
}

// Gleicher Name und höchstens rund 900 m (ein Hex misst etwa 40 Einheiten) auseinander
const samePlace = (a, b) => a.name === b.name && Math.hypot(a.x - b.x, a.y - b.y) < 50;
