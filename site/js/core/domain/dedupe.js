// Doppelungen mit den Wundern erkennen: Einrichtungen über die Wikidata-ID, Firmen über einen gemeinsamen Namensteil.
// „Alfred Kärcher“ und das Wunder „Kärcher“ sind dieselbe Firma. Kurze Wörter und Rechtsformen zählen nicht.
const GENERIC = new Set(["group", "holding", "gmbh"]);
const tokens = s => s.toLowerCase().split(/[\s,.()]+/).filter(t => t.length >= 4 && !GENERIC.has(t));

export const wonderById = (wonders, id) => wonders.find(w => w.id === id) ?? null;

export function wonderOfCompany(wonders, name) {
  const ts = tokens(name);
  return wonders.find(w => w.kind === "company" && ts.some(t => w.name.toLowerCase().includes(t))) ?? null;
}
