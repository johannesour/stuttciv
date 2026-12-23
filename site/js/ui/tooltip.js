// Tooltip für beide Looks: zeigt eine Beschreibung aus core/domain/describe.js neben dem Zeiger, das Aussehen bestimmt das CSS
import { esc, safeColor } from "../format.js";

export const tooltipHtml = ({ title, rows = [], badges = [] }) => `<b>${esc(title)}</b>` +
  rows.map(([a, b, color]) => `<div class="row"><span>${esc(a)}</span>${b == null || b === "" ? "" : `<span${color ? ` style="color:${safeColor(color)}"` : ""}>${esc(b)}</span>`}</div>`).join("") +
  (badges.length ? `<div class="badges">${badges.map(b => `<span class="line-badge" style="background:${safeColor(b.color)}">${esc(b.text)}</span>`).join("")}</div>` : "");

export class Tooltip {
  constructor(el, { bottom = 8 } = {}) { this.el = el; this.bottom = bottom; }   // bottom: Platz für eine Leiste am unteren Rand
  show(what, x, y) {
    this.el.innerHTML = tooltipHtml(what); this.el.hidden = false;
    const r = this.el.getBoundingClientRect();
    this.el.style.left = Math.max(8, Math.min(x + 16, innerWidth - r.width - 8)) + "px";
    this.el.style.top = Math.max(8, Math.min(y + 16, innerHeight - r.height - this.bottom)) + "px";
  }
  hide() { this.el.hidden = true; }
}
