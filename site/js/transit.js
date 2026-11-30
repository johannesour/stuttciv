// S-Bahn- und Stadtbahnnetz (VVS) im Netzplan-Stil: Linien auf gemeinsamen Gleisen laufen parallel
// nebeneinander. Gezeichnet wird in Bildschirmkoordinaten über eine Projektionsfunktion, damit
// derselbe Code für die flache Civ-Karte und die geneigte Sci-Fi-Projektion funktioniert.
import { safeColor, esc } from "./format.js";

export class Transit {
  constructor(data) {
    this.lines = data.lines.map(l => ({ ...l, colour: safeColor(l.colour), ref: String(l.ref ?? "") }));
    this.stops = data.stops;
    this.segments = data.segments.map(s => ({ ...s, n: s.p.length / 2, lines: s.l.map(i => data.lines[i]) }));
    // U zuerst (unten), S oben drauf
    this.segments.sort((a, b) => (a.lines[0].mode === "s") - (b.lines[0].mode === "s"));
    this.buf = new Float32Array(Math.max(...this.segments.map(s => s.p.length)) + 4);
    this.hits = [];
  }

  // proj(x, y) → [sx, sy]; opt: { z, style: "civ" | "scifi", view: [w, h], labels: bool, focus: Set<ref> }
  draw(ctx, proj, opt) {
    const { z, style, view } = opt, civ = style === "civ";
    const w = Math.max(1.4, Math.min(4.2, 1 + z * 1.6)) * (civ ? 1 : .72);
    ctx.save(); ctx.lineCap = "butt"; ctx.lineJoin = "round";
    const P = this.buf, onScreen = [];
    for (const s of this.segments) {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (let i = 0; i < s.n; i++) {
        const [x, y] = proj(s.p[2 * i], s.p[2 * i + 1]); P[2 * i] = x; P[2 * i + 1] = y;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      if (x1 < -20 || y1 < -20 || x0 > view[0] + 20 || y0 > view[1] + 20) continue;
      onScreen.push(s);
      const pts = Array.from(P.subarray(0, s.n * 2)), k = s.lines.length, lw = s.lines[0].mode === "s" ? w : w * .8;
      // Ummantelung
      this.path(ctx, pts, 0);
      ctx.strokeStyle = civ ? "rgba(16,20,22,.85)" : "rgba(4,7,12,.9)"; ctx.lineWidth = k * lw + (civ ? 2.4 : 2); ctx.stroke();
      s.lines.forEach((ln, i) => {
        const off = (i - (k - 1) / 2) * lw;
        this.path(ctx, pts, off);
        const dim = opt.focus && !opt.focus.has(ln.ref);
        ctx.globalAlpha = dim ? .18 : 1;
        ctx.strokeStyle = ln.colour; ctx.lineWidth = lw * (civ ? .92 : .8);
        if (!civ) { ctx.shadowColor = ln.colour; ctx.shadowBlur = 6; }
        ctx.stroke(); ctx.shadowBlur = 0; ctx.globalAlpha = 1;
      });
    }
    this.drawStops(ctx, proj, opt, w);
    ctx.restore();
  }

  // Polylinie mit seitlichem Versatz (Gehrung an den Knicken, begrenzt)
  path(ctx, p, off) {
    const n = p.length / 2;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      let nx = 0, ny = 0;
      if (off) {
        const a = i > 0 ? i - 1 : i, b = i < n - 1 ? i + 1 : i;
        let dx = p[2 * b] - p[2 * a], dy = p[2 * b + 1] - p[2 * a + 1];
        const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
        nx = -dy * off; ny = dx * off;
      }
      ctx[i ? "lineTo" : "moveTo"](p[2 * i] + nx, p[2 * i + 1] + ny);
    }
  }

  drawStops(ctx, proj, opt, w) {
    const { z, style, view } = opt, civ = style === "civ";
    this.hits = [];
    if (z < .32) return;
    const placed = [];
    const big = this.stops.filter(s => s.l.length > 1 || s.mode === "s");
    const list = z < .8 ? big : this.stops;
    for (const s of list) {
      const [x, y] = proj(s.x, s.y);
      if (x < -10 || y < -10 || x > view[0] + 10 || y > view[1] + 10) continue;
      const hub = s.l.length >= 3, r = (hub ? 3.4 : s.mode === "s" ? 2.6 : 2) * Math.min(1.5, .7 + z * .4);
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7);
      ctx.fillStyle = civ ? "#fff8e2" : "#04070c"; ctx.fill();
      ctx.strokeStyle = civ ? "#14191b" : "#d8f6fa"; ctx.lineWidth = civ ? 1.4 : 1.2; ctx.stroke();
      this.hits.push({ x, y, r: r + 4, s });
      const showLabel = opt.labels && (hub ? z > 1 : s.mode === "s" ? z > 2 : z > 3);
      if (!showLabel) continue;
      ctx.font = civ ? `600 11px "Alegreya Sans", sans-serif` : `600 10px "Chakra Petch", sans-serif`;
      const t = civ ? s.name : s.name.toUpperCase(), tw = ctx.measureText(t).width, bx = x + r + 4, by = y - 7;
      if (placed.some(p => bx < p[2] && bx + tw > p[0] && by < p[3] && by + 14 > p[1])) continue;
      placed.push([bx, by, bx + tw, by + 14]);
      ctx.textBaseline = "middle"; ctx.textAlign = "left";
      ctx.lineWidth = 3; ctx.strokeStyle = civ ? "rgba(16,20,22,.85)" : "rgba(4,7,12,.9)"; ctx.strokeText(t, bx, y);
      ctx.fillStyle = civ ? "#fff8e2" : "#a8f6ff"; ctx.fillText(t, bx, y);
    }
  }

  hit(sx, sy) {
    for (let i = this.hits.length - 1; i >= 0; i--) { const h = this.hits[i]; if (Math.hypot(h.x - sx, h.y - sy) <= h.r) return h.s; }
    return null;
  }

  badges(stop) {
    return stop.l.map(i => this.lines[i]).map(l => `<span class="line-badge" style="background:${l.colour}">${esc(l.ref)}</span>`).join("");
  }
  linesOf(stop) { return stop.l.map(i => this.lines[i]); }
}
