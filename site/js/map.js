// Karten-Renderer: gebackene Gelände-Kacheln je Detailstufe + Live-Ebenen.
import { Terrain } from "./terrain.js";
import { KREIS_COLORS } from "./core/domain/kreis.js";

// Fläche jenseits des Hexgitters: gleiches Nebelgrau wie das Umland, damit Hochformat-Ansichten nicht abgeschnitten wirken
const OUTSIDE = "#3b3f41";

const chunkSize = lvl => Math.min(4096, Math.max(192, 512 / lvl));   // Kachelgröße in Weltpixeln (Bitmap ≈ 512 px)
const LEVELS = [0.125, 0.25, 0.5, 1, 2, 4, 6];
const MAX_CACHE = 140;

export class MapRenderer {
  constructor(canvas, world, grid, cam) {
    this.cv = canvas; this.ctx = canvas.getContext("2d");
    this.w = world; this.g = grid; this.cam = cam;
    this.terrain = new Terrain(world, grid);
    this.cache = new Map();                         // key "lvl:cx:cy" → {bmp, used}
    this.overlays = [];                             // (ctx, info) in Weltkoordinaten
    this.dirty = true;
    this.dpr = 1;
    this.prepareRivers();
    this.prepareBorders();
  }

  resize() {
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    const r = this.cv.getBoundingClientRect();
    this.cv.width = Math.round(r.width * this.dpr); this.cv.height = Math.round(r.height * this.dpr);
    this.cam.resize(r.width, r.height);
    this.dirty = true;
  }

  // ── Vorberechnung ──────────────────────────────────
  prepareRivers() {
    this.rivers = this.w.rivers.map(r => {
      const p = new Path2D(), pts = r.p;
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      p.moveTo(pts[0], pts[1]);
      for (let k = 0; k < pts.length; k += 2) {
        if (k) p.lineTo(pts[k], pts[k + 1]);
        x0 = Math.min(x0, pts[k]); x1 = Math.max(x1, pts[k]); y0 = Math.min(y0, pts[k + 1]); y1 = Math.max(y1, pts[k + 1]);
      }
      return { path: p, k: r.k, n: r.n, bb: [x0, y0, x1, y1] };
    });
    this.lakes = this.w.lakes.map(l => {
      const p = new Path2D(), pts = l.p;
      p.moveTo(pts[0], pts[1]);
      for (let k = 2; k < pts.length; k += 2) p.lineTo(pts[k], pts[k + 1]);
      p.closePath();
      return p;
    });
  }

  prepareBorders() {
    const g = this.g, w = this.w, C = g.corners;
    this.borderRegion = new Path2D(); this.borderKreis = new Path2D(); this.borderGem = new Path2D();
    this.kreisEdges = Array.from({ length: 6 }, () => new Path2D());
    for (let i = 0; i < g.N; i++) {
      for (let k = 0; k < 3; k++) {             // jede Kante nur einmal (Kanten 0–2 = rechte Seite)
        const j = g.neighbor(i, k);
        const oi = w.owner[i], oj = j >= 0 ? w.owner[j] : -1;
        if (oi < 0 && oj < 0) continue;
        const a = C[k], b = C[(k + 1) % 6], x = g.cx[i], y = g.cy[i];
        const seg = p => { p.moveTo(x + a[0], y + a[1]); p.lineTo(x + b[0], y + b[1]); };
        if (oi < 0 || oj < 0) seg(this.borderRegion);
        else if (oi !== oj) seg(this.borderKreis);
        else if (w.gem[i] !== w.gem[j]) seg(this.borderGem);
      }
      for (let k = 3; k < 6; k++) {
        const j = g.neighbor(i, k);
        if (j >= 0) continue;
        if (w.owner[i] >= 0) { const a = C[k], b = C[(k + 1) % 6]; this.borderRegion.moveTo(g.cx[i] + a[0], g.cy[i] + a[1]); this.borderRegion.lineTo(g.cx[i] + b[0], g.cy[i] + b[1]); }
      }
      // Kreis-Innenkanten zum Einfärben
      const oi = w.owner[i];
      if (oi < 0) continue;
      for (let k = 0; k < 6; k++) {
        const j = g.neighbor(i, k);
        if (j >= 0 && w.owner[j] === oi) continue;
        const a = C[k], b = C[(k + 1) % 6], x = g.cx[i], y = g.cy[i], s = 0.86;
        this.kreisEdges[oi].moveTo(x + a[0] * s, y + a[1] * s); this.kreisEdges[oi].lineTo(x + b[0] * s, y + b[1] * s);
      }
    }
  }

  // Umriss einer Zellmenge (für Auswahl)
  outline(cells) {
    const g = this.g, C = g.corners, set = new Set(cells), p = new Path2D();
    for (const i of cells) for (let k = 0; k < 6; k++) {
      const j = g.neighbor(i, k);
      if (j >= 0 && set.has(j)) continue;
      const a = C[k], b = C[(k + 1) % 6];
      p.moveTo(g.cx[i] + a[0], g.cy[i] + a[1]); p.lineTo(g.cx[i] + b[0], g.cy[i] + b[1]);
    }
    return p;
  }

  // ── Kacheln ────────────────────────────────────────
  level() {
    const want = this.cam.z * this.dpr;
    return LEVELS.find(l => l >= want * 0.95) ?? LEVELS[LEVELS.length - 1];
  }

  bake(lvl, cx, cy) {
    const CH = chunkSize(lvl), size = Math.ceil(CH * lvl);
    const cv = typeof OffscreenCanvas !== "undefined" ? new OffscreenCanvas(size, size) : Object.assign(document.createElement("canvas"), { width: size, height: size });
    const ctx = cv.getContext("2d");
    const x0 = cx * CH, y0 = cy * CH;
    ctx.scale(lvl, lvl); ctx.translate(-x0, -y0);
    ctx.fillStyle = OUTSIDE; ctx.fillRect(x0, y0, CH, CH);
    const cells = this.g.cellsIn(x0 - 30, y0 - 30, x0 + CH + 30, y0 + CH + 30);
    const detail = lvl <= 0.25 ? 0 : lvl < 1.5 ? 1 : 2;
    this.terrain.drawBase(ctx, cells, detail);
    // Seen und Flüsse
    ctx.fillStyle = "#3b7a9c"; for (const l of this.lakes) ctx.fill(l);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    for (const pass of [0, 1]) for (const r of this.rivers) {
      if (r.bb[2] < x0 - 10 || r.bb[0] > x0 + CH + 10 || r.bb[3] < y0 - 10 || r.bb[1] > y0 + CH + 10) continue;
      if (r.k === 1 && lvl < 0.5) continue;
      const wpx = r.k === 3 ? Math.max(4, 2.4 / lvl) : r.k === 2 ? Math.max(1.8, 1.5 / lvl) : Math.max(1, 0.9 / lvl);
      ctx.strokeStyle = pass ? "#4f93b8" : "rgba(20,48,60,.55)";
      ctx.lineWidth = pass ? wpx : wpx + Math.max(1.2, 1.2 / lvl);
      ctx.stroke(r.path);
    }
    if (detail >= 1) this.terrain.drawFeatures(ctx, cells, detail);
    // Grenzen
    if (detail >= 1) {
      ctx.strokeStyle = "rgba(20,16,10,.38)"; ctx.lineWidth = Math.max(.6, .8 / lvl); ctx.setLineDash([3, 2.5]);
      ctx.stroke(this.borderGem); ctx.setLineDash([]);
    }
    for (let k = 0; k < 6; k++) {
      ctx.strokeStyle = KREIS_COLORS[k] + "66"; ctx.lineWidth = Math.max(2, 2.5 / lvl); ctx.stroke(this.kreisEdges[k]);
    }
    ctx.strokeStyle = "rgba(16,20,22,.8)"; ctx.lineWidth = Math.max(2.4, 3.2 / lvl); ctx.stroke(this.borderKreis);
    ctx.strokeStyle = "rgba(239,230,207,.85)"; ctx.lineWidth = Math.max(1, 1.3 / lvl); ctx.setLineDash([6, 4]); ctx.stroke(this.borderKreis); ctx.setLineDash([]);
    ctx.strokeStyle = "rgba(16,20,22,.9)"; ctx.lineWidth = Math.max(4, 5 / lvl); ctx.stroke(this.borderRegion);
    ctx.strokeStyle = "#e8b923"; ctx.lineWidth = Math.max(1.6, 2 / lvl); ctx.stroke(this.borderRegion);
    return cv;
  }

  getChunk(lvl, cx, cy, allowBake) {
    const key = `${lvl}:${cx}:${cy}`;
    let e = this.cache.get(key);
    if (e) { e.used = performance.now(); return e.bmp; }
    if (!allowBake) return null;
    const bmp = this.bake(lvl, cx, cy);
    this.cache.set(key, { bmp, used: performance.now() });
    if (this.cache.size > MAX_CACHE) {
      const old = [...this.cache.entries()].sort((a, b) => a[1].used - b[1].used).slice(0, this.cache.size - MAX_CACHE);
      for (const [k] of old) this.cache.delete(k);
    }
    return bmp;
  }

  // Ersatz aus anderer Detailstufe, solange die Kachel fehlt
  fallback(ctx, lvl, x0, y0, CH, z) {
    for (const l of LEVELS) {
      if (l === lvl) continue;
      const C2 = chunkSize(l);
      for (let cy = Math.floor(y0 / C2); cy * C2 < y0 + CH; cy++) for (let cx = Math.floor(x0 / C2); cx * C2 < x0 + CH; cx++) {
        const b = this.cache.get(`${l}:${cx}:${cy}`);
        if (!b) continue;
        // nur den überlappenden Teil
        const sx = Math.max(x0, cx * C2), sy = Math.max(y0, cy * C2), ex = Math.min(x0 + CH, (cx + 1) * C2), ey = Math.min(y0 + CH, (cy + 1) * C2);
        ctx.drawImage(b.bmp, (sx - cx * C2) * l, (sy - cy * C2) * l, (ex - sx) * l, (ey - sy) * l, sx, sy, ex - sx + .5 / z, ey - sy + .5 / z);
      }
    }
  }

  // ── Zeichnen ───────────────────────────────────────
  draw(now) {
    const ctx = this.ctx, cam = this.cam, dpr = this.dpr;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = OUTSIDE; ctx.fillRect(0, 0, this.cv.width, this.cv.height);
    ctx.setTransform(cam.z * dpr, 0, 0, cam.z * dpr, (cam.vw / 2 - cam.x * cam.z) * dpr, (cam.vh / 2 - cam.y * cam.z) * dpr);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = "high";
    const [vx0, vy0, vx1, vy1] = cam.view();
    const lvl = this.level();
    const t0 = performance.now();
    let pending = false;
    const CH = chunkSize(lvl);
    const c0 = Math.max(0, Math.floor(vx0 / CH)), c1 = Math.floor(Math.min(this.w.width, vx1) / CH);
    const r0 = Math.max(0, Math.floor(vy0 / CH)), r1 = Math.floor(Math.min(this.w.height, vy1) / CH);
    for (let cy = r0; cy <= r1; cy++) for (let cx = c0; cx <= c1; cx++) {
      let bmp = this.getChunk(lvl, cx, cy, performance.now() - t0 < 14);
      if (bmp) ctx.drawImage(bmp, cx * CH, cy * CH, CH + 0.5 / cam.z, CH + 0.5 / cam.z);
      else { pending = true; this.fallback(ctx, lvl, cx * CH, cy * CH, CH, cam.z); }
    }
    const info = { lvl, view: [vx0, vy0, vx1, vy1], z: cam.z, now };
    for (const o of this.overlays) o(ctx, info);
    return pending;
  }
}
