// Suche für beide Looks: Einträge { label, score, … } nach Anfrage filtern und ordnen.
// Treffer am Wortanfang zuerst, dann nach score (z. B. Einwohner). Akzente und Groß-/Kleinschreibung zählen nicht.

export const normText = s => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export function search(pool, query, limit = 8) {
  const q = normText(query).trim();
  if (!q) return [];
  return pool
    .map(p => ({ p, n: normText(p.label) }))
    .filter(x => x.n.includes(q))
    .sort((a, b) => (b.n.startsWith(q) - a.n.startsWith(q)) || (b.p.score ?? 0) - (a.p.score ?? 0))
    .slice(0, limit)
    .map(x => x.p);
}
