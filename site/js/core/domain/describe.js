// Was unter dem Zeiger liegt, als Daten für beide Looks:
//   { title, rows: [[Bezeichnung, Wert?, Farbe?]], badges?: [{ text, color }] }
import { fmtInt, fmtShort } from "../../format.js";
import { formatValue, valueAt } from "./lens.js";
import { wonderFacts } from "./wonder.js";

const TIP_FACTS = new Set(["employees", "students", "visitors", "inception"]);

// kind: "wonder" | "site" | "stop", layer nur bei Haltestellen
export function describePlace({ kind, obj, layer }, { byId, registry }) {
  const city = byId.get(obj.city)?.name ?? "";
  if (kind === "wonder") return { title: obj.name, rows: [
    [obj.kind_label, city],
    ...registry.badges("wonder", obj).map(b => [b.name, b.label]),
    ...wonderFacts(obj).filter(f => TIP_FACTS.has(f.key)).map(f => [f.label, f.year ? `${f.value} (${f.year})` : f.value]),
  ] };
  if (kind === "stop") return {
    title: obj.name, rows: [[layer.net.modes[obj.mode], city]],
    badges: obj.l.map(i => layer.net.lines[i]).map(l => ({ text: String(l.ref ?? ""), color: l.colour })),
  };
  return { title: obj.name, rows: [[obj.sub, obj.value ?? city], ...(obj.tip ?? [])] };
}

export function describeCell(i, { world: w, cities, kreise }, lens = null) {
  const t = w.tables, c = cities[w.gem[i]], k = c && kreise[c.kreis];
  const terrain = [t.base[w.base[i]], t.feat[w.feat[i]], w.rel[i] ? t.rel[w.rel[i]] : ""].filter(Boolean).join(" · ");
  return { title: c?.name ?? "Außerhalb der Region", rows: [
    ...(c ? [[k.ags === "08111" ? "Stadtkreis" : `Kreis ${k.name}`, `${fmtShort(c.population)} EW`]] : []),
    ["Gelände", terrain], ["Höhe", `${fmtInt(w.elev[i])} m ü. NHN`],
    ...(lens ? [[lens.name, formatValue(lens, valueAt(w, lens, i))]] : []),
  ] };
}
