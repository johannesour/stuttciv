// Daten-Linsen: Einfärbung der Hexes, Legende, Menü
import { fmt, fmtInt, fmtPct, esc, credit } from "./format.js";
import { icon } from "./icons.js";

const hex2rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

export function rampColor(ramp, t) {
  t = Math.max(0, Math.min(1, t));
  const n = ramp.length - 1, i = Math.min(n - 1, Math.floor(t * n)), f = t * n - i;
  const a = hex2rgb(ramp[i]), b = hex2rgb(ramp[i + 1]);
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * f)},${Math.round(a[1] + (b[1] - a[1]) * f)},${Math.round(a[2] + (b[2] - a[2]) * f)})`;
}

export function formatValue(l, v) {
  if (v == null) return "keine Daten";
  switch (l.format) {
    case "pct": return fmtPct(v, v < 0.1 ? 1 : 0);
    case "eur": return fmtInt(v) + " €";
    case "dec1": return fmt(v, 1) + (l.unit && !l.unit.startsWith("%") ? " " + l.unit : "");
    case "dec2": return fmt(v, 2) + (l.unit ? " " + l.unit : "");
    case "cat": return l.categories[v];
    default: return fmtInt(v) + (l.unit ? " " + l.unit : "");
  }
}

export class Lenses {
  constructor(app) {
    this.app = app;
    this.data = app.lensData;
    this.active = null;
    this.byId = new Map((this.data?.lenses ?? []).map(l => [l.id, l]));
    this.menu = document.getElementById("lens-menu");
    this.legend = document.getElementById("legend");
    this.renderBar();
    app.store.subscribe((st, { changed }) => { if (changed.has("lens")) this.apply(st.lens); });
  }

  renderBar() {
    const quick = document.getElementById("lens-quick");
    const q = (this.data?.quick ?? []).map(id => this.byId.get(id)).filter(Boolean);
    quick.innerHTML = `<button class="chip" data-l="" aria-pressed="true">${icon("mountain")}Gelände</button>` +
      q.map(l => `<button class="chip" data-l="${l.id}" aria-pressed="false">${esc(l.name)}</button>`).join("");
    quick.addEventListener("click", e => { const b = e.target.closest("[data-l]"); if (b) this.set(b.dataset.l || null); });
    const btn = document.getElementById("btn-lenses");
    btn.addEventListener("click", () => this.toggleMenu());
    if (!this.data) btn.hidden = true;
  }

  toggleMenu(force) {
    const open = force ?? this.menu.hidden;
    if (!open) { this.menu.hidden = true; return; }
    const d = this.data;
    this.menu.innerHTML = `<button class="close" aria-label="Schließen">✕</button><h2>Linse wählen</h2><div class="lens-grid">` +
      `<div class="lens-group"><h4>Grundkarte</h4><div class="opts"><button class="lens-opt" data-l="" aria-pressed="${!this.active}">Gelände<span class="ramp" style="background:linear-gradient(90deg,#76984a,#c4b060,#a69684)"></span></button></div></div>` +
      d.groups.map(g => `<div class="lens-group"><h4>${esc(g.name)}</h4><div class="opts">` +
        d.lenses.filter(l => l.group === g.id).map(l => `<button class="lens-opt" data-l="${l.id}" aria-pressed="${this.active?.id === l.id}">${esc(l.name)}<span class="ramp" style="background:linear-gradient(90deg,${l.ramp.join(",")})"></span></button>`).join("") +
        `</div></div>`).join("") + `</div>`;
    this.menu.hidden = false;
    this.menu.querySelector(".close").onclick = () => this.toggleMenu(false);
    this.menu.onclick = e => { const b = e.target.closest("[data-l]"); if (b) { this.set(b.dataset.l || null); this.toggleMenu(false); } };
  }

  // Linse wählen: nur den Zustand ändern, apply() folgt über den Store
  set(id) { this.app.store.set({ lens: id || null }); }

  async apply(id) {
    const store = this.app.store;
    const l = id ? this.byId.get(id) : null;
    if (id && !l) return store.set({ lens: null }, { history: "replace" });   // unbekannte Linse (alter Link)
    if (l && !l.values && l.file) {
      try { l.values = await fetch(`data/${l.file}`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }); }
      catch (e) { console.error(`Linse ${l.id} konnte nicht geladen werden`, e); if (store.get().lens === id) store.set({ lens: this.active?.id ?? null }, { history: "replace" }); return; }
    }
    if (store.get().lens !== (id || null)) return;   // inzwischen eine andere Linse gewählt
    this.active = l || null;
    document.querySelectorAll("#lens-quick .chip").forEach(b => b.setAttribute("aria-pressed", (b.dataset.l || null) === (l?.id ?? null)));
    this.cache = null;
    this.renderLegend();
    this.app.request();
  }

  value(l, cell) {
    const w = this.app.world;
    if (l.level === "hex") return w.owner[cell] >= 0 ? l.values[cell] : null;
    const g = w.gem[cell];
    return g >= 0 ? l.values[g] : null;
  }
  t(l, v) {
    const [lo, hi] = l.domain;
    if (l.format === "cat") return v / Math.max(1, l.categories.length - 1);
    if (l.scale === "log") return (Math.log(Math.max(v, lo)) - Math.log(lo)) / (Math.log(hi) - Math.log(lo));
    return (v - lo) / (hi - lo || 1);
  }
  color(l, v) {
    if (l.format === "cat") return l.ramp[v];
    return rampColor(l.ramp, this.t(l, v));
  }

  // Farbpfade einmal je Linse bauen
  build() {
    const l = this.active, g = this.app.grid, byColor = new Map();
    for (let i = 0; i < g.N; i++) {
      const v = this.value(l, i);
      if (v == null) continue;
      const c = l.format === "cat" ? l.ramp[v] : rampColor(l.ramp, Math.round(this.t(l, v) * 48) / 48);
      let p = byColor.get(c); if (!p) byColor.set(c, p = new Path2D());
      g.path(p, i, 1.01);
    }
    this.cache = { id: l.id, paths: [...byColor.entries()] };
  }

  draw(ctx, info) {
    if (!this.active) return;
    if (!this.cache || this.cache.id !== this.active.id) this.build();
    const m = this.app.map;
    ctx.save();
    ctx.globalAlpha = 0.88;
    for (const [c, p] of this.cache.paths) { ctx.fillStyle = c; ctx.fill(p); }
    ctx.globalAlpha = 1;
    const z = info.z;
    if (this.active.level !== "hex" && z > 0.35) { ctx.strokeStyle = "rgba(16,20,22,.35)"; ctx.lineWidth = 0.8 / z; ctx.stroke(m.borderGem); }
    ctx.strokeStyle = "rgba(239,230,207,.75)"; ctx.lineWidth = 1.4 / z; ctx.stroke(m.borderKreis);
    ctx.strokeStyle = "#e8b923"; ctx.lineWidth = 2 / z; ctx.stroke(m.borderRegion);
    ctx.restore();
  }

  renderLegend() {
    const l = this.active, el = this.legend;
    if (!l) { el.hidden = true; return; }
    const src = this.app.sources?.find?.(s => s.id === l.source);
    let scale;
    if (l.format === "cat") {
      const present = new Set(l.values.filter(v => v != null));
      scale = `<div class="legend-row" style="margin-top:8px">${l.categories.map((c, i) => present.has(i) ? `<span><i style="background:${l.ramp[i]}"></i>${esc(c)}</span>` : "").join("")}</div>`;
    } else {
      const [lo, hi] = l.domain;
      const mid = l.scale === "log" ? Math.sqrt(lo * hi) : l.center ?? (lo + hi) / 2;
      scale = `<div class="ramp" style="background:linear-gradient(90deg,${l.ramp.join(",")})"></div>
        <div class="ticks"><span>${formatValue(l, lo)}</span><span>${formatValue(l, mid)}</span><span>${formatValue(l, hi)}</span></div>`;
    }
    el.innerHTML = `<b>${esc(l.name)}</b>${scale}<p>${esc(l.description)}</p>${src ? `<p class="src">Quelle: ${credit(src)}</p>` : ""}`;
    el.hidden = false;
  }

  tooltipRow(cell) {
    const l = this.active;
    if (!l) return "";
    return `<div class="row"><span>${esc(l.name)}</span><span>${formatValue(l, this.value(l, cell))}</span></div>`;
  }

  // Rangliste der Gemeinden für eine Linse (für Panels)
  ranking(id) {
    const l = this.byId.get(id);
    if (!l || l.level !== "gemeinde") return null;
    return this.app.cities.map((c, i) => ({ c, v: l.values[i] })).filter(x => x.v != null).sort((a, b) => b.v - a.v);
  }
}
