// Stadtansicht: Gemeinde heranzoomen, Umland abdunkeln, Bezirke je Hex zeigen
import { esc, fmtInt, fmtPct } from "./format.js";

export class CityView {
  constructor(app) {
    this.app = app;
    this.active = false;
    this.data = app.districts;
    app.map.overlays.push((ctx, info) => this.draw(ctx, info));
  }

  open(c) {
    if (!c || !this.data) return;
    const d = this.data.cities[c.id];
    if (!d) return;
    this.active = true; this.city = c; this.d = d;
    const g = this.app.grid;
    // Ausschnitt so wählen, dass alle Hexes passen (Panel rechts berücksichtigen)
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const [i] of d.cells) { x0 = Math.min(x0, g.cx[i]); x1 = Math.max(x1, g.cx[i]); y0 = Math.min(y0, g.cy[i]); y1 = Math.max(y1, g.cy[i]); }
    const panelW = innerWidth > 720 ? 440 : 0;
    const vw = this.app.cam.vw - panelW - 40, vh = this.app.cam.vh - 170;
    const z = Math.min(4, Math.max(0.35, Math.min(vw / (x1 - x0 + 80), vh / (y1 - y0 + 80))));
    this.app.cam.flyTo((x0 + x1) / 2 + panelW / 2 / z, (y0 + y1) / 2 + 10 / z, z, 900);
    // Maske (alles außer der Gemeinde)
    this.mask = new Path2D();
    this.mask.rect(-1e5, -1e5, 2e5, 2e5);
    for (const [i] of d.cells) g.path(this.mask, i, 1.0);
    this.outline = this.app.map.outline(d.cells.map(x => x[0]));
    this.hud();
    this.app.banners.hidden = true;
    this.app.request();
  }

  close() {
    this.active = false;
    document.getElementById("cityhud")?.remove();
    this.app.banners.hidden = false;
    this.app.request();
  }

  hud() {
    document.getElementById("cityhud")?.remove();
    const c = this.city, cat = this.data.catalog, mix = this.d.mix;
    const el = document.createElement("div");
    el.id = "cityhud";
    el.innerHTML = `<span>${esc(c.name)}</span><small>${this.d.cells.length} Hexes · ${Object.keys(mix).length} Bezirkstypen</small><button class="close" style="position:static;width:24px;height:24px" aria-label="Stadtansicht verlassen">✕</button>`;
    el.querySelector("button").onclick = () => this.close();
    document.getElementById("app").appendChild(el);
    // Bezirks-Tab im Panel ergänzen
    const body = this.app.panel.querySelector(".panel-body");
    if (body && !body.querySelector("[data-districts]")) {
      const total = this.d.cells.length;
      const sec = document.createElement("section");
      sec.dataset.districts = "";
      sec.innerHTML = `<h3>Bezirke <small>${esc(this.data.note)}</small></h3><div class="bars">${Object.entries(mix).map(([t, n]) => {
        const k = cat.find(x => x.id === t);
        return `<div class="bar" title="${esc(k.rule)}"><span class="lbl">${esc(k.name)}</span><span class="t"><i style="width:${100 * n / total}%;--c:${k.color}"></i></span><span class="n">${n}</span></div>`;
      }).join("")}</div>`;
      body.prepend(sec);
    }
  }

  cellInfo(i) {
    const hit = this.d.cells.find(x => x[0] === i);
    if (!hit) return null;
    return { cat: this.data.catalog[hit[1]], label: hit[2] };
  }

  click(sx, sy) {
    const i = this.app.cellAtScreen(sx, sy);
    if (!this.cellInfo(i)) this.close();
  }

  frame() {}

  draw(ctx, info) {
    if (!this.active) return;
    const z = info.z, g = this.app.grid, cat = this.data.catalog;
    ctx.save();
    ctx.fillStyle = "rgba(10,13,15,.72)"; ctx.fill(this.mask, "evenodd");
    ctx.strokeStyle = "rgba(16,20,22,.9)"; ctx.lineWidth = 7 / z; ctx.stroke(this.outline);
    ctx.strokeStyle = "#e8b923"; ctx.lineWidth = 3 / z; ctx.stroke(this.outline);
    // Bezirksfarbe als Saum, Sonderbezirke mit Schild (ohne Überlappung)
    const placed = [], cam = this.app.cam;
    const order = [...this.d.cells].sort((a, b) => a[1] - b[1]);
    for (const [i, t, label] of order) {
      const k = cat[t];
      ctx.strokeStyle = k.color; ctx.globalAlpha = 0.75; ctx.lineWidth = 2.2 / Math.max(z, .6);
      ctx.beginPath(); g.path(ctx, i, 0.82); ctx.stroke();
      ctx.globalAlpha = 1;
      if (label && z > 0.4) {
        const x = g.cx[i], y = g.cy[i];
        const [sx, sy] = cam.toScreen(x, y);
        const est = Math.min(26, label.length) * 6.2 + 14;
        const box = [sx - est / 2, sy - 16, sx + est / 2, sy + 14];
        if (placed.some(p => box[0] < p[2] && box[2] > p[0] && box[1] < p[3] && box[3] > p[1])) continue;
        placed.push(box);
        ctx.save(); ctx.translate(x, y); ctx.scale(1 / z, 1 / z);
        ctx.font = `700 11px "Alegreya Sans", sans-serif`;
        const text = label.length > 26 ? label.slice(0, 25) + "…" : label;
        const tw = ctx.measureText(text).width, th = ctx.measureText(k.name.toUpperCase()).width;
        const wbox = Math.max(tw, th * 0.8) + 12;
        ctx.fillStyle = "rgba(16,20,22,.9)"; ctx.strokeStyle = k.color; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.roundRect(-wbox / 2, -16, wbox, 30, 4); ctx.fill(); ctx.stroke();
        ctx.fillStyle = k.color; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.font = `700 8.5px "Alegreya Sans", sans-serif`; ctx.fillText(k.name.toUpperCase(), 0, -7);
        ctx.fillStyle = "#efe6cf"; ctx.font = `700 11px "Alegreya Sans", sans-serif`; ctx.fillText(text, 0, 6);
        ctx.restore();
      }
    }
    ctx.restore();
  }
}
