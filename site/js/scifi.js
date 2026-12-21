// Sci-Fi-Look: Holo-Leitstand. Hex-Prismen in Schrägansicht, Scan-Modi (alle Linsen), Signaturen, Transitströme, Dossiers.
// Eigener Renderer mit eigener DOM-Ebene (#scifi); läuft nur, solange der Look aktiv ist.
import { formatValue } from "./lenses.js";
import { icon } from "./icons.js";
import { sprite, drawSprite, motifOf } from "./sprites.js";
import { Transit } from "./transit.js";
import { esc, safeUrl, credit } from "./format.js";

const nf = d => new Intl.NumberFormat("de-DE", { maximumFractionDigits: d, minimumFractionDigits: d });
const N0 = nf(0).format, N1 = nf(1).format, N2 = nf(2).format;
const T = 0.58;                 // Neigung der Projektion (y-Stauchung)
const SQ3 = Math.sqrt(3);
const QUICK = [
  { id: "topo", code: "TOP", name: "Geländerelief", short: "Relief" },
  { id: "density", code: "POP", name: "Bevölkerungsdichte", short: "Dichte" },
  { id: "taxpower", code: "CRD", name: "Steuerkraft je EW", short: "Steuer" },
  { id: "solarpower", code: "NRG", name: "Solarleistung je EW", short: "Solar" },
  { id: "industry", code: "IND", name: "Industrieanteil", short: "Industrie" },
  { id: "jobs", code: "JOB", name: "Arbeitsplätze je EW", short: "Jobs" },
  { id: "growth", code: "FLX", name: "Wachstum seit 2022", short: "Wachstum" },
  { id: "vote_gruene", code: "GRN", name: "Grüne Zweitstimmen", short: "Grüne" },
];
const SIGNALS = [
  { id: "transit", label: "S- & U-Bahn", hint: "VVS-Liniennetz, 25 Linien", on: true },
  { id: "flow", label: "Transitströme", hint: "Pendler", on: true },
  { id: "lbl", label: "Kolonie-Kennungen", hint: "Namen", on: true },
  { id: "wonders", label: "Wunder", hint: "Bauwerke, Museen, Natur", on: true },
  { id: "champions", label: "Weltmarktführer", hint: "Weltmarktführer-Index, 42 Firmen", on: true },
  { id: "research", label: "Forschung", hint: "Fraunhofer, MPI, DLR, Industrie-F&E", on: true },
  { id: "resources", label: "Ressourcen", hint: "Kraftwerke, Wein, Quellen", on: false },
  { id: "transport", label: "Verkehr", hint: "Bahn, Autobahn, Flughafen", on: false },
  { id: "startups", label: "Gründerorte", hint: "Inkubatoren, Coworking", on: false },
  { id: "military", label: "Militär", hint: "Kasernen, US-Kommandos", on: false },
];
const WONDER_COLOR = { landmark: "#ffd37a", museum: "#d3a6ff", leisure: "#9fe08a", natural: "#b9e3c6", science: "#7fc8ff", company: "#ffb070" };
const PARTIES = [["vote_cdu", "CDU", "#7fb2ff"], ["vote_afd", "AfD", "#3ec7ff"], ["vote_gruene", "Grüne", "#7cf08f"], ["vote_spd", "SPD", "#ff5a66"], ["vote_fdp", "FDP", "#ffe066"], ["vote_linke", "Linke", "#ff6fc8"]];
const RAMP = ["#071426", "#0c3157", "#11658a", "#1fb3c4", "#7ff6ff", "#fff3c4", "#ffb020"];
const DIV = ["#ff3b4a", "#7a1a2a", "#0c1a2a", "#11658a", "#3ef0ff"];
const clamp = v => Math.max(0, Math.min(1, v));
const hexToRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
const RAMPRGB = RAMP.map(hexToRgb), DIVRGB = DIV.map(hexToRgb);
const rampAt = (stops, t) => { t = clamp(t) * (stops.length - 1); const i = Math.min(stops.length - 2, Math.floor(t)), f = t - i, a = stops[i], b = stops[i + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; };
const rgb = (c, k = 1, a = 1) => `rgba(${c[0] * k | 0},${c[1] * k | 0},${c[2] * k | 0},${a})`;
const norm = s => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const PY = (y, h) => y * T - h;
const SEARCH_ICON = `<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M13 13l4.5 4.5" stroke="currentColor" stroke-width="2"/></svg>`;

function makeGrid(g) {
  const r = g.radius, Wd = SQ3 * r, n = g.cols * g.rows, cx = new Float32Array(n), cy = new Float32Array(n);
  for (let i = 0; i < n; i++) { const row = (i / g.cols) | 0, col = i % g.cols; cx[i] = Wd * (col + .5 * (row & 1)) + Wd / 2; cy[i] = 1.5 * r * row + r; }
  const corners = []; for (let k = 0; k < 6; k++) { const a = Math.PI / 180 * (60 * k - 90); corners.push([Math.cos(a) * r, Math.sin(a) * r]); }
  function neighbor(i, k) {
    const row = (i / g.cols) | 0, col = i % g.cols, odd = row & 1;
    const d = odd ? [[1, -1], [1, 0], [1, 1], [0, 1], [-1, 0], [0, -1]][k] : [[0, -1], [1, 0], [0, 1], [-1, 1], [-1, 0], [-1, -1]][k];
    const cc = col + d[0], rr = row + d[1];
    return cc < 0 || rr < 0 || cc >= g.cols || rr >= g.rows ? -1 : rr * g.cols + cc;
  }
  function cellAt(x, y) {
    x -= Wd / 2; y -= r;
    const q = (SQ3 / 3 * x - y / 3) / r, s = (2 / 3 * y) / r;
    let rx = Math.round(q), rz = Math.round(s), ry = Math.round(-q - s);
    const dx = Math.abs(rx - q), dy = Math.abs(ry - (-q - s)), dz = Math.abs(rz - s);
    if (dx > dy && dx > dz) rx = -ry - rz; else if (dy <= dz) rz = -rx - ry;
    const row = rz, col = rx + (rz - (rz & 1)) / 2;
    return row < 0 || row >= g.rows || col < 0 || col >= g.cols ? -1 : row * g.cols + col;
  }
  return { n, cx, cy, corners, neighbor, cellAt };
}

const TEMPLATE = `
<canvas class="sf-map" aria-label="Holografische Karte der Region Stuttgart, 179 Gemeinden als Hex-Gelände"></canvas>
<div class="sf-fx"></div>
<header class="sf-top sf-hud">
  <div class="sf-switch-slot"></div>
  <div class="sf-strip">
    <button type="button" class="id" data-open="region" title="Regionsdossier öffnen"><b>SEKTOR 0711</b><span>REGION STUTTGART · 6 SEKTOREN</span></button>
    <button type="button" class="res" data-y="pop" title="Ertragsbericht Einwohner"><span class="lbl">Population</span><span class="v" data-r="pop">–</span></button>
    <button type="button" class="res amber" data-scan="tradetax" title="Scan: Gewerbesteuer je Einwohner"><span class="lbl">Credits · Gewerbesteuer</span><span class="v" data-r="crd">–</span></button>
    <button type="button" class="res" data-scan="solarpower" title="Scan: Solarleistung je Einwohner"><span class="lbl">Energie · Solar</span><span class="v" data-r="nrg">–</span></button>
    <button type="button" class="res" data-y="prod" title="Ertragsbericht Produktion"><span class="lbl">Fabrikation · Industriejobs</span><span class="v" data-r="ind">–</span></button>
    <button type="button" class="res" data-y="sci" title="Ertragsbericht Wissenschaft"><span class="lbl">Forschung · Studierende</span><span class="v" data-r="sci">–</span></button>
    <button type="button" class="res" data-y="gold" title="Ertragsbericht BIP"><span class="lbl">Output · BIP</span><span class="v" data-r="gdp">–</span></button>
    <button type="button" class="res" data-y="cul" title="Ertragsbericht Kultur"><span class="lbl">Besucher · Übernachtungen</span><span class="v" data-r="cul">–</span></button>
    <div class="res clock"><span class="lbl">Sternzeit</span><span class="v" data-r="time">–</span></div>
  </div>
  <nav class="sf-tools">
    <button type="button" data-tool="search" title="Suche (Taste /)">${SEARCH_ICON}<span>Suche</span></button>
    <button type="button" data-tool="advisors" title="Berater">${icon("hall")}<span>Berater</span></button>
    <button type="button" data-tool="share" title="Ansicht teilen">${icon("share")}<span>Teilen</span></button>
    <button type="button" data-tool="help" title="Hilfe">${icon("help")}<span>Hilfe</span></button>
    <button type="button" data-tool="sources" title="Quellen und Methodik">${icon("book")}<span>Quellen</span></button>
  </nav>
</header>
<aside class="sf-scan sf-hud sf-cut" aria-label="Scan-Modi">
  <h2>Scan-Modus</h2>
  <div class="modes" role="group" aria-label="Scan-Modus wählen"></div>
  <button type="button" class="sf-all">Alle Scans <span></span></button>
  <div class="sf-legend"></div>
  <h2 class="sig-h">Signaturen</h2>
  <div class="toggles"></div>
</aside>
<div class="sf-catalog sf-hud sf-cut" hidden role="dialog" aria-label="Alle Scans"></div>
<aside class="sf-dossier sf-hud sf-cut" aria-live="polite" hidden></aside>
<div class="sf-search sf-hud sf-cut" hidden role="dialog" aria-label="Suche">
  <label>${SEARCH_ICON}<input type="search" placeholder="Kolonie, Sektor oder Wunder suchen" autocomplete="off" spellcheck="false"></label>
  <ul role="listbox"></ul>
</div>
<div class="sf-tip" hidden></div>
<div class="sf-hint" hidden>KLICK AUF EINE KOLONIE ÖFFNET IHR DOSSIER</div>
<footer class="sf-status sf-hud">
  <span class="probe">SONDE · bereit</span>
  <div class="ticker"><span></span></div>
</footer>`;

export class SciFi {
  constructor(root, data, hooks = {}) {
    Object.assign(this, { root, hooks });
    this.W = data.world; this.cities = data.cities; this.R = data.region; this.kreise = data.kreise || [];
    this.d = data;
    this.routes = data.commuters?.routes || [];
    this.lensData = data.lenses;
    this.L = data.lenses?.lenses || [];
    this.byLens = new Map(this.L.map(l => [l.id, l]));
    this.quick = QUICK.filter(m => m.id === "topo" || this.byLens.has(m.id));
    this.extra = null;
    this.mode = "topo"; this.lens = null;
    this.cam = { x: 0, y: 0, z: 0.2 };
    this.off = { c: document.createElement("canvas"), r: null, k: 0, dirty: true };
    this.sel = null; this.selKind = null; this.hover = -1; this.hoverSite = null; this.anim = null; this.fly = null;
    this.active = false; this.raf = 0; this.lastRender = 0; this.built = false;
    this.sig = Object.fromEntries(SIGNALS.map(s => [s.id, s.on]));
    this.transit = data.transit ? new Transit(data.transit) : null;
    // Auswahl und Linse kommen aus dem gemeinsamen Store (Adresszeile, Civ-Ansicht)
    hooks.store?.subscribe((st, { changed, meta }) => {
      if (!this.active || meta.source === "scifi") return;
      if (changed.has("lens")) this.setMode(st.lens || "topo");
      if (changed.has("sel")) this.applySel(st.sel);
    });
  }

  q(s) { return this.root.querySelector(s); }

  build() {
    this.root.innerHTML = TEMPLATE;
    this.cvs = this.q(".sf-map"); this.ctx = this.cvs.getContext("2d");
    this.grid = makeGrid(this.W.grid);
    this.cityById = new Map(this.cities.map(c => [c.id, c]));
    this.citiesByPop = [...this.cities].sort((a, b) => b.population - a.population);
    this.H = this.heightsFor("topo");
    this.buildSites();
    this.hudTop(); this.buildModes(); this.buildToggles(); this.setLegend(); this.ticker();
    this.bindInput(); this.bindUi();
    this.built = true;
  }

  // ── Öffentliche Schnittstelle ──────────────────────
  get switchSlot() { if (!this.built) this.build(); return this.q(".sf-switch-slot"); }
  async show({ camera } = {}) {
    const st = this.hooks.store?.get() ?? {}, lensId = st.lens;
    if (!this.built) this.build();
    this.root.hidden = false; this.active = true;
    this.resize();
    if (camera) { this.cam.x = camera.x; this.cam.y = camera.y * T; this.cam.z = Math.max(.08, Math.min(3, camera.z)); }
    else this.fit();
    this.off.dirty = true;
    this.clock = setInterval(() => this.tick(), 1000); this.tick();
    if (!this.raf) this.raf = requestAnimationFrame(t => this.frame(t));
    this.applySel(st.sel);
    if ((lensId || "topo") !== this.mode) await this.setMode(lensId || "topo", false);
    if (!st.sel && !this.hinted) { this.hinted = true; const h = this.q(".sf-hint"); h.hidden = false; setTimeout(() => { h.hidden = true; }, 6000); }
  }
  hide() {
    this.active = false; this.root.hidden = true; this.closeSearch(); this.hideTip();
    cancelAnimationFrame(this.raf); this.raf = 0; clearInterval(this.clock);
    return { camera: { x: this.cam.x, y: this.cam.y / T, z: this.cam.z } };
  }
  onResize() { if (!this.active) return; this.resize(); this.off.dirty = true; }
  // Auswahl aus dem Store anzeigen (ohne Rückmeldung an den Store)
  applySel(sel) {
    if (!this.built) return;
    const site = sel?.kind === "wonder" ? this.sites.find(s => s.kind === "wonder" && s.ref.id === sel.id) : null;
    if (sel?.kind === "city" && this.cityById.get(sel.id)) this.showDossier(this.cityById.get(sel.id), false);
    else if (sel?.kind === "kreis" && this.kreise[sel.id]) this.showSector(sel.id);
    else if (sel?.kind === "region") this.showRegion();
    else if (site) this.showSite(site);
    else this.closeDossier();
  }
  focusCity(c) { this.flyTo(c.x, PY(c.y, this.H[c.cell] || 0), Math.max(this.cam.z, 1.1)); this.showDossier(c); }

  // ── Linsen ─────────────────────────────────────────
  async ensure(l) {
    if (!l || l.values || !l.file) return true;
    try { l.values = await fetch(`data/${l.file}`).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }); return true; }
    catch (e) { console.error(`Linse ${l.id} konnte nicht geladen werden`, e); return false; }
  }
  val(l, i) {
    if (l.level === "hex") return this.W.owner[i] >= 0 ? l.values[i] : null;
    const g = this.W.gem[i]; return g >= 0 ? l.values[g] : null;
  }
  isDiv(l) { return l && l.center != null; }
  lensNorm(l, v) {
    if (v == null || isNaN(v)) return null;
    const [a, b] = l.domain;
    if (l.format === "cat") return v / Math.max(1, l.categories.length - 1);
    if (l.scale === "log") return v <= 0 ? 0 : clamp((Math.log(Math.max(v, a)) - Math.log(a)) / (Math.log(b) - Math.log(a)));
    return clamp((v - a) / (b - a || 1));
  }
  fmt(l, v) { return v == null ? "keine Daten" : formatValue(l, v); }
  heightsFor(m) {
    const W = this.W, h = new Float32Array(this.grid.n), owner = W.owner;
    const l = m === "topo" ? null : this.byLens.get(m), div = this.isDiv(l), cat = l?.format === "cat";
    for (let i = 0; i < this.grid.n; i++) {
      if (owner[i] < 0) { h[i] = 0; continue; }
      const base = Math.max(0, (W.elev[i] - 180) * (m === "topo" ? .075 : .018));
      if (!l) { h[i] = W.base[i] === 0 ? 1 : base + 1; continue; }
      const v = this.val(l, i);
      if (cat) { h[i] = v == null ? base + 1 : base + 16; continue; }
      const t = this.lensNorm(l, v);
      h[i] = t == null ? base + 1 : base + 3 + (div ? Math.abs(t - .5) * 2 : t) * 74;
    }
    return h;
  }
  topColor(i) {
    const W = this.W;
    if (this.mode === "topo") {
      if (W.base[i] === 0) return [10, 60, 90];
      const e = clamp((W.elev[i] - 200) / 620);
      let c = rampAt([[6, 30, 44], [10, 62, 74], [18, 112, 120], [60, 190, 196], [170, 245, 250]], e);
      if (W.feat[i] === 1) c = [c[0] * .7, c[1] * .9, c[2] * .75];
      const b = (W.pct.built[i] || 0) / 100;
      if (b > .15) { const k = Math.min(.75, b); c = [c[0] + (255 - c[0]) * k * .8, c[1] + (176 - c[1]) * k * .6, c[2] + (32 - c[2]) * k * .4]; }
      return c;
    }
    const l = this.lens, v = this.val(l, i);
    if (v == null) return [30, 40, 50];
    if (l.format === "cat") return hexToRgb(l.ramp[v] || "#445566");
    const t = this.lensNorm(l, v);
    return this.isDiv(l) ? rampAt(DIVRGB, t) : rampAt(RAMPRGB, t);
  }

  // ── Signaturen ─────────────────────────────────────
  buildSites() {
    const d = this.d, out = [], cellOf = (x, y) => this.grid.cellAt(x, y);
    for (const w of d.wonders?.wonders || []) out.push({ layer: "wonders", kind: "wonder", ref: w, name: w.name, sub: w.kind_label, x: w.x, y: w.y, cell: w.cell ?? cellOf(w.x, w.y), color: WONDER_COLOR[w.kind] || "#ffd37a", city: w.city });
    const rt = new Map((d.resources?.types || []).map(t => [t.id, t]));
    for (const r of d.resources?.items || []) { const t = rt.get(r.type); out.push({ layer: "resources", kind: "resource", ref: r, type: t, name: r.name || t?.name, sub: t?.name, x: r.x, y: r.y, cell: cellOf(r.x, r.y), color: t?.color || "#7fd3d6", city: r.city }); }
    const wonders = d.wonders?.wonders || [], wIds = new Set(wonders.map(w => w.id));
    const token = s => s.toLowerCase().split(/[\s,.()]+/).filter(t => t.length >= 4 && !["group", "holding", "gmbh"].includes(t));
    this.wmfOf = new Map();
    for (const c of d.research?.champions || []) {
      const w = wonders.find(w => w.kind === "company" && token(c.name).some(t => w.name.toLowerCase().includes(t)));
      if (w) { this.wmfOf.set(w.id, c); continue; }
      out.push({ layer: "champions", kind: "champion", ref: c, name: c.name, sub: `Weltmarktführer · ${c.branche}`, x: c.x, y: c.y, cell: cellOf(c.x, c.y), color: "#ffcf4a", city: c.city });
    }
    for (const i of d.research?.institutes || []) if (!wIds.has(i.id)) out.push({ layer: "research", kind: "institute", ref: i, name: i.short, sub: d.research.kinds?.[i.kind] || "Forschung", x: i.x, y: i.y, cell: cellOf(i.x, i.y), color: "#7fc8ff", city: i.city });
    for (const s of d.startups?.items || []) out.push({ layer: "startups", kind: "startup", ref: s, name: s.name, sub: d.startups.kinds?.[s.kind] || "Gründerort", x: s.x, y: s.y, cell: cellOf(s.x, s.y), color: "#9fe08a", city: s.city });
    for (const m of d.military?.sites || []) out.push({ layer: "military", kind: "military", ref: m, name: m.name, sub: m.us ? "US-Streitkräfte" : (m.operator || "Militär"), x: m.x, y: m.y, cell: cellOf(m.x, m.y), color: "#ff3b4a", city: m.city });
    for (const a of d.infrastructure?.airports || []) out.push({ layer: "transport", kind: "airport", ref: a, name: a.name, sub: "Flughafen", x: a.x, y: a.y, cell: cellOf(a.x, a.y), color: "#ffffff", city: a.city, big: true });
    for (const p of d.infrastructure?.ports || []) out.push({ layer: "transport", kind: "port", ref: p, name: p.name, sub: p.type || "Hafen", x: p.x, y: p.y, cell: cellOf(p.x, p.y), color: "#ffffff", city: p.city, big: true });
    this.sites = out;
  }
  siteBase(s) { return [s.x, PY(s.y, s.cell >= 0 ? this.H[s.cell] : 0)]; }
  visibleSites() { return this.sites.filter(s => this.sig[s.layer]); }

  // ── Projektion ─────────────────────────────────────
  worldBounds() { return [-60, -110, this.W.width + 60, this.W.height * T + 60]; }
  toScreen(px, py) { const c = this.cam; return [(px - c.x) * c.z + this.vw / 2, (py - c.y) * c.z + this.vh / 2]; }
  toProj(sx, sy) { const c = this.cam; return [(sx - this.vw / 2) / c.z + c.x, (sy - this.vh / 2) / c.z + c.y]; }
  pick(sx, sy) {
    const [px, py] = this.toProj(sx, sy); let h = 0, c = -1;
    for (let k = 0; k < 4; k++) { c = this.grid.cellAt(px, (py + h) / T); if (c < 0) return -1; h = this.H[c]; }
    return c;
  }
  flyTo(x, y, z) {
    const wide = this.vw > 860 && !this.q(".sf-dossier").hidden;
    const tx = x + (wide ? 150 / z : 0), ty = y + (this.vw <= 860 ? -this.vh * .12 / z : 0);
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) { Object.assign(this.cam, { x: tx, y: ty, z }); return; }
    this.fly = { from: [this.cam.x, this.cam.y, Math.log(this.cam.z)], to: [tx, ty, Math.log(z)], t0: performance.now() };
  }

  // ── Gelände in Offscreen-Puffer ────────────────────
  renderTerrain() {
    const W = this.W, grid = this.grid, H = this.H, cam = this.cam;
    const [bx0, by0, bx1, by1] = this.worldBounds();
    const [ax, ay] = this.toProj(0, 0), [bx, by] = this.toProj(this.vw, this.vh);
    const mx = (bx - ax) * .4, my = (by - ay) * .4;
    const r = [Math.max(bx0, ax - mx), Math.max(by0, ay - my), Math.min(bx1, bx + mx), Math.min(by1, by + my)];
    let k = cam.z * this.dpr; k = Math.min(k, 4096 / (r[2] - r[0]), 4096 / (r[3] - r[1]));
    const c = this.off.c; c.width = Math.max(1, Math.ceil((r[2] - r[0]) * k)); c.height = Math.max(1, Math.ceil((r[3] - r[1]) * k));
    const g = c.getContext("2d");
    g.setTransform(k, 0, 0, k, -r[0] * k, -r[1] * k);
    g.fillStyle = "#04070c"; g.fillRect(r[0], r[1], r[2] - r[0], r[3] - r[1]);
    const Cn = grid.corners, owner = W.owner, lw = 1 / k;
    g.beginPath();
    for (let i = 0; i < grid.n; i++) {
      if (owner[i] >= 0) continue;
      const x = grid.cx[i], y = grid.cy[i] * T;
      if (x < r[0] - 30 || x > r[2] + 30 || y < r[1] - 30 || y > r[3] + 30) continue;
      g.moveTo(x + Cn[0][0], y + Cn[0][1] * T); for (let q = 1; q < 6; q++) g.lineTo(x + Cn[q][0], y + Cn[q][1] * T); g.closePath();
    }
    g.strokeStyle = "rgba(62,240,255,.07)"; g.lineWidth = Math.max(lw, .8); g.stroke();
    g.lineJoin = "round";
    for (let i = 0; i < grid.n; i++) {
      if (owner[i] < 0) continue;
      const x = grid.cx[i], yy = grid.cy[i] * T, h = H[i];
      if (x < r[0] - 30 || x > r[2] + 30 || yy - h > r[3] + 30 || yy < r[1] - 30) continue;
      const col = this.topColor(i);
      if (h > 1.2) {
        for (const [a, b, s] of [[2, 3, .55], [3, 4, .38]]) {
          g.beginPath();
          g.moveTo(x + Cn[a][0], yy + Cn[a][1] * T - h); g.lineTo(x + Cn[b][0], yy + Cn[b][1] * T - h);
          g.lineTo(x + Cn[b][0], yy + Cn[b][1] * T); g.lineTo(x + Cn[a][0], yy + Cn[a][1] * T); g.closePath();
          g.fillStyle = rgb(col, s); g.fill();
        }
      }
      g.beginPath();
      g.moveTo(x + Cn[0][0], yy + Cn[0][1] * T - h); for (let q = 1; q < 6; q++) g.lineTo(x + Cn[q][0], yy + Cn[q][1] * T - h); g.closePath();
      g.fillStyle = rgb(col); g.fill();
      g.strokeStyle = "rgba(62,240,255,.22)"; g.lineWidth = Math.max(lw, .6); g.stroke();
    }
    if (this.mode === "topo") {
      g.fillStyle = "rgba(255,214,120,.9)";
      for (let i = 0; i < grid.n; i++) {
        if (owner[i] < 0) continue; const b = W.pct.built[i] || 0; if (b < 12) continue;
        const n = Math.round(b / 9); let s = i * 9301 + 49297;
        for (let j = 0; j < n; j++) {
          s = (s * 9301 + 49297) % 233280; const u = s / 233280 - .5; s = (s * 9301 + 49297) % 233280; const v = s / 233280 - .5;
          g.fillRect(grid.cx[i] + u * 34, grid.cy[i] * T + v * 26 * T - H[i], 1.6, 1.6);
        }
      }
    }
    const hAt = (x, y) => { const c = grid.cellAt(x, y); return c < 0 ? 0 : H[c]; };
    const line = p => { g.beginPath(); for (let j = 0; j < p.length; j += 2) g[j ? "lineTo" : "moveTo"](p[j], PY(p[j + 1], hAt(p[j], p[j + 1]))); };
    g.fillStyle = "rgba(62,240,255,.35)";
    for (const lk of W.lakes || []) { line(lk.p); g.closePath(); g.fill(); }
    for (const pass of [[3.2, .12], [1, .85]]) {
      for (const rv of W.rivers || []) {
        if (rv.k < 2 && cam.z < .35) continue;
        line(rv.p);
        g.strokeStyle = `rgba(62,240,255,${pass[1] * (rv.k === 3 ? 1 : rv.k === 2 ? .8 : .5)})`;
        g.lineWidth = pass[0] * (rv.k === 3 ? 1.6 : rv.k === 2 ? 1 : .6) * Math.max(1, .5 / cam.z);
        g.stroke();
      }
    }
    if (this.sig.transport && this.d.infrastructure) {
      const inf = this.d.infrastructure, s = Math.max(1, .5 / cam.z);
      g.setLineDash([]);
      for (const rd of inf.roads) {
        if (rd.c < 2 && cam.z < .6) continue;
        line(rd.p); g.strokeStyle = rd.c === 3 ? "rgba(255,176,32,.8)" : rd.c === 2 ? "rgba(255,176,32,.45)" : "rgba(255,176,32,.25)";
        g.lineWidth = (rd.c === 3 ? 1.6 : rd.c === 2 ? 1 : .6) * s; g.stroke();
      }
      for (const rl of inf.rail) {
        line(rl.p); g.strokeStyle = rl.k === "stadtbahn" ? "rgba(255,120,220,.6)" : "rgba(230,200,255,.85)";
        g.lineWidth = (rl.k === "main" ? 1.3 : .8) * s; g.setLineDash(rl.k === "stadtbahn" ? [3 * s, 2 * s] : []); g.stroke();
      }
      g.setLineDash([]);
    }
    for (const pass of [[6, "rgba(255,176,32,.12)", "rgba(62,240,255,.18)"], [1.4, "rgba(255,176,32,.85)", "rgba(62,240,255,.95)"]]) {
      for (const outer of [false, true]) {
        g.beginPath();
        for (let i = 0; i < grid.n; i++) {
          if (owner[i] < 0) continue;
          for (let q = 0; q < 6; q++) {
            const j = grid.neighbor(i, q), oj = j < 0 ? -1 : owner[j];
            if (oj === owner[i] || (oj < 0) !== outer) continue;
            if (!outer && j < i) continue;
            const x = grid.cx[i], yy = grid.cy[i] * T, h = Math.max(H[i], oj >= 0 ? H[j] : 0);
            g.moveTo(x + Cn[q][0], yy + Cn[q][1] * T - h); g.lineTo(x + Cn[(q + 1) % 6][0], yy + Cn[(q + 1) % 6][1] * T - h);
          }
        }
        g.strokeStyle = outer ? pass[2] : pass[1]; g.lineWidth = pass[0] * Math.max(1, .45 / cam.z); g.stroke();
      }
    }
    this.off.r = r; this.off.k = k; this.off.dirty = false;
  }

  // ── Bildaufbau ─────────────────────────────────────
  needTerrain() {
    const off = this.off;
    if (off.dirty || !off.r) return true;
    const ratio = this.cam.z * this.dpr / off.k; if (ratio < .8 || ratio > 1.3) return true;
    const [ax, ay] = this.toProj(0, 0), [bx, by] = this.toProj(this.vw, this.vh), [bx0, by0, bx1, by1] = this.worldBounds(), r = off.r;
    return (ax < r[0] && r[0] > bx0) || (ay < r[1] && r[1] > by0) || (bx > r[2] && r[2] < bx1) || (by > r[3] && r[3] < by1);
  }
  beaconBase(c) { return [c.x, PY(c.y, this.H[c.cell] || 0)]; }
  frame(t) {
    this.raf = 0;
    if (!this.active) return;
    const { grid, ctx, W } = this;
    if (this.fly) {
      const f = Math.min(1, (t - this.fly.t0) / 650), e = f < .5 ? 4 * f * f * f : 1 - Math.pow(-2 * f + 2, 3) / 2, a = this.fly;
      this.cam.x = a.from[0] + (a.to[0] - a.from[0]) * e; this.cam.y = a.from[1] + (a.to[1] - a.from[1]) * e; this.cam.z = Math.exp(a.from[2] + (a.to[2] - a.from[2]) * e);
      if (f >= 1) this.fly = null;
    }
    if (this.anim) {
      const f = Math.min(1, (t - this.anim.t0) / 700), e = f < .5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
      for (let i = 0; i < grid.n; i++) this.H[i] = this.Hfrom[i] + (this.Htarget[i] - this.Hfrom[i]) * e;
      this.off.dirty = true; if (f >= 1) this.anim = null;
    }
    if (this.needTerrain() && (this.anim || !this.off.r || t - this.lastRender > 90 || this.off.dirty)) { this.renderTerrain(); this.lastRender = t; }
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = "#04070c"; ctx.fillRect(0, 0, this.vw, this.vh);
    this.drawStars();
    const r = this.off.r, [sx, sy] = this.toScreen(r[0], r[1]);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.off.c, sx, sy, (r[2] - r[0]) * this.cam.z, (r[3] - r[1]) * this.cam.z);
    const outline = (i, color) => {
      ctx.beginPath(); const Cn = grid.corners, x = grid.cx[i], yy = grid.cy[i] * T, h = this.H[i];
      for (let q = 0; q < 6; q++) { const [a, b] = this.toScreen(x + Cn[q][0], yy + Cn[q][1] * T - h); ctx[q ? "lineTo" : "moveTo"](a, b); }
      ctx.closePath(); ctx.strokeStyle = color; ctx.lineWidth = 2; ctx.shadowColor = color; ctx.shadowBlur = 10; ctx.stroke(); ctx.shadowBlur = 0;
    };
    if (this.hover >= 0 && W.owner[this.hover] >= 0 && !this.hoverSite) outline(this.hover, "#ffb020");
    if (this.sig.transit && this.transit) {
      const sel = this.selKind === "stop" ? new Set(this.transit.linesOf(this.sel).map(l => l.ref)) : null;
      this.transit.draw(ctx, this.transitProj(), { z: this.cam.z, style: "scifi", view: [this.vw, this.vh], labels: this.sig.lbl, focus: sel });
    }
    if (this.sig.flow) this.drawFlows(t);
    this.drawSites(t);
    this.drawBeacons(t);
    this.raf = requestAnimationFrame(tt => this.frame(tt));
  }
  drawStars() {
    if (!this.stars) { this.stars = []; let s = 7; for (let i = 0; i < 260; i++) { s = (s * 16807) % 2147483647; const a = s / 2147483647; s = (s * 16807) % 2147483647; const b = s / 2147483647; s = (s * 16807) % 2147483647; this.stars.push([a, b, s / 2147483647]); } }
    const ctx = this.ctx;
    for (const [a, b, c] of this.stars) { ctx.fillStyle = `rgba(160,230,255,${.08 + c * .25})`; ctx.fillRect(a * this.vw, b * this.vh, c > .9 ? 1.5 : 1, c > .9 ? 1.5 : 1); }
  }
  drawFlows(t) {
    const ctx = this.ctx, sel = this.selKind === "city" ? this.sel : null;
    const arc = (p0, p1, c, u) => { const v = 1 - u; return [v * v * p0[0] + 2 * v * u * c[0] + u * u * p1[0], v * v * p0[1] + 2 * v * u * c[1] + u * u * p1[1]]; };
    ctx.lineCap = "round";
    for (const rt of this.routes) {
      const a = this.cityById.get(rt.from), b = this.cityById.get(rt.to); if (!a || !b) continue;
      const p0 = this.toScreen(...this.beaconBase(a)), p1 = this.toScreen(...this.beaconBase(b));
      const d = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), c = [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2 - d * .38];
      const focus = sel && (sel.id === rt.from || sel.id === rt.to);
      ctx.beginPath(); ctx.moveTo(...p0); ctx.quadraticCurveTo(c[0], c[1], p1[0], p1[1]);
      ctx.strokeStyle = focus ? "rgba(255,176,32,.55)" : sel ? "rgba(255,176,32,.06)" : "rgba(255,176,32,.16)";
      ctx.lineWidth = .6 + Math.sqrt(rt.n / 1000) * .8; ctx.stroke();
      const n = Math.max(1, Math.round(rt.n / 1400)), sp = 3200 + (rt.n % 997);
      for (let j = 0; j < n; j++) {
        const u = ((t / sp) + j / n + (rt.n % 101) / 101) % 1;
        for (let s = 0; s < 4; s++) {
          const uu = u - s * .012; if (uu < 0) continue;
          const [x, y] = arc(p0, p1, c, uu);
          ctx.fillStyle = `rgba(255,${200 - s * 25},${80 - s * 15},${(focus || !sel ? .95 : .2) * (1 - s * .24)})`;
          ctx.fillRect(x - 1.3, y - 1.3, 2.6 - s * .4, 2.6 - s * .4);
        }
      }
    }
  }
  siteSize(s) { const f = Math.max(.65, Math.min(1.6, .55 + this.cam.z * .55)); return (s.big || s.layer === "wonders" ? 36 : s.layer === "champions" ? (s.ref.employees > 10000 ? 34 : 30) : s.layer === "resources" ? 26 : 30) * f; }
  drawSites(t) {
    const ctx = this.ctx, z = this.cam.z, placed = [];
    const list = this.visibleSites().filter(s => s.layer !== "resources" || s.big || z >= .3);
    for (const s of list) s._xy = this.toScreen(...this.siteBase(s));
    list.sort((a, b) => a._xy[1] - b._xy[1]);
    this.siteHits = [];
    for (const s of list) {
      const [x, y] = s._xy, size = this.siteSize(s);
      if (x < -size || x > this.vw + size || y < -size || y > this.vh + size * 2) continue;
      const on = this.hoverSite === s || this.sel === s;
      if (!on && placed.some(p => Math.abs(p[0] - x) < (p[2] + size) * .32 && Math.abs(p[1] - y) < (p[2] + size) * .25)) continue;
      placed.push([x, y, size]);
      const pulse = .5 + .5 * Math.sin(t / 700 + s.x);
      ctx.beginPath(); ctx.ellipse(x, y, size * .42, size * .42 * T * .5, 0, 0, Math.PI * 2);
      ctx.strokeStyle = s.color; ctx.globalAlpha = on ? .9 : .35 + pulse * .25; ctx.lineWidth = on ? 1.6 : 1; ctx.stroke(); ctx.globalAlpha = 1;
      const img = sprite(motifOf(s.kind, s.ref), "scifi", on ? size * 1.15 : size, s.color, s.ref);
      ctx.globalAlpha = on ? 1 : .92; drawSprite(ctx, img, x, y); ctx.globalAlpha = 1;
      this.siteHits.push({ x, y: y - size * .4, r: size * .42, s });
    }
  }
  drawBeacons(t) {
    const ctx = this.ctx, cam = this.cam, sel = this.selKind === "city" ? this.sel : null;
    const placed = [], maxL = Math.round(Math.min(80, 10 + cam.z * 45));
    ctx.font = "600 11px 'Chakra Petch', sans-serif"; ctx.textBaseline = "alphabetic";
    const order = sel ? [sel, ...this.citiesByPop.filter(c => c !== sel)] : this.citiesByPop;
    for (const c of order) {
      const [x, y] = this.toScreen(...this.beaconBase(c));
      if (x < -50 || x > this.vw + 50 || y < -50 || y > this.vh + 50) continue;
      const big = c.population, len = 8 + Math.log10(big / 400) * 13 * Math.min(1.6, .7 + cam.z), isSel = sel === c;
      const pulse = .5 + .5 * Math.sin(t / 600 + c.x);
      ctx.strokeStyle = isSel ? "#ffb020" : c.capital ? "rgba(255,59,74,.95)" : "rgba(62,240,255,.85)";
      ctx.lineWidth = isSel ? 2 : 1.2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - len); ctx.stroke();
      const rr = 4 + Math.sqrt(big) / 70 * cam.z * 4 + pulse * 2;
      ctx.beginPath(); ctx.ellipse(x, y, rr, rr * T, 0, 0, Math.PI * 2); ctx.globalAlpha = .5; ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = ctx.strokeStyle; ctx.fillRect(x - 2, y - len - 2, 4, 4);
      if (!this.sig.lbl && !isSel) continue;
      if (placed.length >= maxL && !isSel) continue;
      const name = c.name.toUpperCase(), pop = N0(c.population);
      const w = Math.max(ctx.measureText(name).width, pop.length * 6.2) + 10, bx = x + 5, by = y - len - 22, box = [bx - 6, by - 6, bx + w + 6, by + 30];
      if (!isSel && placed.some(p => box[0] < p[2] && box[2] > p[0] && box[1] < p[3] && box[3] > p[1])) continue;
      placed.push(box);
      ctx.fillStyle = "rgba(4,10,18,.78)"; ctx.fillRect(bx, by, w, 24);
      ctx.fillStyle = isSel ? "#ffb020" : c.capital ? "#ff3b4a" : "#3ef0ff"; ctx.fillRect(bx, by, 2, 24);
      ctx.fillStyle = isSel ? "#ffb020" : "#d8f6fa"; ctx.font = "600 11px 'Chakra Petch', sans-serif"; ctx.fillText(name, bx + 6, by + 10);
      ctx.fillStyle = "#6f97a0"; ctx.font = "10px 'JetBrains Mono', monospace"; ctx.fillText(pop, bx + 6, by + 21);
      ctx.font = "600 11px 'Chakra Petch', sans-serif";
    }
  }

  // ── Oberfläche ─────────────────────────────────────
  resize() {
    this.dpr = Math.min(2, devicePixelRatio || 1); this.vw = innerWidth; this.vh = innerHeight;
    this.cvs.width = this.vw * this.dpr; this.cvs.height = this.vh * this.dpr;
  }
  fit() {
    const W = this.W, vw = this.vw, vh = this.vh, cam = this.cam;
    const [x0, y0, x1, y1] = [W.width * .14, W.height * T * .12, W.width * .9, W.height * T * .95];
    if (vw <= 860) {
      const top = 66 + vh * .3 + 10, bot = vh - 150;
      cam.z = Math.min(vw / (x1 - x0), (bot - top) / (y1 - y0)) * .98;
      cam.x = (x0 + x1) / 2; cam.y = (y0 + y1) / 2 - ((top + bot) / 2 - vh / 2) / cam.z;
      return;
    }
    cam.z = Math.min((vw - 560) / (x1 - x0), (vh - 120) / (y1 - y0)) * .98;
    cam.x = (x0 + x1) / 2 - 20 / cam.z; cam.y = (y0 + y1) / 2 - 10 / cam.z;
  }
  tick() {
    const d = new Date(), el = this.q('[data-r="time"]');
    if (el) el.textContent = `${d.getFullYear()}.${String(Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 864e5)).padStart(3, "0")} · ${d.toLocaleTimeString("de-DE")}`;
  }
  hudTop() {
    const R = this.R, set = (k, h) => { const el = this.q(`[data-r="${k}"]`); el.innerHTML = h ?? ""; el.closest(".res").hidden = h == null; };
    set("pop", N0(R.population));
    set("crd", R.trade_tax != null ? `${N2(R.trade_tax / 1e9)} <small>Mrd. €</small>` : null);
    set("nrg", R.energy?.solar_kw != null ? `${N2(R.energy.solar_kw / 1e6)} <small>GW</small>` : null);
    set("ind", R.prod_jobs != null ? N0(R.prod_jobs) : null);
    set("sci", R.students != null ? N0(R.students) : null);
    set("gdp", R.gdp != null ? `${N1(R.gdp / 1e9)} <small>Mrd. €</small>` : null);
    set("cul", R.overnights != null ? `${N2(R.overnights / 1e6)} <small>Mio.</small>` : null);
  }
  buildModes() {
    this.renderModes();
    this.q(".modes").addEventListener("click", e => { const b = e.target.closest("button"); if (b) this.setMode(b.dataset.m); });
    this.q(".sf-all span").textContent = `${this.L.length} ▸`;
    this.q(".sf-all").addEventListener("click", () => this.toggleCatalog());
  }
  renderModes() {
    const list = this.extra ? [...this.quick, this.extra] : this.quick;
    this.q(".modes").innerHTML = list.map((m, i) => `<button type="button" data-m="${m.id}" aria-pressed="${m.id === this.mode}" title="${esc(m.name)}"><span class="k">${m.code}</span><span class="nm">${esc(m.name)}</span><span class="sh">${esc(m.short)}</span><kbd>${i < 8 ? i + 1 : ""}</kbd></button>`).join("");
  }
  toggleCatalog(force) {
    const el = this.q(".sf-catalog"), open = force ?? el.hidden;
    if (!open) { el.hidden = true; return; }
    const groups = this.lensData?.groups || [];
    el.innerHTML = `<div class="cat-head"><b>Alle Scans</b><span>${this.L.length} Kennzahlen aus offenen Daten</span><button type="button" class="x" aria-label="Schließen">✕</button></div>
      <div class="cat-body">${groups.map(g => {
        const ls = this.L.filter(l => l.group === g.id); if (!ls.length) return "";
        return `<section><h3>${esc(g.name)}</h3>${ls.map(l => `<button type="button" data-l="${l.id}" aria-pressed="${l.id === this.mode}"><span>${esc(l.name)}</span><small>${l.level === "hex" ? "HEX" : l.format === "cat" ? "KAT" : ""}</small></button>`).join("")}</section>`;
      }).join("")}</div>`;
    el.hidden = false;
    el.onclick = e => {
      if (e.target.closest(".x")) return this.toggleCatalog(false);
      const b = e.target.closest("[data-l]"); if (!b) return;
      this.toggleCatalog(false); this.setMode(b.dataset.l);
    };
    el.querySelector(`[aria-pressed="true"]`)?.scrollIntoView({ block: "center" });
  }
  buildToggles() {
    const avail = { champions: this.d.research?.champions?.length, research: this.d.research?.institutes?.length, transit: this.transit, flow: this.routes.length, lbl: 1, wonders: this.d.wonders, resources: this.d.resources, transport: this.d.infrastructure, startups: this.d.startups, military: this.d.military };
    const box = this.q(".toggles");
    box.innerHTML = SIGNALS.filter(s => avail[s.id]).map(s => `<label><input type="checkbox" data-t="${s.id}" ${this.sig[s.id] ? "checked" : ""}><span>${s.label}<small>${s.hint}</small></span></label>`).join("");
    box.addEventListener("change", e => {
      const id = e.target.dataset.t; if (!id) return;
      this.sig[id] = e.target.checked;
      if (id === "transport") this.off.dirty = true;
    });
  }
  async setMode(m, animate = true) {
    if (m === this.mode) return;
    const l = m === "topo" ? null : this.byLens.get(m);
    if (m !== "topo" && !l) return;
    if (l && !(await this.ensure(l))) return;
    if (l && !this.quick.some(x => x.id === m)) { this.extra = { id: l.id, code: "LNS", name: l.name, short: l.name.split(" ")[0] }; }
    this.mode = m; this.lens = l;
    this.Hfrom = this.H.slice(); this.Htarget = this.heightsFor(m); this.H = this.Hfrom.slice();
    this.anim = animate && !matchMedia("(prefers-reduced-motion: reduce)").matches ? { t0: performance.now() } : null;
    if (!this.anim) this.H = this.Htarget;
    this.off.dirty = true;
    this.renderModes();
    this.setLegend(); if (this.selKind === "city") this.showDossier(this.sel, false);
    this.hooks.store?.set({ lens: this.lens?.id ?? null }, { source: "scifi" });
  }
  setLegend() {
    const el = this.q(".sf-legend");
    if (this.mode === "topo") {
      el.innerHTML = `<div class="lbl">Höhe über NHN</div><div class="bar" style="background:linear-gradient(90deg,#061e2c,#0a3e4a,#127078,#3cbec4,#aaf5fa)"></div><div class="ends"><span>200 m</span><span>820 m</span></div>
        <p>Säulenhöhe = Gelände. Goldene Lichter = bebaute Fläche. Cyan = Regionsgrenze, Gold = Sektorgrenzen (Kreise).</p>`;
      return;
    }
    const l = this.lens, src = this.d.sources?.find?.(s => s.id === l.source);
    let scale;
    if (l.format === "cat") {
      const present = new Set(l.values.filter(v => v != null));
      scale = `<div class="cats">${l.categories.map((c, i) => present.has(i) ? `<span><i style="background:${l.ramp[i]}"></i>${esc(c)}</span>` : "").join("")}</div>`;
    } else {
      const stops = this.isDiv(l) ? DIV : RAMP;
      scale = `<div class="bar" style="background:linear-gradient(90deg,${stops.join(",")})"></div><div class="ends"><span>${this.fmt(l, l.domain[0])}</span><span>${this.fmt(l, l.domain[1])}</span></div>`;
    }
    const how = l.format === "cat" ? "Farbe = Kategorie." : this.isDiv(l) ? "Säulenhöhe = Abstand von null, Farbe = Richtung." : "Säulenhöhe und Farbe = Messwert.";
    el.innerHTML = `<div class="lbl">${esc(l.name)}${l.unit ? " · " + esc(l.unit) : ""}</div>${scale}
      <p>${how} ${esc(l.description || "")}${src ? `<br><span class="src">Quelle: ${credit(src)}</span>` : ""}</p>`;
  }
  rankOf(l, i) {
    const v = l.values[i]; if (v == null) return null;
    let r = 1; for (const x of l.values) if (x != null && x > v) r++;
    return r;
  }

  // ── Dossiers ───────────────────────────────────────
  openDossier(html, kind, obj) {
    const el = this.q(".sf-dossier");
    el.innerHTML = `<button type="button" class="x" aria-label="Dossier schließen">✕</button>${html}`;
    el.hidden = false; el.scrollTop = 0;
    this.sel = obj; this.selKind = kind;
    this.q(".sf-hint").hidden = true;
    const sel = kind === "city" ? { kind: "city", id: obj.id }
      : kind === "sector" ? { kind: "kreis", id: this.kreise.indexOf(obj) }
      : kind === "region" ? { kind: "region", id: null }
      : kind === "site" && obj.kind === "wonder" ? { kind: "wonder", id: obj.ref.id }
      : null;   // Haltestellen und sonstige Signaturen haben (noch) keine Adresse
    this.hooks.store?.set({ sel }, { source: "scifi" });
  }
  closeDossier(notify = false) {
    const el = this.q(".sf-dossier"); el.hidden = true; el.innerHTML = ""; this.sel = null; this.selKind = null;
    if (notify) this.hooks.store?.set({ sel: null }, { source: "scifi" });
  }
  sectorName(k) { return this.kreise[k]?.name || this.W.kreise?.[k]?.name || ""; }
  showDossier(c) {
    if (!c) return;
    const i = this.cities.indexOf(c), kreis = this.sectorName(c.kreis);
    const gauges = ["density", "taxpower", "income", "solarpower", "industry", "jobs", "growth"].map(id => {
      const l = this.byLens.get(id); if (!l || !l.values) return "";
      const v = l.values[i], t = this.lensNorm(l, v), rk = this.rankOf(l, i);
      return `<button type="button" class="gauge" data-scan="${id}" title="Als Scan anzeigen"><span class="t">${esc(l.name)}</span><span class="n">${this.fmt(l, v)}</span><span class="track"><i style="width:${(t ?? 0) * 100}%"></i></span><span class="rk">${rk ? `RANG ${rk} / ${this.cities.length}` : "KEINE DATEN"}</span></button>`;
    }).join("");
    const ts = c.trade_tax_series, vals = ts?.values || [], mx = Math.max(...vals, 1), step = 272 / Math.max(1, vals.length - 1);
    const pts = vals.map((v, j) => `${4 + j * step},${54 - v / mx * 48}`).join(" ");
    const m = c.mayor, bal = c.commute_balance ?? 0;
    const win = this.byLens.get("winner"), wv = win?.values?.[i];
    const votes = PARTIES.map(([id, name, col]) => [name, this.byLens.get(id)?.values?.[i], col]).filter(x => x[1] != null).sort((a, b) => b[1] - a[1]);
    const vmax = Math.max(...votes.map(v => v[1]), .01);
    const sites = this.sites.filter(s => s.city === c.id && (s.layer === "wonders" || s.layer === "transport" || (s.layer === "resources" && s.type?.category === "energy")));
    this.openDossier(`<div class="class">${c.capital ? "NEXUS · HAUPTKOLONIE" : c.population > 40000 ? "KOLONIE KLASSE I" : c.population > 12000 ? "KOLONIE KLASSE II" : "AUSSENPOSTEN"}</div>
      <h1>${esc(c.name)}</h1><div class="sub"><button type="button" class="lnk" data-sector="${c.kreis}">SEKTOR ${esc(kreis.toUpperCase())}</button> · AGS ${c.id}</div>
      <div class="big"><div><span class="lbl">Population</span><b>${N0(c.population)}</b></div><div><span class="lbl">Rang</span><b>${c.rank_pop ?? "–"} / ${this.cities.length}</b></div>
        <div><span class="lbl">Arbeitsplätze</span><b>${N0(c.emp_work ?? 0)}</b></div><div><span class="lbl">Transitsaldo</span><b style="color:${bal >= 0 ? "#3ef0ff" : "#ff3b4a"}">${bal > 0 ? "+" : ""}${N0(bal)}</b></div></div>
      <div class="acts"><button type="button" data-act="civ">Im Civ-Look öffnen ▸</button><button type="button" data-act="share">Teilen</button></div>
      <h3>Kommandantur</h3>
      <div class="cmd"><span>${esc(m?.title || "Bürgermeister")}</span><span>${m ? (m.vacant ? "vakant" : `${esc(m.name)}${m.party ? " · " + esc(m.party) : ""}`) : "unbekannt"}</span></div>
      <div class="cmd"><span>Profil</span><span>${esc(c.profile || "geheimgehalten")}</span></div>
      <h3>Telemetrie <small>Klick = Scan</small></h3>${gauges}
      ${votes.length ? `<h3>Abstimmung · BTW 2025</h3>
        ${wv != null ? `<div class="cmd"><span>Stärkste Kraft</span><span style="color:${win.ramp[wv]}">${esc(win.categories[wv])}</span></div>` : ""}
        <div class="votes">${votes.map(([n, v, col]) => `<div><span>${n}</span><span class="vt"><i style="width:${v / vmax * 100}%;background:${col}"></i></span><span>${N1(v * 100)} %</span></div>`).join("")}</div>` : ""}
      ${vals.length ? `<h3>Credits · Gewerbesteuer ${ts.years[0]}–${ts.years.at(-1)}</h3>
      <svg viewBox="0 0 280 60" style="width:100%;height:auto;display:block" aria-label="Verlauf der Gewerbesteuer">
        <polyline points="${pts}" fill="none" stroke="#ffb020" stroke-width="1.6"/>
        <circle cx="${4 + (vals.length - 1) * step}" cy="${54 - vals.at(-1) / mx * 48}" r="3" fill="#ffb020"/>
      </svg>
      <div class="cmd" style="border:0"><span>${ts.years.at(-1)}</span><span style="color:#ffb020">${N1(vals.at(-1) / 1e6)} Mio. €</span></div>` : ""}
      ${sites.length ? `<h3>Signaturen in der Kolonie</h3><div class="sites">${sites.slice(0, 12).map(s => `<button type="button" data-site="${this.sites.indexOf(s)}"><i style="border-color:${s.color}"></i>${esc(s.name)}<small>${esc(s.sub || "")}</small></button>`).join("")}</div>` : ""}`, "city", c);
  }
  showSite(s) {
    const r = s.ref, c = this.cityById.get(s.city), rows = [];
    if (s.kind === "champion") {
      rows.push(["Branche", r.branche], ["Stammsitz", r.town], ["Beschäftigte", N0(r.employees)], ["Umsatz", `${N2(r.revenue / 1e9)} Mrd. €`], ["Quelle", "Weltmarktführer-Index DACH"]);
    } else if (s.kind === "institute") {
      if (r.name !== r.short) rows.push(["Einrichtung", r.name]);
      if (r.desc) rows.push(["Beschreibung", r.desc]);
    } else if (s.kind === "wonder") {
      if (r.desc) rows.push(["Beschreibung", r.desc]);
      const wmf = this.wmfOf.get(r.id); if (wmf) rows.push(["Weltmarktführer", `${wmf.branche} (Weltmarktführer-Index)`]);
      for (const [k, v] of Object.entries(r.metrics || {})) rows.push([{ inception: "Errichtet", height_m: "Höhe", visitors: "Besucher", area_ha: "Fläche", employees: "Beschäftigte", founded: "Gegründet" }[k] || k, k === "height_m" ? `${N0(v)} m` : typeof v === "number" ? N0(v) : v]);
    } else if (s.kind === "resource") {
      if (r.value != null) rows.push(["Leistung", `${N1(r.value)} ${esc(r.unit || s.type?.unit || "")}`]);
      if (r.detail) rows.push(["Details", r.detail]);
      if (s.type?.description) rows.push(["Typ", s.type.description]);
    } else if (s.kind === "military") {
      rows.push(["Betreiber", r.operator || (r.us ? "US-Streitkräfte" : "Bundeswehr")]);
      if (r.area_ha) rows.push(["Fläche", `${N0(r.area_ha)} ha`]);
    } else if (s.kind === "startup") {
      if (r.website) rows.push(["Website", `<a href="${safeUrl(r.website)}" target="_blank" rel="noopener">${esc(r.website.replace(/^https?:\/\//, ""))}</a>`]);
    } else if (s.kind === "airport") rows.push(["Klasse", r.hub === "international" ? "Internationaler Flughafen" : r.hub || "Flughafen"]);
    else if (s.kind === "port") rows.push(["Typ", r.type || "Hafen"]);
    this.openDossier(`<div class="class" style="color:${s.color}">SIGNATUR · ${esc((s.sub || "").toUpperCase())}</div>
      <h1>${esc(s.name)}</h1><div class="sub">${c ? `KOLONIE <button type="button" class="lnk" data-city="${c.id}">${esc(c.name.toUpperCase())}</button>` : ""}</div>
      ${rows.map(([a, b]) => `<div class="cmd"><span>${esc(a)}</span><span>${s.kind === "startup" && a === "Website" ? b : esc(b)}</span></div>`).join("")}
      <div class="acts">${r.profile ? `<a href="${safeUrl(r.profile)}" target="_blank" rel="noopener">Index-Profil ▸</a>` : ""}${r.wikipedia ? `<a href="${safeUrl(r.wikipedia)}" target="_blank" rel="noopener">Wikipedia ▸</a>` : ""}${r.website && s.kind !== "startup" ? `<a href="${safeUrl(r.website)}" target="_blank" rel="noopener">Website ▸</a>` : ""}</div>`, "site", s);
  }
  showStop(st) {
    const c = this.cityById.get(st.city), lines = this.transit.linesOf(st);
    this.openDossier(`<div class="class">TRANSITKNOTEN · ${st.mode === "s" ? "S-BAHN" : "STADTBAHN"}</div>
      <h1>${esc(st.name)}</h1><div class="sub">${c ? `KOLONIE <button type="button" class="lnk" data-city="${c.id}">${esc(c.name.toUpperCase())}</button> · ` : ""}${lines.length} LINIE${lines.length > 1 ? "N" : ""}</div>
      <h3>Linien</h3>
      ${lines.map(l => `<div class="cmd"><span class="badges"><span class="line-badge" style="background:${l.colour}">${l.ref}</span></span><span>${esc(l.name.replace(/\s*=>\s*/g, " – "))}</span></div>`).join("")}
      <p class="note">Liniennetz aus OpenStreetMap-Routen des VVS (S-Bahn: DB Regio, Stadtbahn: SSB).</p>`, "stop", st);
  }
  showSector(k) {
    const kr = this.kreise[k]; if (!kr) return;
    const top = this.citiesByPop.filter(c => c.kreis === k).slice(0, 8);
    const lr = kr.landrat ?? (kr.ags === "08111" ? this.cities.find(c => c.capital)?.mayor : null);
    const ts = kr.trade_tax_series, vals = ts?.values || [], mx = Math.max(...vals, 1), step = 272 / Math.max(1, vals.length - 1);
    this.openDossier(`<div class="class">SEKTOR · ${kr.ags === "08111" ? "STADTKREIS" : "LANDKREIS"}</div>
      <h1>${esc(kr.name)}</h1><div class="sub">KENNUNG ${esc(kr.short)} · AGS ${kr.ags}</div>
      <div class="big"><div><span class="lbl">Population</span><b>${N0(kr.population)}</b></div><div><span class="lbl">Kolonien</span><b>${kr.gemeinden}</b></div>
        <div><span class="lbl">Fläche</span><b>${N0(kr.area_km2)} km²</b></div><div><span class="lbl">Dichte</span><b>${N0(kr.density)}</b></div></div>
      ${lr ? `<h3>Kommandantur</h3><div class="cmd"><span>${esc(lr.title || "Landrat")}</span><span>${esc(lr.name)}${lr.party ? " · " + esc(lr.party) : ""}</span></div>` : ""}
      <h3>Erträge</h3>
      ${kr.gdp ? `<div class="cmd"><span>BIP ${kr.gdp_year}</span><span>${N1(kr.gdp / 1e9)} Mrd. €</span></div>` : ""}
      ${kr.trade_tax ? `<div class="cmd"><span>Gewerbesteuer</span><span>${N0(kr.trade_tax / 1e6)} Mio. €</span></div>` : ""}
      ${kr.prod_jobs ? `<div class="cmd"><span>Industriejobs</span><span>${N0(kr.prod_jobs)}</span></div>` : ""}
      ${kr.solar_kw ? `<div class="cmd"><span>Solarleistung</span><span>${N0(kr.solar_kw / 1000)} MW</span></div>` : ""}
      ${kr.overnights ? `<div class="cmd"><span>Übernachtungen</span><span>${N2(kr.overnights / 1e6)} Mio.</span></div>` : ""}
      ${kr.unemployed ? `<div class="cmd"><span>Arbeitslose</span><span>${N0(kr.unemployed)}</span></div>` : ""}
      ${vals.length ? `<svg viewBox="0 0 280 60" style="width:100%;height:auto;display:block;margin-top:8px" aria-label="Verlauf der Gewerbesteuer"><polyline points="${vals.map((v, j) => `${4 + j * step},${54 - v / mx * 48}`).join(" ")}" fill="none" stroke="#ffb020" stroke-width="1.6"/></svg>` : ""}
      <h3>Größte Kolonien</h3><div class="sites">${top.map(c => `<button type="button" data-city="${c.id}"><i></i>${esc(c.name)}<small>${N0(c.population)}</small></button>`).join("")}</div>`, "sector", kr);
  }
  showRegion() {
    const R = this.R;
    this.openDossier(`<div class="class">REGION · VERBAND REGION STUTTGART</div><h1>Sektor 0711</h1><div class="sub">${this.cities.length} KOLONIEN · ${this.kreise.length} SEKTOREN</div>
      <div class="big"><div><span class="lbl">Population</span><b>${N0(R.population)}</b></div><div><span class="lbl">BIP</span><b>${R.gdp ? N1(R.gdp / 1e9) + " Mrd." : "–"}</b></div>
        <div><span class="lbl">Studierende</span><b>${R.students ? N0(R.students) : "–"}</b></div><div><span class="lbl">Solar</span><b>${R.energy?.solar_kw ? N2(R.energy.solar_kw / 1e6) + " GW" : "–"}</b></div></div>
      <h3>Sektoren</h3><div class="sites">${this.kreise.map((k, i) => `<button type="button" data-sector="${i}"><i></i>${esc(k.name)}<small>${N0(k.population)}</small></button>`).join("")}</div>
      <h3>Größte Kolonien</h3><div class="sites">${this.citiesByPop.slice(0, 8).map(c => `<button type="button" data-city="${c.id}"><i></i>${esc(c.name)}<small>${N0(c.population)}</small></button>`).join("")}</div>`, "region", R);
  }
  ticker() {
    const { routes, cities, cityById, R } = this;
    const name = id => cityById.get(id)?.name || id;
    const top = routes.slice(0, 8).map(r => `TRANSIT <em>${esc(name(r.from))} → ${esc(name(r.to))}</em> ${N0(r.n)} Pendler/Tag`);
    const best = k => [...cities].sort((a, b) => (b[k] || 0) - (a[k] || 0))[0];
    const solar = best("solar_w_pc"), tax = best("tax_power_pc"), grow = best("growth");
    const items = [
      R.energy ? `ENERGIEGITTER <em>${N0(R.energy.solar)}</em> Solaranlagen · ${N0(R.energy.wind)} Windturbinen online` : null,
      solar?.solar_w_pc ? `HÖCHSTE SOLARDICHTE <em>${esc(solar.name)}</em> ${N0(solar.solar_w_pc)} W je Kopf` : null,
      tax?.tax_power_pc ? `CREDIT-SPITZE <em>${esc(tax.name)}</em> ${N0(tax.tax_power_pc)} € Steuerkraft je Kopf` : null,
      grow?.growth ? `WACHSTUMSALARM <em>${esc(grow.name)}</em> +${N1(grow.growth * 100)} % seit 2022` : null,
      ...top].filter(Boolean);
    this.q(".ticker span").innerHTML = items.join("  ///  ");
  }

  // ── Suche ──────────────────────────────────────────
  openSearch() {
    const box = this.q(".sf-search"), inp = box.querySelector("input"), ul = box.querySelector("ul");
    box.hidden = false; inp.value = ""; ul.innerHTML = ""; inp.focus();
    this.searchItems = []; this.searchIdx = 0;
  }
  closeSearch() { const b = this.q(".sf-search"); if (b) b.hidden = true; }
  runSearch() {
    const box = this.q(".sf-search"), q = norm(box.querySelector("input").value.trim()), ul = box.querySelector("ul");
    if (!q) { this.searchItems = []; ul.innerHTML = ""; return; }
    const pool = [
      ...this.cities.map(c => ({ label: c.name, sub: `KOLONIE · ${N0(c.population)}`, go: () => this.focusCity(c), score: c.population })),
      ...this.kreise.map((k, i) => ({ label: k.name, sub: "SEKTOR", go: () => this.showSector(i), score: 1e7 })),
      ...(this.transit?.stops || []).map(st => ({ label: st.name, sub: (st.mode === "s" ? "S-BAHN " : "STADTBAHN ") + this.transit.linesOf(st).map(l => l.ref).join(" "), go: () => { this.sig.transit = true; this.syncToggles(); this.flyTo(st.x, PY(st.y, this.H[this.grid.cellAt(st.x, st.y)] || 0), Math.max(this.cam.z, 1.6)); this.showStop(st); }, score: 1 })),
      ...this.sites.filter(s => ["wonders", "transport", "champions", "research"].includes(s.layer)).map(s => ({ label: s.name, sub: (s.sub || "").toUpperCase(), go: () => { this.sig[s.layer] = true; this.syncToggles(); this.flyTo(...this.siteBase(s), Math.max(this.cam.z, 1.3)); this.showSite(s); }, score: 0 })),
    ];
    this.searchItems = pool.filter(p => norm(p.label).includes(q)).sort((a, b) => (norm(b.label).startsWith(q) - norm(a.label).startsWith(q)) || b.score - a.score).slice(0, 8);
    this.searchIdx = 0; this.renderSearch();
  }
  renderSearch() {
    const ul = this.q(".sf-search ul");
    ul.innerHTML = this.searchItems.length ? this.searchItems.map((it, i) => `<li role="option" aria-selected="${i === this.searchIdx}" data-i="${i}"><span>${esc(it.label)}</span><small>${esc(it.sub)}</small></li>`).join("") : `<li class="none">KEIN TREFFER</li>`;
  }
  pickSearch(i) { const it = this.searchItems[i]; if (!it) return; this.closeSearch(); it.go(); }
  syncToggles() { this.root.querySelectorAll(".toggles input").forEach(i => { i.checked = !!this.sig[i.dataset.t]; }); this.off.dirty = true; }

  // ── Tooltip ────────────────────────────────────────
  showTip(sx, sy) {
    const tip = this.q(".sf-tip"), W = this.W;
    let html = "";
    if (this.hoverSite) html = `<b>${esc(this.hoverSite.name)}</b><span>${esc(this.hoverSite.sub || "")}</span>`;
    else if (this.hoverStop) html = `<b>${esc(this.hoverStop.name)}</b><span>${this.hoverStop.mode === "s" ? "S-BAHN" : "STADTBAHN"}</span><div class="badges">${this.transit.badges(this.hoverStop)}</div>`;
    else if (this.hover >= 0 && W.owner[this.hover] >= 0) {
      const c = this.cities[W.gem[this.hover]];
      html = `<b>${esc(c?.name || "–")}</b><span>${this.lens ? `${esc(this.lens.name)}: ${this.fmt(this.lens, this.val(this.lens, this.hover))}` : `${N0(c?.population ?? 0)} Einwohner · ${N0(W.elev[this.hover])} m`}</span>`;
    }
    if (!html) return this.hideTip();
    tip.innerHTML = html; tip.hidden = false;
    const r = tip.getBoundingClientRect();
    tip.style.left = Math.min(sx + 16, this.vw - r.width - 8) + "px"; tip.style.top = Math.min(sy + 18, this.vh - r.height - 44) + "px";
  }
  hideTip() { const t = this.q(".sf-tip"); if (t) t.hidden = true; }

  // ── Eingabe ────────────────────────────────────────
  bindUi() {
    const root = this.root, h = this.hooks;
    // Ressourcenleiste: Mausrad scrollt quer, Verlauf zeigt an, dass rechts/links noch mehr kommt
    const strip = root.querySelector(".sf-strip");
    if (strip) {
      const edge = () => { strip.classList.toggle("more-r", strip.scrollLeft + strip.clientWidth < strip.scrollWidth - 2); strip.classList.toggle("more-l", strip.scrollLeft > 2); };
      strip.addEventListener("wheel", e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && strip.scrollWidth > strip.clientWidth) { strip.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
      strip.addEventListener("scroll", edge, { passive: true }); addEventListener("resize", edge); setTimeout(edge, 0); this.stripEdge = edge;
    }
    root.addEventListener("click", e => {
      const t = e.target;
      const b = t.closest("button, a"); if (!b || !root.contains(b)) return;
      if (b.matches(".sf-dossier .x")) return this.closeDossier(true);
      if (b.dataset.tool) {
        const k = b.dataset.tool;
        if (k === "search") return this.openSearch();
        if (k === "advisors") return h.modals?.advisors(h.app);
        if (k === "share") return h.share?.();
        if (k === "help") return h.modals?.help(h.app);
        if (k === "sources") return h.modals?.sources(h.app);
      }
      if (b.dataset.open === "region") return this.showRegion();
      if (b.dataset.y) return h.modals?.yieldReport(h.app, b.dataset.y);
      if (b.dataset.scan) return this.setMode(b.dataset.scan);
      if (b.dataset.sector != null && b.dataset.sector !== "") return this.showSector(+b.dataset.sector);
      if (b.dataset.city) { const c = this.cityById.get(b.dataset.city); if (c) this.focusCity(c); return; }
      if (b.dataset.site) { const s = this.sites[+b.dataset.site]; this.flyTo(...this.siteBase(s), Math.max(this.cam.z, 1.3)); return this.showSite(s); }
      if (b.dataset.act === "civ") return h.toCiv?.();
      if (b.dataset.act === "share") return h.share?.();
    });
    const box = this.q(".sf-search"), inp = box.querySelector("input");
    inp.addEventListener("input", () => this.runSearch());
    inp.addEventListener("keydown", e => {
      if (e.key === "ArrowDown") { this.searchIdx = Math.min(this.searchItems.length - 1, this.searchIdx + 1); this.renderSearch(); e.preventDefault(); }
      if (e.key === "ArrowUp") { this.searchIdx = Math.max(0, this.searchIdx - 1); this.renderSearch(); e.preventDefault(); }
      if (e.key === "Enter") this.pickSearch(this.searchIdx);
    });
    box.querySelector("ul").addEventListener("pointerdown", e => { const li = e.target.closest("li[data-i]"); if (li) { e.preventDefault(); this.pickSearch(+li.dataset.i); } });
    inp.addEventListener("blur", () => setTimeout(() => this.closeSearch(), 150));
  }
  bindInput() {
    const cvs = this.cvs, cam = this.cam, pts = new Map();
    let drag = null, moved = 0;
    cvs.addEventListener("pointerdown", e => { cvs.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); drag = { x: e.clientX, y: e.clientY }; moved = 0; this.fly = null; this.toggleCatalog(false); });
    cvs.addEventListener("pointermove", e => {
      if (pts.has(e.pointerId) && pts.size === 2) {
        const old = [...pts.values()], d0 = Math.hypot(old[0][0] - old[1][0], old[0][1] - old[1][1]);
        pts.set(e.pointerId, [e.clientX, e.clientY]);
        const nw = [...pts.values()], d1 = Math.hypot(nw[0][0] - nw[1][0], nw[0][1] - nw[1][1]);
        if (d0 > 0) this.zoomAt((nw[0][0] + nw[1][0]) / 2, (nw[0][1] + nw[1][1]) / 2, d1 / d0);
        moved = 99; this.hideTip(); return;
      }
      if (drag && pts.has(e.pointerId)) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y; moved += Math.abs(dx) + Math.abs(dy);
        cam.x -= dx / cam.z; cam.y -= dy / cam.z; drag = { x: e.clientX, y: e.clientY }; pts.set(e.pointerId, [e.clientX, e.clientY]);
        if (moved > 6) { this.hideTip(); this.q(".sf-hint").hidden = true; }
      }
      this.hoverSite = this.nearestSite(e.clientX, e.clientY);
      this.hoverStop = this.hoverSite ? null : this.nearestStop(e.clientX, e.clientY);
      this.hover = this.pick(e.clientX, e.clientY); this.probe(this.hover);
      cvs.style.cursor = this.hoverSite || this.hoverStop || this.nearestCity(e.clientX, e.clientY) ? "pointer" : "crosshair";
      if (!drag && e.pointerType === "mouse") this.showTip(e.clientX, e.clientY);
    });
    const up = e => {
      pts.delete(e.pointerId);
      if (drag && moved < 6 && e.type === "pointerup") {
        const site = this.nearestSite(e.clientX, e.clientY), stop = !site && this.nearestStop(e.clientX, e.clientY);
        if (site) this.showSite(site);
        else if (stop) this.showStop(stop);
        else {
          const c = this.pick(e.clientX, e.clientY);
          const city = this.nearestCity(e.clientX, e.clientY) || (c >= 0 && this.W.gem[c] >= 0 ? this.cities[this.W.gem[c]] : null);
          if (city) this.showDossier(city);
        }
      }
      if (!pts.size) drag = null;
    };
    cvs.addEventListener("pointerup", up); cvs.addEventListener("pointercancel", up);
    cvs.addEventListener("pointerleave", () => { this.hover = -1; this.hoverSite = null; this.hideTip(); });
    cvs.addEventListener("wheel", e => { e.preventDefault(); this.fly = null; this.hideTip(); this.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015))); }, { passive: false });
    cvs.addEventListener("dblclick", e => { const [px, py] = this.toProj(e.clientX, e.clientY); this.flyTo(px, py, Math.min(3, cam.z * 2)); });
    addEventListener("keydown", e => {
      if (!this.active || document.getElementById("welcome")?.hidden === false) return;
      if (document.getElementById("modal")?.hidden === false) { if (e.key === "Escape") this.hooks.modals?.close(); return; }
      if (e.key === "Escape") {
        if (!this.q(".sf-search").hidden) return this.closeSearch();
        if (!this.q(".sf-catalog").hidden) return this.toggleCatalog(false);
        return this.closeDossier(true);
      }
      if (e.target.closest?.("input, textarea")) return;
      if (e.key === "/") { e.preventDefault(); return this.openSearch(); }
      const list = this.extra ? [...this.quick, this.extra] : this.quick;
      const n = +e.key; if (n >= 1 && n <= Math.min(8, list.length)) this.setMode(list[n - 1].id);
    });
  }
  nearestCity(sx, sy) {
    let best = null, bd = 14;
    for (const c of this.cities) { const [x, y] = this.toScreen(...this.beaconBase(c)); const d = Math.hypot(x - sx, y - sy); if (d < bd) { bd = d; best = c; } }
    return best;
  }
  nearestSite(sx, sy) {
    let best = null, bd = 1e9;
    for (const h of this.siteHits || []) { const d = Math.hypot(h.x - sx, h.y - sy); if (d < h.r && d < bd) { bd = d; best = h.s; } }
    return best;
  }
  nearestStop(sx, sy) { return this.sig.transit && this.transit ? this.transit.hit(sx, sy) : null; }
  transitProj() {
    const g = this.grid, H = this.H;
    return (x, y) => { const c = g.cellAt(x, y); return this.toScreen(x, PY(y, c >= 0 ? H[c] : 0)); };
  }
  zoomAt(sx, sy, f) {
    const cam = this.cam, [px, py] = this.toProj(sx, sy);
    cam.z = Math.max(.08, Math.min(3, cam.z * f));
    cam.x = px - (sx - this.vw / 2) / cam.z; cam.y = py - (sy - this.vh / 2) / cam.z;
  }
  probe(i) {
    const el = this.q(".probe"), W = this.W;
    if (i < 0 || W.owner[i] < 0) { el.textContent = "SONDE · außerhalb des Sektors"; return; }
    const g = this.cities[W.gem[i]];
    const e = W.grid.e_min + this.grid.cx[i] / 25 * 450, n = W.grid.n_max - this.grid.cy[i] / 25 * 450;
    const land = W.tables.base[W.base[i]] + (W.feat[i] ? " / " + W.tables.feat[W.feat[i]] : "");
    const val = this.lens ? " · " + this.fmt(this.lens, this.val(this.lens, i)) : "";
    el.textContent = `SONDE · ZELLE ${i} · E ${N1(e / 1000)} N ${N1(n / 1000)} km · ${N0(W.elev[i])} m · ${g ? g.name.toUpperCase() : "–"} · ${land}${val}`;
  }
}
