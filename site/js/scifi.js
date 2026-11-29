// Sci-Fi-Look: Holo-Leitstand. Hex-Prismen in Schrägansicht, Scan-Modi, Transitströme, Kolonie-Dossier.
// Eigener Renderer mit eigener DOM-Ebene (#scifi); läuft nur, solange der Look aktiv ist.
const nf = d => new Intl.NumberFormat("de-DE", { maximumFractionDigits: d, minimumFractionDigits: d });
const N0 = nf(0).format, N1 = nf(1).format, N2 = nf(2).format;
const T = 0.58;                 // Neigung der Projektion (y-Stauchung)
const SQ3 = Math.sqrt(3);
const BASE_MODES = [
  { id: "topo", code: "TOP", name: "Geländerelief" },
  { id: "density", code: "POP", name: "Bevölkerungsdichte" },
  { id: "taxpower", code: "CRD", name: "Steuerkraft je EW" },
  { id: "solarpower", code: "NRG", name: "Solarleistung je EW" },
  { id: "industry", code: "IND", name: "Industrieanteil" },
  { id: "jobs", code: "JOB", name: "Arbeitsplätze je EW" },
  { id: "growth", code: "FLX", name: "Wachstum seit 2022", div: true },
  { id: "vote_gruene", code: "GRN", name: "Grüne Zweitstimmen" },
];
const RAMP = ["#071426", "#0c3157", "#11658a", "#1fb3c4", "#7ff6ff", "#fff3c4", "#ffb020"];
const DIV = ["#ff3b4a", "#7a1a2a", "#0c1a2a", "#11658a", "#3ef0ff"];
const clamp = v => Math.max(0, Math.min(1, v));
const hexToRgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
const RAMPRGB = RAMP.map(hexToRgb), DIVRGB = DIV.map(hexToRgb);
const rampAt = (stops, t) => { t = clamp(t) * (stops.length - 1); const i = Math.min(stops.length - 2, Math.floor(t)), f = t - i, a = stops[i], b = stops[i + 1]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; };
const rgb = (c, k = 1, a = 1) => `rgba(${c[0] * k | 0},${c[1] * k | 0},${c[2] * k | 0},${a})`;
const esc = s => String(s ?? "").replace(/[&<>"]/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]);
const PY = (y, h) => y * T - h;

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
  <div class="id"><b>SEKTOR 0711</b><span>REGION STUTTGART · 6 SEKTOREN</span></div>
  <div class="res"><span class="lbl">Population</span><span class="v" data-r="pop">–</span></div>
  <div class="res amber"><span class="lbl">Credits · Gewerbesteuer</span><span class="v" data-r="crd">–</span></div>
  <div class="res"><span class="lbl">Energie · Solar</span><span class="v" data-r="nrg">–</span></div>
  <div class="res"><span class="lbl">Fabrikation · Industriejobs</span><span class="v" data-r="ind">–</span></div>
  <div class="res"><span class="lbl">Forschung · Studierende</span><span class="v" data-r="sci">–</span></div>
  <div class="res"><span class="lbl">Output · BIP</span><span class="v" data-r="gdp">–</span></div>
  <div class="res clock"><span class="lbl">Sternzeit</span><span class="v" data-r="time">–</span></div>
</header>
<aside class="sf-scan sf-hud sf-cut" aria-label="Scan-Modi">
  <h2>Scan-Modus</h2>
  <div class="modes"></div>
  <div class="sf-legend"></div>
  <div class="toggles">
    <label><input type="checkbox" data-t="flow" checked> Transitströme</label>
    <label><input type="checkbox" data-t="lbl" checked> Kolonie-Kennungen</label>
  </div>
</aside>
<aside class="sf-dossier sf-hud sf-cut" aria-live="polite"></aside>
<footer class="sf-status sf-hud">
  <span class="probe">SONDE · bereit</span>
  <div class="ticker"><span></span></div>
</footer>`;

export class SciFi {
  constructor(root, { world, cities, commuters, lenses, region }, { onSelect } = {}) {
    this.root = root; this.W = world; this.cities = cities; this.R = region;
    this.routes = commuters?.routes || [];
    this.L = lenses?.lenses?.filter(l => Array.isArray(l.values) && l.values.length === cities.length) || [];
    this.onSelect = onSelect;
    this.modes = BASE_MODES.filter(m => m.id === "topo" || this.L.some(l => l.id === m.id));
    this.mode = "topo"; this.lens = null;
    this.cam = { x: 0, y: 0, z: 0.2 };
    this.off = { c: document.createElement("canvas"), r: null, k: 0, dirty: true };
    this.sel = null; this.hover = -1; this.anim = null; this.active = false; this.raf = 0; this.lastRender = 0;
    this.built = false;
  }

  q(s) { return this.root.querySelector(s); }

  build() {
    this.root.innerHTML = TEMPLATE;
    this.cvs = this.q(".sf-map"); this.ctx = this.cvs.getContext("2d");
    this.grid = makeGrid(this.W.grid);
    this.cityById = new Map(this.cities.map(c => [c.id, c]));
    this.citiesByPop = [...this.cities].sort((a, b) => b.population - a.population);
    this.H = this.heightsFor("topo");
    this.hudTop(); this.buildModes(); this.setLegend(); this.ticker();
    this.bindInput();
    this.built = true;
  }

  // ── Öffentliche Schnittstelle ──────────────────────
  get switchSlot() { if (!this.built) this.build(); return this.q(".sf-switch-slot"); }
  show({ camera, city, lensId } = {}) {
    if (!this.built) this.build();
    this.root.hidden = false; this.active = true;
    this.resize();
    if (camera) { this.cam.x = camera.x; this.cam.y = camera.y * T; this.cam.z = Math.max(.08, Math.min(3, camera.z)); }
    else this.fit();
    if (lensId && lensId !== this.mode) {
      const l = this.L.find(x => x.id === lensId);
      if (l && !this.modes.some(m => m.id === lensId)) { this.modes.push({ id: l.id, code: "LNS", name: l.name, div: l.diverging || (l.domain[0] < 0 && l.domain[1] > 0) }); this.renderModes(); }
      if (l) this.setMode(lensId, false);
    } else if (!lensId && this.mode !== "topo") this.setMode("topo", false);
    this.showDossier(city || this.sel || this.cities.find(c => c.capital) || this.cities[0], false);
    this.off.dirty = true;
    this.clock = setInterval(() => this.tick(), 1000); this.tick();
    if (!this.raf) this.raf = requestAnimationFrame(t => this.frame(t));
  }
  hide() {
    this.active = false; this.root.hidden = true;
    cancelAnimationFrame(this.raf); this.raf = 0; clearInterval(this.clock);
    return { camera: { x: this.cam.x, y: this.cam.y / T, z: this.cam.z }, city: this.sel, lensId: this.mode === "topo" ? null : this.mode };
  }
  onResize() { if (!this.active) return; this.resize(); this.off.dirty = true; }

  // ── Höhen und Farben je Modus ──────────────────────
  lensNorm(l, v) {
    if (v == null || isNaN(v)) return null;
    const [a, b] = l.domain;
    if (l.scale === "log") return v <= 0 ? 0 : clamp((Math.log(v) - Math.log(a)) / (Math.log(b) - Math.log(a)));
    return clamp((v - a) / (b - a));
  }
  modeDef(m = this.mode) { return this.modes.find(x => x.id === m) || {}; }
  heightsFor(m) {
    const W = this.W, h = new Float32Array(this.grid.n), owner = W.owner;
    const l = m === "topo" ? null : this.L.find(x => x.id === m), div = this.modeDef(m).div;
    for (let i = 0; i < this.grid.n; i++) {
      if (owner[i] < 0) { h[i] = 0; continue; }
      const base = Math.max(0, (W.elev[i] - 180) * (m === "topo" ? .075 : .018));
      if (!l) { h[i] = W.base[i] === 0 ? 1 : base + 1; continue; }
      const t = this.lensNorm(l, l.values[W.gem[i]]);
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
    const t = this.lensNorm(this.lens, this.lens.values[W.gem[i]]);
    if (t == null) return [30, 40, 50];
    return this.modeDef().div ? rampAt(DIVRGB, t) : rampAt(RAMPRGB, t);
  }

  // ── Projektion ─────────────────────────────────────
  worldBounds() { return [-60, -110, this.W.width + 60, this.W.height * T + 60]; }
  toScreen(px, py) { const c = this.cam; return [(px - c.x) * c.z + this.vw / 2, (py - c.y) * c.z + this.vh / 2]; }
  toProj(sx, sy) { const c = this.cam; return [(sx - this.vw / 2) / c.z + c.x, (sy - this.vh / 2) / c.z + c.y]; }
  pick(sx, sy) {
    const [px, py] = this.toProj(sx, sy); let h = 0, c = -1;
    for (let k = 0; k < 4; k++) { c = this.grid.cellAt(px, (py + h) / T); if (c < 0) return -1; h = this.H[c]; }
    return c;
  }

  // ── Gelände in Offscreen-Puffer ────────────────────
  renderTerrain() {
    const W = this.W, grid = this.grid, H = this.H, cam = this.cam;
    const [bx0, by0, bx1, by1] = this.worldBounds();
    const [ax, ay] = this.toProj(0, 0), [bx, by] = this.toProj(this.vw, this.vh);
    const mx = (bx - ax) * .4, my = (by - ay) * .4;
    const r = [Math.max(bx0, ax - mx), Math.max(by0, ay - my), Math.min(bx1, bx + mx), Math.min(by1, by + my)];
    let k = cam.z * this.dpr; k = Math.min(k, 4096 / (r[2] - r[0]), 4096 / (r[3] - r[1]));
    const c = this.off.c; c.width = Math.ceil((r[2] - r[0]) * k); c.height = Math.ceil((r[3] - r[1]) * k);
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
    g.fillStyle = "rgba(62,240,255,.35)";
    for (const lk of W.lakes || []) { const p = lk.p; g.beginPath(); for (let j = 0; j < p.length; j += 2) g[j ? "lineTo" : "moveTo"](p[j], PY(p[j + 1], hAt(p[j], p[j + 1]))); g.closePath(); g.fill(); }
    for (const pass of [[3.2, .12], [1, .85]]) {
      for (const rv of W.rivers || []) {
        if (rv.k < 2 && cam.z < .35) continue;
        const p = rv.p; g.beginPath();
        for (let j = 0; j < p.length; j += 2) g[j ? "lineTo" : "moveTo"](p[j], PY(p[j + 1], hAt(p[j], p[j + 1])));
        g.strokeStyle = `rgba(62,240,255,${pass[1] * (rv.k === 3 ? 1 : rv.k === 2 ? .8 : .5)})`;
        g.lineWidth = pass[0] * (rv.k === 3 ? 1.6 : rv.k === 2 ? 1 : .6) * Math.max(1, .5 / cam.z);
        g.stroke();
      }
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
    const hv = this.hover;
    if (hv >= 0 && W.owner[hv] >= 0) {
      ctx.beginPath(); const Cn = grid.corners, x = grid.cx[hv], yy = grid.cy[hv] * T, h = this.H[hv];
      for (let q = 0; q < 6; q++) { const [a, b] = this.toScreen(x + Cn[q][0], yy + Cn[q][1] * T - h); ctx[q ? "lineTo" : "moveTo"](a, b); }
      ctx.closePath(); ctx.strokeStyle = "#ffb020"; ctx.lineWidth = 2; ctx.shadowColor = "#ffb020"; ctx.shadowBlur = 10; ctx.stroke(); ctx.shadowBlur = 0;
    }
    if (this.q('[data-t="flow"]').checked) this.drawFlows(t);
    this.drawBeacons(t);
    this.raf = requestAnimationFrame(tt => this.frame(tt));
  }
  drawStars() {
    if (!this.stars) { this.stars = []; let s = 7; for (let i = 0; i < 260; i++) { s = (s * 16807) % 2147483647; const a = s / 2147483647; s = (s * 16807) % 2147483647; const b = s / 2147483647; s = (s * 16807) % 2147483647; this.stars.push([a, b, s / 2147483647]); } }
    const ctx = this.ctx;
    for (const [a, b, c] of this.stars) { ctx.fillStyle = `rgba(160,230,255,${.08 + c * .25})`; ctx.fillRect(a * this.vw, b * this.vh, c > .9 ? 1.5 : 1, c > .9 ? 1.5 : 1); }
  }
  drawFlows(t) {
    const ctx = this.ctx, sel = this.sel;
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
  drawBeacons(t) {
    const ctx = this.ctx, cam = this.cam, sel = this.sel;
    const showL = this.q('[data-t="lbl"]').checked, placed = [], maxL = Math.round(Math.min(80, 10 + cam.z * 45));
    ctx.font = "600 11px 'Chakra Petch', sans-serif"; ctx.textBaseline = "alphabetic";
    for (const c of this.citiesByPop) {
      const [x, y] = this.toScreen(...this.beaconBase(c));
      if (x < -50 || x > this.vw + 50 || y < -50 || y > this.vh + 50) continue;
      const big = c.population, len = 8 + Math.log10(big / 400) * 13 * Math.min(1.6, .7 + cam.z), isSel = sel && sel.id === c.id;
      const pulse = .5 + .5 * Math.sin(t / 600 + c.x);
      ctx.strokeStyle = isSel ? "#ffb020" : c.capital ? "rgba(255,59,74,.95)" : "rgba(62,240,255,.85)";
      ctx.lineWidth = isSel ? 2 : 1.2;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - len); ctx.stroke();
      const rr = 4 + Math.sqrt(big) / 70 * cam.z * 4 + pulse * 2;
      ctx.beginPath(); ctx.ellipse(x, y, rr, rr * T, 0, 0, Math.PI * 2); ctx.globalAlpha = .5; ctx.stroke(); ctx.globalAlpha = 1;
      ctx.fillStyle = ctx.strokeStyle; ctx.fillRect(x - 2, y - len - 2, 4, 4);
      if (!showL) continue;
      const name = c.name.toUpperCase(), pop = N0(c.population);
      const w = Math.max(ctx.measureText(name).width, pop.length * 6.2) + 10, bx = x + 5, by = y - len - 22, box = [bx - 6, by - 6, bx + w + 6, by + 30];
      if (!isSel && placed.some(p => box[0] < p[2] && box[2] > p[0] && box[1] < p[3] && box[3] > p[1])) continue;
      placed.push(box);
      ctx.fillStyle = "rgba(4,10,18,.78)"; ctx.fillRect(bx, by, w, 24);
      ctx.fillStyle = isSel ? "#ffb020" : c.capital ? "#ff3b4a" : "#3ef0ff"; ctx.fillRect(bx, by, 2, 24);
      ctx.fillStyle = isSel ? "#ffb020" : "#d8f6fa"; ctx.font = "600 11px 'Chakra Petch', sans-serif"; ctx.fillText(name, bx + 6, by + 10);
      ctx.fillStyle = "#6f97a0"; ctx.font = "10px 'JetBrains Mono', monospace"; ctx.fillText(pop, bx + 6, by + 21);
      ctx.font = "600 11px 'Chakra Petch', sans-serif";
      if (placed.length >= maxL) break;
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
    const R = this.R, set = (k, h) => { const el = this.q(`[data-r="${k}"]`); el.innerHTML = h; el.closest(".res").hidden = h == null; };
    set("pop", N0(R.population));
    set("crd", R.trade_tax != null ? `${N2(R.trade_tax / 1e9)} <small>Mrd. €</small>` : null);
    set("nrg", R.energy?.solar_kw != null ? `${N2(R.energy.solar_kw / 1e6)} <small>GW</small>` : null);
    set("ind", R.prod_jobs != null ? N0(R.prod_jobs) : null);
    set("sci", R.students != null ? N0(R.students) : null);
    set("gdp", R.gdp != null ? `${N1(R.gdp / 1e9)} <small>Mrd. €</small>` : null);
  }
  buildModes() {
    this.renderModes();
    this.q(".modes").addEventListener("click", e => { const b = e.target.closest("button"); if (b) this.setMode(b.dataset.m); });
  }
  renderModes() {
    this.q(".modes").innerHTML = this.modes.map((m, i) => `<button type="button" data-m="${m.id}" aria-pressed="${m.id === this.mode}"><span class="k">${m.code}</span><span class="nm">${esc(m.name)}</span><kbd>${i < 9 ? i + 1 : ""}</kbd></button>`).join("");
  }
  setMode(m, animate = true) {
    if (m === this.mode) return;
    this.mode = m; this.lens = m === "topo" ? null : this.L.find(x => x.id === m);
    this.Hfrom = this.H.slice(); this.Htarget = this.heightsFor(m); this.H = this.Hfrom.slice();
    this.anim = animate && !matchMedia("(prefers-reduced-motion: reduce)").matches ? { t0: performance.now() } : null;
    if (!this.anim) this.H = this.Htarget;
    this.off.dirty = true;
    this.root.querySelectorAll(".modes button").forEach(b => b.setAttribute("aria-pressed", b.dataset.m === m));
    this.setLegend(); if (this.sel) this.showDossier(this.sel, false);
  }
  fmtLens(l, v) {
    if (v == null) return "–";
    switch (l.format) {
      case "pct": return (l.id === "growth" || l.id === "taxchange" ? (v > 0 ? "+" : "") : "") + N1(v * 100) + " %";
      case "eur": return N0(v) + " €"; case "dec1": return N1(v); case "dec2": return N2(v);
      default: return N0(v) + (l.unit && !l.unit.includes("%") ? " " + l.unit : "");
    }
  }
  setLegend() {
    const el = this.q(".sf-legend");
    if (this.mode === "topo") {
      el.innerHTML = `<div class="lbl">Höhe über NHN</div><div class="bar" style="background:linear-gradient(90deg,#061e2c,#0a3e4a,#127078,#3cbec4,#aaf5fa)"></div><div class="ends"><span>200 m</span><span>820 m</span></div>
        <p>Prismenhöhe = Gelände. Goldene Lichter = bebaute Fläche (WorldCover). Cyan Linie = Regionsgrenze, Gold = Sektorgrenzen (Landkreise).</p>`;
      return;
    }
    const m = this.modeDef(), stops = m.div ? DIV : RAMP, l = this.lens;
    el.innerHTML = `<div class="lbl">${esc(l.name)}${l.unit ? " · " + esc(l.unit) : ""}</div><div class="bar" style="background:linear-gradient(90deg,${stops.join(",")})"></div>
      <div class="ends"><span>${this.fmtLens(l, l.domain[0])}</span><span>${this.fmtLens(l, l.domain[1])}</span></div>
      <p>${m.div ? "Prismenhöhe = Abstand von null, Farbe = Richtung." : "Prismenhöhe und Farbe = Messwert der Gemeinde."} ${esc(l.description || "")}</p>`;
  }
  rankOf(l, i) {
    const v = l.values[i]; if (v == null) return null;
    let r = 1; for (const x of l.values) if (x != null && x > v) r++;
    return r;
  }
  showDossier(c, notify = true) {
    if (!c) return;
    this.sel = c; const i = this.cities.indexOf(c), el = this.q(".sf-dossier");
    const kreis = this.W.kreise?.[c.kreis]?.name || "";
    const gauges = ["density", "taxpower", "solarpower", "industry", "jobs", "growth"].map(id => {
      const l = this.L.find(x => x.id === id); if (!l) return "";
      const v = l.values[i], t = this.lensNorm(l, v), rk = this.rankOf(l, i);
      return `<div class="gauge"><span class="t">${esc(l.name)}</span><span class="n">${this.fmtLens(l, v)}</span><div class="track"><i style="width:${(t ?? 0) * 100}%"></i></div><span class="rk">${rk ? `RANG ${rk} / ${this.cities.length}` : "KEINE DATEN"}</span></div>`;
    }).join("");
    const ts = c.trade_tax_series, vals = ts?.values || [], mx = Math.max(...vals, 1), step = 272 / Math.max(1, vals.length - 1);
    const pts = vals.map((v, j) => `${4 + j * step},${54 - v / mx * 48}`).join(" ");
    const m = c.mayor, bal = c.commute_balance ?? 0;
    el.innerHTML = `<div class="class">${c.capital ? "NEXUS · HAUPTKOLONIE" : c.population > 40000 ? "KOLONIE KLASSE I" : c.population > 12000 ? "KOLONIE KLASSE II" : "AUSSENPOSTEN"}</div>
      <h1>${esc(c.name)}</h1><div class="sub">SEKTOR ${esc(kreis.toUpperCase())} · AGS ${c.id}</div>
      <div class="big"><div><span class="lbl">Population</span><b>${N0(c.population)}</b></div><div><span class="lbl">Rang</span><b>${c.rank_pop ?? "–"} / ${this.cities.length}</b></div>
        <div><span class="lbl">Arbeitsplätze</span><b>${N0(c.emp_work ?? 0)}</b></div><div><span class="lbl">Transitsaldo</span><b style="color:${bal >= 0 ? "#3ef0ff" : "#ff3b4a"}">${bal > 0 ? "+" : ""}${N0(bal)}</b></div></div>
      <h3>Kommandantur</h3>
      <div class="cmd"><span>${esc(m?.title || "Bürgermeister")}</span><span>${m ? (m.vacant ? "vakant" : `${esc(m.name)}${m.party ? " · " + esc(m.party) : ""}`) : "unbekannt"}</span></div>
      <div class="cmd"><span>Profil</span><span>${esc(c.profile || "geheimgehalten")}</span></div>
      <h3>Telemetrie</h3>${gauges}
      ${vals.length ? `<h3>Credits · Gewerbesteuer ${ts.years[0]}–${ts.years.at(-1)}</h3>
      <svg viewBox="0 0 280 60" style="width:100%;height:auto;display:block" aria-label="Verlauf der Gewerbesteuer">
        <polyline points="${pts}" fill="none" stroke="#ffb020" stroke-width="1.6"/>
        <circle cx="${4 + (vals.length - 1) * step}" cy="${54 - vals.at(-1) / mx * 48}" r="3" fill="#ffb020"/>
      </svg>
      <div class="cmd" style="border:0"><span>${ts.years.at(-1)}</span><span style="color:#ffb020">${N1(vals.at(-1) / 1e6)} Mio. €</span></div>` : ""}`;
    if (notify) this.onSelect?.(c);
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

  // ── Eingabe ────────────────────────────────────────
  bindInput() {
    const cvs = this.cvs, cam = this.cam, pts = new Map();
    let drag = null, moved = 0;
    cvs.addEventListener("pointerdown", e => { cvs.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); drag = { x: e.clientX, y: e.clientY }; moved = 0; });
    cvs.addEventListener("pointermove", e => {
      if (pts.has(e.pointerId) && pts.size === 2) {
        const old = [...pts.values()], d0 = Math.hypot(old[0][0] - old[1][0], old[0][1] - old[1][1]);
        pts.set(e.pointerId, [e.clientX, e.clientY]);
        const nw = [...pts.values()], d1 = Math.hypot(nw[0][0] - nw[1][0], nw[0][1] - nw[1][1]);
        if (d0 > 0) this.zoomAt((nw[0][0] + nw[1][0]) / 2, (nw[0][1] + nw[1][1]) / 2, d1 / d0);
        moved = 99; return;
      }
      if (drag && pts.has(e.pointerId)) {
        const dx = e.clientX - drag.x, dy = e.clientY - drag.y; moved += Math.abs(dx) + Math.abs(dy);
        cam.x -= dx / cam.z; cam.y -= dy / cam.z; drag = { x: e.clientX, y: e.clientY }; pts.set(e.pointerId, [e.clientX, e.clientY]);
      }
      this.hover = this.pick(e.clientX, e.clientY); this.probe(this.hover);
    });
    const up = e => {
      pts.delete(e.pointerId);
      if (drag && moved < 6 && e.type === "pointerup") {
        const c = this.pick(e.clientX, e.clientY);
        const city = this.nearestCity(e.clientX, e.clientY) || (c >= 0 && this.W.gem[c] >= 0 ? this.cities[this.W.gem[c]] : null);
        if (city) this.showDossier(city);
      }
      if (!pts.size) drag = null;
    };
    cvs.addEventListener("pointerup", up); cvs.addEventListener("pointercancel", up);
    cvs.addEventListener("pointerleave", () => { this.hover = -1; });
    cvs.addEventListener("wheel", e => { e.preventDefault(); this.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0015))); }, { passive: false });
    addEventListener("keydown", e => {
      if (!this.active || e.target.closest?.("input, textarea")) return;
      const n = +e.key; if (n >= 1 && n <= Math.min(9, this.modes.length)) this.setMode(this.modes[n - 1].id);
    });
  }
  nearestCity(sx, sy) {
    let best = null, bd = 14;
    for (const c of this.cities) { const [x, y] = this.toScreen(...this.beaconBase(c)); const d = Math.hypot(x - sx, y - sy); if (d < bd) { bd = d; best = c; } }
    return best;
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
    const val = this.lens ? " · " + this.fmtLens(this.lens, this.lens.values[W.gem[i]]) : "";
    el.textContent = `SONDE · ZELLE ${i} · E ${N1(e / 1000)} N ${N1(n / 1000)} km · ${N0(W.elev[i])} m · ${g ? g.name.toUpperCase() : "–"} · ${land}${val}`;
  }
}
