// Reine Linsen-Logik für beide Looks: Wert je Hex, Normierung, Farbe, Format, Rang, Laden.
// Kein DOM, kein Canvas, damit in Node testbar.
import { fmt, fmtInt, fmtPct } from "../../format.js";

const clamp01 = v => Math.max(0, Math.min(1, v));
const hex2rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

// Farbe an Position t (0…1) einer Farbrampe aus Hex-Werten
export function rampColor(ramp, t) {
  t = clamp01(t);
  const n = ramp.length - 1, i = Math.min(n - 1, Math.floor(t * n)), f = t * n - i;
  const a = hex2rgb(ramp[i]), b = hex2rgb(ramp[i + 1]);
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * f)},${Math.round(a[1] + (b[1] - a[1]) * f)},${Math.round(a[2] + (b[2] - a[2]) * f)})`;
}

// Wert für die Anzeige; fehlende Werte sind „keine Daten“, nie 0
export function formatValue(l, v) {
  if (v == null || Number.isNaN(v)) return "keine Daten";
  switch (l.format) {
    case "pct": return fmtPct(v, v < 0.1 ? 1 : 0);
    case "eur": return fmtInt(v) + " €";
    case "dec1": return fmt(v, 1) + (l.unit && !l.unit.startsWith("%") ? " " + l.unit : "");
    case "dec2": return fmt(v, 2) + (l.unit ? " " + l.unit : "");
    case "cat": return l.categories[v];
    default: return fmtInt(v) + (l.unit ? " " + l.unit : "");
  }
}

// Wert einer Linse in einem Hex: Hex-Linsen direkt, Gemeinde-Linsen über die Gemeinde des Hex.
// Hexes außerhalb der Region haben keinen Wert.
export function valueAt(world, l, cell) {
  if (!l?.values) return null;
  if (l.level === "hex") return world.owner[cell] >= 0 ? l.values[cell] ?? null : null;
  const g = world.gem[cell];
  return g >= 0 ? l.values[g] ?? null : null;
}

// Position eines Werts auf der Skala der Linse, 0…1 (null bei fehlendem Wert)
export function normalize(l, v) {
  if (v == null || Number.isNaN(v)) return null;
  if (l.format === "cat") return v / Math.max(1, l.categories.length - 1);
  const [lo, hi] = l.domain;
  if (l.scale === "log") return v <= 0 ? 0 : clamp01((Math.log(Math.max(v, lo)) - Math.log(lo)) / (Math.log(hi) - Math.log(lo)));
  return clamp01((v - lo) / (hi - lo || 1));
}

// Divergierende Linse: hat einen Mittelpunkt (z. B. Wachstum um 0)
export const isDiverging = l => !!l && l.center != null;

// Farbe eines Werts; steps > 0 rundet auf so viele Stufen (weniger Farbpfade beim Zeichnen)
export function colorOf(l, v, steps = 0) {
  if (v == null) return null;
  if (l.format === "cat") return l.ramp[v];
  const t = normalize(l, v);
  return rampColor(l.ramp, steps ? Math.round(t * steps) / steps : t);
}

// Mittelwert der Legende: geometrisch bei Log-Skala, sonst Mittelpunkt oder Mitte
export function legendMid(l) {
  const [lo, hi] = l.domain;
  return l.scale === "log" ? Math.sqrt(lo * hi) : l.center ?? (lo + hi) / 2;
}

// Rang eines Werts in einer Liste (1 = größter Wert, Gleichstand teilt den Rang). null ohne Wert.
export function rankOf(values, v) {
  if (v == null || Number.isNaN(v)) return null;
  let r = 1, n = 0;
  for (const x of values) if (x != null && !Number.isNaN(x)) { n++; if (x > v) r++; }
  return { r, n };
}

// Rangliste: Einträge mit Wert, absteigend sortiert
export function ranking(items, valueOf) {
  return items.map((it, i) => ({ it, v: valueOf(it, i) })).filter(x => x.v != null && !Number.isNaN(x.v)).sort((a, b) => b.v - a.v);
}

// Werte großer Linsen liegen in eigenen Dateien und werden einmal geladen (parallele Aufrufe teilen sich den Abruf)
const pending = new WeakMap();
export function ensureValues(l, fetchFn = globalThis.fetch) {
  if (!l || l.values || !l.file) return Promise.resolve(true);
  if (!pending.has(l)) {
    pending.set(l, fetchFn(`data/${l.file}`)
      .then(r => { if (!r.ok) throw new Error(`${l.file}: ${r.status}`); return r.json(); })
      .then(v => { l.values = v; return true; })
      .catch(e => { console.error(`Linse ${l.id} konnte nicht geladen werden`, e); return false; })
      .finally(() => pending.delete(l)));
  }
  return pending.get(l);
}
