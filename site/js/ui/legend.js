// Legende einer Linse für beide Looks. ramp: eigene Farbskala des Looks, sonst die der Linse; note: Lesehilfe vor der Beschreibung
import { esc, safeColor, credit } from "../format.js";
import { formatValue, legendMid } from "../core/domain/lens.js";

const bar = colors => `<div class="ramp" style="background:linear-gradient(90deg,${colors.map(c => safeColor(c)).join(",")})"></div>`;
const ticks = list => `<div class="ticks">${list.map(t => `<span>${esc(t)}</span>`).join("")}</div>`;

export function legendHtml(l, { ramp = l.ramp, note = "", source = null } = {}) {
  let scale;
  if (l.format === "cat") {
    const present = new Set(l.values.filter(v => v != null));   // nur Kategorien, die auf der Karte vorkommen
    scale = `<div class="cats">${l.categories.map((c, i) => present.has(i) ? `<span><i style="background:${safeColor(l.ramp[i])}"></i>${esc(c)}</span>` : "").join("")}</div>`;
  } else scale = bar(ramp) + ticks([l.domain[0], legendMid(l), l.domain[1]].map(v => formatValue(l, v)));
  return `<b>${esc(l.name)}</b>${scale}<p>${esc([note, l.description].filter(Boolean).join(" "))}</p>${source ? `<p class="src">Quelle: ${credit(source)}</p>` : ""}`;
}
// Feste Skala ohne Linse (z. B. Geländehöhe in Sci-Fi)
export const scaleHtml = (title, colors, ends, note) => `<b>${esc(title)}</b>${bar(colors)}${ticks(ends)}<p>${esc(note)}</p>`;
