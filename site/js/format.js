const nf = new Intl.NumberFormat("de-DE");
export const fmt = (v, d = 0) => v == null || Number.isNaN(v) ? "–" : new Intl.NumberFormat("de-DE", { maximumFractionDigits: d, minimumFractionDigits: d }).format(v);
export const fmtInt = v => v == null ? "–" : nf.format(Math.round(v));
export function fmtShort(v) {
  if (v == null) return "–";
  const a = Math.abs(v);
  if (a >= 1e12) return fmt(v / 1e12, 1) + " Bio.";
  if (a >= 1e9) return fmt(v / 1e9, a >= 1e10 ? 0 : 1) + " Mrd.";
  if (a >= 1e6) return fmt(v / 1e6, a >= 1e7 ? 1 : 2) + " Mio.";
  if (a >= 1e4) return fmt(v / 1e3, 0) + " Tsd.";
  if (a >= 1e3) return fmt(v / 1e3, 1) + " Tsd.";
  return fmt(v, 0);
}
export const fmtPct = (v, d = 1) => v == null ? "–" : fmt(v * 100, d) + " %";
export const fmtEur = v => v == null ? "–" : fmtShort(v) + " €";
export const slug = s => s.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
// Nur http(s)-Links aus Daten zulassen, escaped für Attribute
export const safeUrl = u => /^https?:\/\//i.test(String(u ?? "").trim()) ? esc(String(u).trim()) : "#";
// Farben aus Daten (z. B. OSM colour=*) nur als Hex oder einfacher Name
export const safeColor = (c, fb = "#888") => /^(#[0-9a-f]{3,8}|[a-z]{3,20})$/i.test(String(c ?? "").trim()) ? String(c).trim() : fb;
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

// Quellenvermerk einer Quelle als HTML: Pflichtvermerk (attribution) mit verlinkten Stellen, sonst der Herausgeber
export function credit(src) {
  if (!src?.attribution) return esc(src?.publisher);
  const links = Object.entries(src.attribution_links ?? {}).sort((a, b) => b[0].length - a[0].length);
  let out = "", rest = src.attribution;
  while (rest) {
    let best = null;
    for (const [t, u] of links) { const i = rest.indexOf(t); if (i >= 0 && (!best || i < best.i)) best = { i, t, u }; }
    if (!best) { out += esc(rest); break; }
    out += esc(rest.slice(0, best.i)) + `<a href="${safeUrl(best.u)}" target="_blank" rel="noopener">${esc(best.t)}</a>`;
    rest = rest.slice(best.i + best.t.length);
  }
  return out;
}
