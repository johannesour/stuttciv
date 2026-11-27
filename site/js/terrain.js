// Prozedurale Gelände-Art je Hex. Zeichnet in einen Kontext, der bereits in Weltkoordinaten transformiert ist.
import { rng } from "./hex.js";

const BASE = [
  [47, 104, 138],   // Wasser
  [118, 152, 72],   // Wiese
  [196, 176, 96],   // Acker
  [166, 150, 132],  // Stadt
];
const KREIS_COLORS = ["#e8b923", "#5aa9e6", "#c0353a", "#8cc152", "#b07ce8", "#e08a3c"];
export { KREIS_COLORS };

function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;

export class Terrain {
  constructor(world, grid) {
    this.w = world; this.g = grid;
    const N = grid.N;
    this.color = new Array(N);
    this.shade = new Float32Array(N);
    const E = world.elev;
    // Schummerung: Licht aus Nordwest, Gradient aus Nachbarhöhen
    for (let i = 0; i < N; i++) {
      const nw = grid.neighbor(i, 5), se = grid.neighbor(i, 2), w = grid.neighbor(i, 4), e = grid.neighbor(i, 1);
      const h = E[i];
      const dz = ((nw >= 0 ? E[nw] : h) - (se >= 0 ? E[se] : h)) + 0.5 * ((w >= 0 ? E[w] : h) - (e >= 0 ? E[e] : h));
      this.shade[i] = Math.max(-1, Math.min(1, dz / 90));
    }
    for (let i = 0; i < N; i++) this.color[i] = this.baseColor(i);
  }

  baseColor(i) {
    const w = this.w;
    let c = BASE[w.base[i]];
    const p = w.pct;
    if (w.base[i] !== 0) {
      // Mischfarben nach Anteilen
      const tot = p.grass[i] + p.crop[i] + p.forest[i] + 1;
      c = mix(c, BASE[2], 0.35 * p.crop[i] / tot);
      c = mix(c, [74, 112, 58], 0.45 * p.forest[i] / 100);
      c = mix(c, BASE[3], 0.6 * Math.min(1, p.built[i] / 60));
      // Höhe: Albhochfläche heller und kühler
      const h = Math.max(0, Math.min(1, (w.elev[i] - 300) / 550));
      c = mix(c, [176, 184, 140], h * 0.35);
    }
    return c;
  }

  // Farbe mit Licht und Nebel (außerhalb der Region)
  fill(i) {
    let c = this.color[i];
    const s = this.shade[i];
    c = s > 0 ? mix(c, [250, 240, 210], s * 0.22) : mix(c, [20, 26, 24], -s * 0.35);
    if (this.w.owner[i] < 0) c = mix([c[0] * .3 + c[1] * .59 + c[2] * .11, c[0] * .3 + c[1] * .59 + c[2] * .11, c[0] * .3 + c[1] * .59 + c[2] * .11], [26, 32, 36], 0.55);
    return c;
  }

  // Basis-Hexes einer Zellliste zeichnen
  drawBase(ctx, cells, detail) {
    const g = this.g;
    for (const i of cells) {
      const c = this.fill(i);
      ctx.fillStyle = rgb(c);
      ctx.beginPath(); g.path(ctx, i, 1.02); ctx.fill();
      if (detail >= 1 && this.w.owner[i] >= 0) {
        // feine Kante für die Hex-Lesbarkeit
        ctx.strokeStyle = "rgba(0,0,0,0.10)"; ctx.lineWidth = 0.6;
        ctx.beginPath(); g.path(ctx, i, 0.985); ctx.stroke();
      }
    }
  }

  drawFeatures(ctx, cells, detail) {
    const w = this.w, g = this.g, R = g.R;
    for (const i of cells) {
      if (w.base[i] === 0) continue;
      const fog = w.owner[i] < 0;
      if (fog && detail < 2) continue;
      const x = g.cx[i], y = g.cy[i], r = rng(i + 7);
      ctx.save();
      ctx.beginPath(); g.path(ctx, i, 0.97); ctx.clip();
      if (fog) ctx.globalAlpha = 0.35;
      const rel = w.rel[i];
      if (rel > 0) this.hills(ctx, x, y, R, r, rel, detail);
      switch (w.feat[i]) {
        case 1: this.forest(ctx, x, y, R, r, w.pct.forest[i], w.elev[i], detail); break;
        case 2: this.vineyard(ctx, x, y, R, r, detail); break;
        case 3: this.orchard(ctx, x, y, R, r, detail); break;
        case 4: this.industry(ctx, x, y, R, r); break;
        case 5: this.quarry(ctx, x, y, R, r); break;
        default: if (w.base[i] === 2 && detail >= 1) this.fields(ctx, x, y, R, r);
      }
      const built = w.pct.built[i];
      if (built > 12 && w.feat[i] !== 4) this.houses(ctx, x, y, R, r, built, detail);
      ctx.restore();
    }
  }

  hills(ctx, x, y, R, r, rel, detail) {
    const n = rel === 2 ? 2 : 1 + (r() < .5);
    for (let k = 0; k < n; k++) {
      const hx = x + (r() - .5) * R * .9, hy = y + (r() - .2) * R * .5, hw = R * (rel === 2 ? .75 : .6), hh = R * (rel === 2 ? .55 : .32);
      const grd = ctx.createLinearGradient(hx - hw, hy - hh, hx + hw * .5, hy);
      grd.addColorStop(0, "rgba(255,246,214,0.30)"); grd.addColorStop(1, "rgba(30,36,24,0.30)");
      ctx.fillStyle = grd;
      ctx.beginPath();
      if (rel === 2) { // Steilhang: zackiger Grat
        ctx.moveTo(hx - hw, hy); ctx.lineTo(hx - hw * .35, hy - hh * .8); ctx.lineTo(hx - hw * .1, hy - hh * .55); ctx.lineTo(hx + hw * .2, hy - hh); ctx.lineTo(hx + hw, hy);
      } else {
        ctx.moveTo(hx - hw, hy); ctx.quadraticCurveTo(hx, hy - hh * 2, hx + hw, hy);
      }
      ctx.closePath(); ctx.fill();
      if (detail >= 1) { ctx.strokeStyle = "rgba(40,36,20,0.28)"; ctx.lineWidth = .8; ctx.stroke(); }
    }
  }

  forest(ctx, x, y, R, r, pct, elev, detail) {
    const n = detail >= 2 ? 9 + (pct / 10 | 0) : 6;
    const conifer = elev > 480 ? 0.6 : 0.25;
    const pts = [];
    for (let k = 0; k < n; k++) pts.push([x + (r() - .5) * R * 1.6, y + (r() - .5) * R * 1.5, r()]);
    pts.sort((a, b) => a[1] - b[1]);
    for (const [tx, ty, t] of pts) {
      const s = R * (0.16 + t * 0.08);
      if (t < conifer) {
        ctx.fillStyle = "#2f5a38";
        ctx.beginPath(); ctx.moveTo(tx, ty - s * 1.7); ctx.lineTo(tx + s * .8, ty + s * .4); ctx.lineTo(tx - s * .8, ty + s * .4); ctx.closePath(); ctx.fill();
        if (detail >= 2) { ctx.fillStyle = "rgba(255,255,255,.12)"; ctx.beginPath(); ctx.moveTo(tx, ty - s * 1.7); ctx.lineTo(tx - s * .8, ty + s * .4); ctx.lineTo(tx - s * .1, ty + s * .2); ctx.fill(); }
      } else {
        ctx.fillStyle = "#3e6e36";
        ctx.beginPath(); ctx.arc(tx, ty - s * .3, s, 0, 7); ctx.fill();
        if (detail >= 2) { ctx.fillStyle = "rgba(220,240,160,.22)"; ctx.beginPath(); ctx.arc(tx - s * .3, ty - s * .6, s * .45, 0, 7); ctx.fill(); }
      }
    }
  }

  vineyard(ctx, x, y, R, r, detail) {
    // Rebzeilen hangparallel
    ctx.save(); ctx.translate(x, y); ctx.rotate(-0.5 + r() * .3);
    ctx.fillStyle = "rgba(150,170,80,.35)"; ctx.fillRect(-R, -R, 2 * R, 2 * R);
    ctx.strokeStyle = "#5b6b2a"; ctx.lineWidth = detail >= 2 ? 1.6 : 1.2;
    for (let k = -R; k < R; k += R / (detail >= 2 ? 6 : 4)) {
      ctx.beginPath(); ctx.moveTo(-R, k); ctx.lineTo(R, k); ctx.setLineDash(detail >= 2 ? [2.2, 1.6] : []); ctx.stroke();
    }
    ctx.setLineDash([]);
    if (detail >= 2) { // Trauben
      ctx.fillStyle = "#6d2f5e";
      for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc((r() - .5) * R * 1.3, (r() - .5) * R * 1.3, 1.3, 0, 7); ctx.fill(); }
    }
    ctx.restore();
  }

  orchard(ctx, x, y, R, r, detail) {
    // Streuobstwiese: locker verteilte runde Bäume
    const n = detail >= 2 ? 9 : 6;
    for (let k = 0; k < n; k++) {
      const tx = x + (r() - .5) * R * 1.5, ty = y + (r() - .5) * R * 1.4, s = R * .11;
      ctx.fillStyle = "rgba(40,50,20,.25)"; ctx.beginPath(); ctx.ellipse(tx + 1, ty + s * .9, s, s * .4, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#5f8f3a"; ctx.beginPath(); ctx.arc(tx, ty, s, 0, 7); ctx.fill();
      if (detail >= 2 && r() < .5) { ctx.fillStyle = r() < .5 ? "#d9452f" : "#f0c43a"; ctx.beginPath(); ctx.arc(tx + s * .3, ty - s * .2, 1, 0, 7); ctx.fill(); }
    }
  }

  fields(ctx, x, y, R, r) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(r() * Math.PI);
    const tints = ["rgba(230,205,110,.35)", "rgba(150,165,70,.30)", "rgba(180,140,80,.28)"];
    for (let k = -2; k < 2; k++) { ctx.fillStyle = tints[(k + 2 + (r() * 3 | 0)) % 3]; ctx.fillRect(-R, k * R * .5, 2 * R, R * .5 - .6); }
    ctx.restore();
  }

  houses(ctx, x, y, R, r, built, detail) {
    const n = Math.min(26, Math.round(built / (detail >= 2 ? 3.5 : 6)));
    const roofs = ["#b8553a", "#a3472f", "#c76a45", "#8e5040", "#9a9a98"];
    const items = [];
    for (let k = 0; k < n; k++) items.push([x + (r() - .5) * R * 1.55, y + (r() - .5) * R * 1.45, r()]);
    items.sort((a, b) => a[1] - b[1]);
    for (const [hx, hy, t] of items) {
      const big = built > 60 && t < .25;
      const s = R * (big ? .2 : .12);
      ctx.fillStyle = big ? "#d8d0c4" : "#e9dfcc"; ctx.fillRect(hx - s, hy - s * .3, s * 2, s * 1.1 * (big ? 1.8 : 1));
      ctx.fillStyle = big ? "#7f8a92" : roofs[(t * 10 | 0) % roofs.length];
      ctx.beginPath(); ctx.moveTo(hx - s * 1.15, hy - s * .25); ctx.lineTo(hx, hy - s * (big ? .9 : 1.15)); ctx.lineTo(hx + s * 1.15, hy - s * .25); ctx.closePath(); ctx.fill();
    }
  }

  industry(ctx, x, y, R, r) {
    ctx.fillStyle = "rgba(120,118,112,.55)"; ctx.fillRect(x - R * .8, y - R * .5, R * 1.6, R * 1.1);
    for (let k = 0; k < 3; k++) {
      const hx = x - R * .7 + k * R * .48, hy = y - R * .25 + (r() - .5) * R * .4;
      ctx.fillStyle = "#8b9196"; ctx.fillRect(hx, hy, R * .42, R * .3);
      ctx.fillStyle = "#5d646a";
      ctx.beginPath(); for (let s = 0; s < 3; s++) { ctx.moveTo(hx + s * R * .14, hy); ctx.lineTo(hx + s * R * .14, hy - R * .1); ctx.lineTo(hx + (s + 1) * R * .14, hy); } ctx.fill();
    }
    ctx.fillStyle = "#4d5458"; ctx.fillRect(x + R * .45, y - R * .75, R * .08, R * .5);
  }

  quarry(ctx, x, y, R) {
    for (let k = 3; k > 0; k--) {
      ctx.fillStyle = `rgba(${200 + k * 12},${196 + k * 10},${180 + k * 8},.8)`;
      ctx.beginPath(); ctx.ellipse(x, y, R * .25 * k, R * .17 * k, -.3, 0, 7); ctx.fill();
    }
  }
}
