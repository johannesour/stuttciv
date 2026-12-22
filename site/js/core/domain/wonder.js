// Kennzahlen eines Wunders für beide Looks: [{ key, label, value, year }], value ist fertig formatiert.
// Beschäftigte, Studierende, Besucher und Umsatz liegen als { value, year } vor, year darf fehlen.
import { fmtInt, fmtShort } from "../../format.js";

const COUNTS = [["employees", "Beschäftigte", ""], ["students", "Studierende", ""], ["visitors", "Besucher", ""], ["revenue", "Umsatz", " €"]];

export function wonderFacts(w) {
  const m = w.metrics ?? {}, out = [];
  for (const [key, label, unit] of COUNTS) if (m[key]?.value != null) out.push({ key, label, value: fmtShort(m[key].value) + unit, year: m[key].year ?? null });
  if (m.inception) out.push({ key: "inception", label: w.kind === "company" ? "Gegründet" : "Seit", value: String(m.inception), year: null });
  if (m.height_m) out.push({ key: "height_m", label: "Höhe", value: `${fmtInt(m.height_m)} m`, year: null });
  return out;
}
