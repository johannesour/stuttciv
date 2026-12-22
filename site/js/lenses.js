// Daten-Linsen: Einfärbung der Hexes, Legende, Menü
import { esc, credit } from "./format.js";
import { formatValue, valueAt, colorOf, legendMid, ensureValues } from "./core/domain/lens.js";
import { icon } from "./icons.js";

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
    if (l && !(await ensureValues(l))) {
      if (store.get().lens === id) store.set({ lens: this.active?.id ?? null }, { history: "replace" });
      return;
    }
    if (store.get().lens !== (id || null)) return;   // inzwischen eine andere Linse gewählt
    this.active = l || null;
    document.querySelectorAll("#lens-quick .chip").forEach(b => b.setAttribute("aria-pressed", (b.dataset.l || null) === (l?.id ?? null)));
    this.cache = null;
    this.renderLegend();
    this.app.request();
  }

  value(l, cell) { return valueAt(this.app.world, l, cell); }

  // Farbpfade einmal je Linse bauen
  build() {
    const l = this.active, g = this.app.grid, byColor = new Map();
    for (let i = 0; i < g.N; i++) {
      const c = colorOf(l, this.value(l, i), 48);
      if (c == null) continue;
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
      const [lo, hi] = l.domain, mid = legendMid(l);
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

}
