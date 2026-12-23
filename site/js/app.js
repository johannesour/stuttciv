// Oberflächen-Steuerung: Topbar, Tooltip, Auswahl, Panels, Suche, URL-Hash, Linsen, Ebenen
import { icon } from "./icons.js";
import { fmtShort, fmtPct, slug, esc } from "./format.js";
import { cityPanel, kreisPanel, regionPanel, wonderPanel } from "./panels.js";
import { Lenses } from "./lenses.js";
import { Layers } from "./layers.js";
import { modals } from "./modals.js";
import { CityView } from "./cityview.js";
import { sameSel } from "./core/store.js";
import { bindUrl } from "./core/urlstate.js";
import { searchPool } from "./core/domain/places.js";
import { describeCell } from "./core/domain/describe.js";
import { Tooltip } from "./ui/tooltip.js";
import { Sheet } from "./ui/sheet.js";
import { SearchBox } from "./ui/searchbox.js";

export class App {
  constructor(d) {
    Object.assign(this, d);
    this.lensData = d.lenses; delete this.lenses;
    this.bySlug = new Map(this.cities.map(c => [slug(c.name), c]));
    this.sel = null; this.selKind = null; this.selPath = null; this.hoverCell = -1;
    this.shown = null;   // Auswahl, die das Civ-Panel gerade zeigt
    this.animating = false;
    this.panel = document.getElementById("panel");
    this.sheet = new Sheet(this.panel, {
      onClose: () => this.closePanel(), onTab: t => { this.lastTab = t; },
      actions: {
        city: id => this.openCity(this.byId.get(id)), kreis: k => this.openKreis(+k), lens: id => this.lenses.set(id),
        wonder: id => this.openWonder(this.wonders.wonders.find(w => w.id === id)), cityview: () => this.cityview.open(this.sel),
      },
    });
    this.tip = new Tooltip(document.getElementById("tooltip"));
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
    el.addEventListener("click", e => { const b = e.target.closest(".yield"); if (b) modals.yieldReport(this.data, b.dataset.k); });
  }

  wireTools() {
    const set = (id, k, fn) => { const b = document.getElementById(id); b.innerHTML = icon(k) + `<span class="tl">${b.title.replace("Ansicht ", "").replace(/^t/, "T")}</span>`; b.addEventListener("click", fn); };
    set("btn-advisors", "hall", () => this.advisors());
    set("btn-share", "share", () => this.share());
    set("btn-help", "help", () => this.help());
    set("btn-pedia", "book", () => modals.sources(this.data));
  }

  advisors() { modals.advisors(this.data, { onCity: id => this.openCity(this.byId.get(id)) }); }
  help() { modals.help(this.data, { onWelcome: () => this.showWelcome?.() }); }

  // ── Suche ──────────────────────────────────────────
  wireSearch() {
    new SearchBox(document.getElementById("search-input"), document.getElementById("search-results"), {
      pool: () => this.pool ??= searchPool(this.data, this.layerModel), onPick: hit => this.openHit(hit),
    });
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
    if (site) return this.tip.show(this.layers.describe(site), sx, sy);
    const what = describeCell(i, this, this.lenses.active);
    const di = this.cityview.active && this.cityview.cellInfo(i);
    if (di) what.rows.push(["Bezirk", [di.cat.name, di.label].filter(Boolean).join(" · "), di.cat.color]);
    this.tip.show(what, sx, sy);
  }
  hideTooltip() { this.tip.hide(); if (this.hoverCell !== -1) { this.hoverCell = -1; this.request(); } }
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
    this.sheet.hide(); this.sel = null; this.selKind = null; this.selPath = null;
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
    this.sheet.show(cityPanel(this.data, c, tab || this.lastTab));
    this.request();
  }
  showKreis(k) {
    const kr = this.kreise[k];
    const cells = []; this.world.owner.forEach((o, i) => { if (o === k) cells.push(i); });
    this.sel = kr; this.selKind = "kreis"; this.selPath = this.map.outline(cells);
    let x = 0, y = 0; for (const i of cells) { x += this.grid.cx[i]; y += this.grid.cy[i]; }
    this.cam.flyTo(x / cells.length + (innerWidth > 720 ? 200 / 0.3 : 0), y / cells.length, 0.3);
    this.banners.setActive(null);
    this.sheet.show(kreisPanel(this.data, k, this.lastTab));
    this.request();
  }
  showWonder(w) {
    this.sel = w; this.selKind = "wonder";
    this.selPath = this.map.outline([w.cell]);
    this.banners.setActive(null);
    this.cam.flyTo(w.x + (innerWidth > 720 ? 200 / 1.8 : 0), w.y, 1.8);
    this.sheet.show(wonderPanel(this.data, w));
    this.request();
  }
  showRegion() {
    this.sel = null; this.selKind = "region"; this.selPath = null; this.banners.setActive(null);
    this.cam.flyTo(this.world.width / 2 + (innerWidth > 720 ? 160 / this.cam.minZ : 0), this.world.height / 2, this.cam.minZ * 1.05);
    this.sheet.show(regionPanel(this.data, this.lastTab));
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
