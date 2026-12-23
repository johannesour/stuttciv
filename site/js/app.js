// Oberflächen-Steuerung: Topbar, Tooltip, Auswahl, Panels, Suche, URL-Hash, Linsen, Ebenen
import { icon } from "./icons.js";
import { fmtShort, fmtInt, fmt, fmtPct, slug, esc } from "./format.js";
import { cityPanel, kreisPanel, regionPanel, wonderPanel } from "./panels.js";
import { Lenses } from "./lenses.js";
import { Layers } from "./layers.js";
import { modals } from "./modals.js";
import { CityView } from "./cityview.js";
import { sameSel } from "./core/store.js";
import { bindUrl } from "./core/urlstate.js";
import { search } from "./core/domain/search.js";
import { searchPool } from "./core/domain/places.js";

export class App {
  constructor(d) {
    Object.assign(this, d);
    this.lensData = d.lenses; delete this.lenses;
    this.byId = new Map(this.cities.map(c => [c.id, c]));
    this.bySlug = new Map(this.cities.map(c => [slug(c.name), c]));
    this.sel = null; this.selKind = null; this.selPath = null; this.hoverCell = -1;
    this.shown = null;   // Auswahl, die das Civ-Panel gerade zeigt
    this.animating = false;
    this.panel = document.getElementById("panel");
    this.tip = document.getElementById("tooltip");
    this.map.overlays.push((ctx, info) => this.drawSelection(ctx, info));
  }

  init() {
    this.lenses = new Lenses(this);
    this.layers = new Layers(this);
    this.cityview = new CityView(this);
    this.map.overlays.unshift((ctx, info) => this.lenses.draw(ctx, info));
    this.map.overlays.push((ctx, info) => this.layers.draw(ctx, info));
    this.renderTopbar();
    this.wireTools();
    this.wireSearch();
    this.store.subscribe((s, ev) => this.onState(s, ev));
    this.url = bindUrl(this.store, { encode: sel => this.selToken(sel), decode: t => this.selFromToken(t) });
    addEventListener("keydown", e => {
      if (document.body.dataset.look === "scifi") return;
      if (e.key === "Escape") { if (!document.getElementById("modal").hidden) modals.close(); else this.closePanel(); }
      if (e.key === "/" && document.activeElement.tagName !== "INPUT") { e.preventDefault(); document.getElementById("search-input").focus(); }
    });
    this.url.applyCurrent();
  }

  // ── Zustand → Ansicht ──────────────────────────────
  onState(s, { changed, meta }) {
    if (s.look !== "civ") return;   // Sci-Fi zeichnet seine Auswahl selbst
    if (changed.has("sel") || changed.has("look")) this.renderSel(s.sel, changed.has("look") ? { fly: false } : meta);
  }
  select(sel, opts = {}) {
    if (sameSel(sel, this.store.get().sel)) this.renderSel(sel, opts);   // erneut gewählt: trotzdem hinfliegen
    else this.store.set({ sel }, opts);
  }

  // ── Topbar ─────────────────────────────────────────
  yields() {
    const r = this.region;
    return [
      { k: "pop", short: "Einwohner", label: "Einwohner", v: r.population, c: "var(--y-pop)" },
      { k: "food", short: "Landwirtschaft", label: "Nahrung: Beschäftigte in Land- und Forstwirtschaft", v: r.farm_jobs, c: "var(--y-food)" },
      { k: "prod", short: "Industrie", label: "Produktion: Beschäftigte im Produzierenden Gewerbe", v: r.prod_jobs, c: "var(--y-prod)" },
      { k: "gold", short: "BIP", label: "Gold: Bruttoinlandsprodukt", v: r.gdp, c: "var(--y-gold)", eur: true },
      { k: "sci", short: "Studierende", label: "Wissenschaft: Studierende", v: r.students, c: "var(--y-sci)", opt: true },
      { k: "cul", short: "Übernachtungen", label: "Kultur: Gästeübernachtungen", v: r.overnights, c: "var(--y-cul)", opt: true },
      { k: "jobs", short: "Arbeitslose", label: "Arbeitslose 2025 (Jahresdurchschnitt)", v: r.unemployed, c: "var(--parch)", opt: true },
    ].filter(y => y.v != null);
  }
  renderTopbar() {
    document.getElementById("brand").addEventListener("click", () => this.openRegion());
    const el = document.getElementById("yields");
    el.innerHTML = this.yields().map(y => `<button class="yield${y.opt ? " opt" : ""}" data-k="${y.k}" title="${esc(y.label)}" style="color:${y.c}">${icon(y.k)}<span class="yv"><span class="v">${y.pct ? fmtPct(y.v) : fmtShort(y.v) + (y.eur ? " €" : "")}</span><small class="yl">${esc(y.short)}</small></span></button>`).join("");
    el.addEventListener("click", e => { const b = e.target.closest(".yield"); if (b) modals.yieldReport(this, b.dataset.k); });
  }

  wireTools() {
    const set = (id, k, fn) => { const b = document.getElementById(id); b.innerHTML = icon(k) + `<span class="tl">${b.title.replace("Ansicht ", "").replace(/^t/, "T")}</span>`; b.addEventListener("click", fn); };
    set("btn-advisors", "hall", () => modals.advisors(this));
    set("btn-share", "share", () => this.share());
    set("btn-help", "help", () => modals.help(this));
    set("btn-pedia", "book", () => modals.sources(this));
  }

  // ── Suche ──────────────────────────────────────────
  wireSearch() {
    const inp = document.getElementById("search-input"), ul = document.getElementById("search-results");
    let items = [], idx = 0;
    const render = () => {
      ul.innerHTML = items.map((it, i) => `<li role="option" aria-selected="${i === idx}" data-i="${i}"><span>${esc(it.label)}</span><small>${esc(it.sub)}</small></li>`).join("");
      ul.hidden = !items.length;
    };
    inp.addEventListener("input", () => {
      idx = 0;
      if (!inp.value.trim()) { items = []; render(); return; }
      const pool = this.pool ??= searchPool(this, this.layerModel);
      items = search(pool, inp.value, 9);
      render();
    });
    inp.addEventListener("keydown", e => {
      if (e.key === "ArrowDown") { idx = Math.min(items.length - 1, idx + 1); render(); e.preventDefault(); }
      if (e.key === "ArrowUp") { idx = Math.max(0, idx - 1); render(); e.preventDefault(); }
      if (e.key === "Enter" && items[idx]) { this.openHit(items[idx]); inp.value = ""; items = []; render(); inp.blur(); }
      if (e.key === "Escape") { inp.value = ""; items = []; render(); inp.blur(); }
    });
    ul.addEventListener("pointerdown", e => {
      const li = e.target.closest("li"); if (!li) return;
      e.preventDefault(); this.openHit(items[+li.dataset.i]); inp.value = ""; items = []; render(); inp.blur();
    });
    inp.addEventListener("blur", () => setTimeout(() => { ul.hidden = true; }, 150));
  }

  openHit(hit) {
    if (hit.layer) this.layerModel.show(hit.layer);
    if (hit.sel) this.select(hit.sel, { tab: hit.tab });
    else { this.cam.flyTo(...hit.at, 2.4); this.request(); }
  }

  // ── Interaktion auf der Karte ──────────────────────
  cellAtScreen(sx, sy) {
    const [x, y] = this.cam.toWorld(sx, sy);
    return this.grid.cellAt(x, y);
  }
  hover(sx, sy) {
    const i = this.cellAtScreen(sx, sy);
    const site = this.layers.hit(sx, sy);
    if (i !== this.hoverCell) { this.hoverCell = i; this.request(); }
    if (i < 0) return this.hideTooltip();
    const w = this.world, t = w.tables;
    const g = w.gem[i], c = g >= 0 ? this.cities[g] : null;
    const terrain = [t.base[w.base[i]], t.feat[w.feat[i]], w.rel[i] ? t.rel[w.rel[i]] : ""].filter(Boolean).join(" · ");
    let html = site ? this.layers.tooltip(site) : `<b>${c ? esc(c.name) : "Außerhalb der Region"}</b>`;
    if (!site) {
      if (c) html += `<div class="row"><span>${this.kreise[c.kreis].name}</span><span>${fmtShort(c.population)} EW</span></div>`;
      html += `<div class="row"><span>Gelände</span><span>${terrain}</span></div><div class="row"><span>Höhe</span><span>${fmtInt(w.elev[i])} m ü. NHN</span></div>`;
      html += this.lenses.tooltipRow(i);
      const di = this.cityview.active && this.cityview.cellInfo(i);
      if (di) html += `<div class="row"><span>Bezirk</span><span style="color:${di.cat.color}">${esc(di.cat.name)}${di.label ? " · " + esc(di.label) : ""}</span></div>`;
    }
    this.tip.innerHTML = html; this.tip.hidden = false;
    const r = this.tip.getBoundingClientRect();
    const x = Math.min(sx + 16, innerWidth - r.width - 8), y = Math.min(sy + 16, innerHeight - r.height - 8);
    this.tip.style.left = x + "px"; this.tip.style.top = y + "px";
  }
  hideTooltip() { this.tip.hidden = true; if (this.hoverCell !== -1) { this.hoverCell = -1; this.request(); } }
  click(sx, sy) {
    const site = this.layers.hit(sx, sy);
    if (site) return this.layers.open(site);
    if (this.cityview.active) return this.cityview.click(sx, sy);
    const i = this.cellAtScreen(sx, sy);
    if (i < 0) return;
    const g = this.world.gem[i];
    if (g >= 0) this.openCity(this.cities[g], { fly: false });
    else this.closePanel();
  }

  drawSelection(ctx, info) {
    const z = info.z;
    if (this.hoverCell >= 0 && !this.cityview.active) {
      ctx.strokeStyle = "rgba(255,248,220,.9)"; ctx.lineWidth = 2 / z;
      ctx.beginPath(); this.grid.path(ctx, this.hoverCell, 0.92); ctx.stroke();
    }
    if (this.selPath) {
      ctx.strokeStyle = "rgba(16,20,22,.9)"; ctx.lineWidth = 6 / z; ctx.stroke(this.selPath);
      ctx.strokeStyle = "#e8b923"; ctx.lineWidth = 3 / z; ctx.stroke(this.selPath);
    }
  }

  // ── Panels ─────────────────────────────────────────
  showPanel(html, onMount) {
    this.panel.innerHTML = html; this.panel.hidden = false;
    this.panel.querySelector(".close")?.addEventListener("click", () => this.closePanel());
    const tabs = this.panel.querySelectorAll(".tabs button");
    tabs.forEach(b => b.addEventListener("click", () => {
      tabs.forEach(t => t.setAttribute("aria-selected", t === b));
      this.panel.querySelectorAll("[data-tab]").forEach(s => s.hidden = s.dataset.tab !== b.dataset.t);
      this.lastTab = b.dataset.t;
    }));
    this.panel.querySelectorAll("[data-city]").forEach(a => a.addEventListener("click", () => this.openCity(this.byId.get(a.dataset.city))));
    this.panel.querySelectorAll("[data-kreis]").forEach(a => a.addEventListener("click", () => this.openKreis(+a.dataset.kreis)));
    this.panel.querySelectorAll("[data-lens]").forEach(a => a.addEventListener("click", () => this.lenses.set(a.dataset.lens)));
    this.panel.querySelectorAll("[data-wonder]").forEach(a => a.addEventListener("click", () => this.openWonder(this.wonders.wonders.find(w => w.id === a.dataset.wonder))));
    this.panel.querySelectorAll("[data-cityview]").forEach(a => a.addEventListener("click", () => this.cityview.open(this.sel)));
    onMount?.(this.panel);
  }
  closePanel() { this.store.set({ sel: null }); }
  openCity(c, opts) { if (c) this.select({ kind: "city", id: c.id }, opts); }
  openKreis(k) { if (this.kreise[k]) this.select({ kind: "kreis", id: k }); }
  openWonder(w) { if (w) this.select({ kind: "wonder", id: w.id }); }
  openRegion() { this.select({ kind: "region", id: null }); }

  renderSel(sel, opts = {}) {
    this.shown = sel;
    if (!sel) return this.hidePanel();
    const obj = this.resolveSel(sel);
    if (!obj) return this.store.set({ sel: null }, { history: "replace" });
    ({ city: () => this.showCity(obj, opts), kreis: () => this.showKreis(sel.id), wonder: () => this.showWonder(obj), region: () => this.showRegion(), site: () => this.showPlace(obj, 2, opts), stop: () => this.showPlace(obj, 2.4, opts) })[sel.kind]();
  }
  resolveSel(sel) {
    switch (sel.kind) {
      case "city": return this.byId.get(sel.id) ?? null;
      case "kreis": return this.kreise[sel.id] ?? null;
      case "wonder": return this.wonders?.wonders.find(w => w.id === sel.id) ?? null;
      case "region": return this.region;
      case "site": case "stop": return this.layerModel.find(sel)?.obj ?? null;
      default: return null;
    }
  }
  // Orte und Haltestellen haben in Civ kein eigenes Panel: hinfliegen, die Ebene hebt sie hervor
  showPlace(p, z, { fly = true } = {}) {
    this.hidePanel();
    if (fly) this.cam.flyTo(p.x, p.y, Math.max(this.cam.z, z));
  }
  hidePanel() {
    this.panel.hidden = true; this.sel = null; this.selKind = null; this.selPath = null;
    this.banners?.setActive(null);
    if (this.cityview.active) this.cityview.close();
    this.request();
  }
  showCity(c, { fly = true, tab } = {}) {
    this.sel = c; this.selKind = "city";
    this.selPath = this.map.outline(c.cells);
    this.banners.setActive(c.id);
    if (fly) {
      const span = Math.sqrt(c.cells.length) * this.grid.W * 1.6;
      const z = Math.min(2.2, Math.max(0.5, Math.min(this.cam.vw, this.cam.vh) / span / 1.4));
      const dx = this.panel.hidden && innerWidth > 720 ? 0 : (innerWidth > 720 ? 210 / z : 0);
      const dy = innerWidth > 720 ? 0 : this.cam.vh * 0.28 / z;   // Handy: Panel unten, Ort nach oben
      this.cam.flyTo(c.x + dx, c.y + dy, z);
    }
    this.showPanel(cityPanel(this, c, tab || this.lastTab));
    this.request();
  }
  showKreis(k) {
    const kr = this.kreise[k];
    const cells = []; this.world.owner.forEach((o, i) => { if (o === k) cells.push(i); });
    this.sel = kr; this.selKind = "kreis"; this.selPath = this.map.outline(cells);
    let x = 0, y = 0; for (const i of cells) { x += this.grid.cx[i]; y += this.grid.cy[i]; }
    this.cam.flyTo(x / cells.length + (innerWidth > 720 ? 200 / 0.3 : 0), y / cells.length, 0.3);
    this.banners.setActive(null);
    this.showPanel(kreisPanel(this, k));
    this.request();
  }
  showWonder(w) {
    this.sel = w; this.selKind = "wonder";
    this.selPath = this.map.outline([w.cell]);
    this.banners.setActive(null);
    this.cam.flyTo(w.x + (innerWidth > 720 ? 200 / 1.8 : 0), w.y, 1.8);
    this.showPanel(wonderPanel(this, w));
    this.request();
  }
  showRegion() {
    this.sel = null; this.selKind = "region"; this.selPath = null; this.banners.setActive(null);
    this.cam.flyTo(this.world.width / 2 + (innerWidth > 720 ? 160 / this.cam.minZ : 0), this.world.height / 2, this.cam.minZ * 1.05);
    this.showPanel(regionPanel(this));
    this.request();
  }

  // ── Auswahl ⇄ URL-Token (Orte und Haltestellen haben keine Adresse) ──
  selToken(sel) {
    const o = this.resolveSel(sel); if (!o) return null;
    switch (sel.kind) {
      case "city": return slug(o.name);
      case "kreis": return "kreis-" + o.short.toLowerCase();
      case "wonder": return "wunder-" + slug(o.short);
      case "region": return "region";
    }
    return null;
  }
  selFromToken(t) {
    if (t === "region") return { kind: "region", id: null };
    if (t.startsWith("kreis-")) { const k = this.kreise.findIndex(k => k.short.toLowerCase() === t.slice(6)); if (k >= 0) return { kind: "kreis", id: k }; }
    if (t.startsWith("wunder-")) { const w = this.wonders?.wonders.find(w => slug(w.short) === t.slice(7)); if (w) return { kind: "wonder", id: w.id }; }
    const c = this.bySlug.get(t);
    return c ? { kind: "city", id: c.id } : null;
  }
  share() {
    const url = location.href;
    const done = () => modals.toast("Link kopiert");
    try { navigator.clipboard.writeText(url).then(done, () => modals.shareFallback(url)); } catch { modals.shareFallback(url); }
  }

  frame(now) { this.cityview?.frame(now); }
}
