// Karten-Ebenen der Civ-Ansicht: zeichnet Wunder und alles, was die Erweiterungen an Orten, Strömen, Wegen und Netzen anmelden
import { icon } from "./icons.js";
import { fmtShort, esc, safeColor } from "./format.js";
import { sprite, drawSprite, motifOf } from "./sprites.js";
import { Transit } from "./transit.js";

const KIND_COLOR = { landmark: "#e8b923", museum: "#b07ce8", leisure: "#8cc152", natural: "#a7c4a0", science: "#5aa9e6", company: "#e08a3c" };

const BIG = new Set(["Fernsehturm", "Residenzschloss", "Wilhelma", "Mercedes-Benz Museum", "Porsche Museum", "Uni Stuttgart", "Bosch", "Mercedes-Benz", "Porsche", "Weissenhofsiedlung", "Burg Teck", "Hohenstaufen", "Uni Hohenheim", "Flughafen"]);
const ROADS = [["secondary", "#f4ecd6", 1.1, .7], ["primary", "#f2d14b", 1.8, .3], ["motorway", "#e8833a", 2.6, 0]];   // Art, Farbe, Breite, ab Zoom

export class Layers {
  constructor(app) {
    this.app = app;
    this.model = app.layerModel;   // welche Ebenen es gibt und welche sichtbar sind (core/layers.js)
    this.hits = [];
    this.art = new Map(this.model.ext.map(l => [l.id, this.prepare(l)]));
    this.renderToggles();
  }

  on(id) { return this.model.isOn(id, "civ"); }

  renderToggles() {
    const el = document.getElementById("layer-toggles");
    el.innerHTML = this.model.list("civ").map(l => `<button class="chip" data-layer="${esc(l.id)}" aria-pressed="${this.on(l.id)}" title="${esc(l.label.civ)}">${icon(l.icon)}<span class="lbl">${esc(l.label.civ)}</span></button>`).join("");
    el.addEventListener("click", e => { const b = e.target.closest("[data-layer]"); if (b) this.model.toggle(b.dataset.layer); });
    this.app.store.subscribe((st, { changed }) => {
      if (!changed.has("layers")) return;
      el.querySelectorAll("[data-layer]").forEach(b => b.setAttribute("aria-pressed", this.on(b.dataset.layer)));
      this.app.request();
    });
  }

  // Pfade einmal bauen, gezeichnet wird in jedem Bild
  prepare(l) {
    const ways = {}, byId = this.app.byId;
    for (const w of l.ways) {
      const p = ways[w.kind] ??= new Path2D();
      p.moveTo(w.p[0], w.p[1]); for (let k = 2; k < w.p.length; k += 2) p.lineTo(w.p[k], w.p[k + 1]);
    }
    const flows = l.flows.map(r => {
      const a = byId.get(r.from), b = byId.get(r.to), dx = b.x - a.x, dy = b.y - a.y;
      const p = new Path2D(); p.moveTo(a.x, a.y); p.quadraticCurveTo((a.x + b.x) / 2 - dy * 0.18, (a.y + b.y) / 2 + dx * 0.18, b.x, b.y);
      return { ...r, p, color: safeColor(r.color) };
    });
    return { ways, flows, net: l.net && new Transit(l.net) };
  }

  // ── Zeichnen ───────────────────────────────────────
  draw(ctx, info) {
    const z = info.z, app = this.app;
    const on = this.model.ext.filter(l => this.on(l.id));
    this.hits = [];
    if (!app.cityview?.active) this.drawLabels(ctx, info);
    for (const l of on) if (l.ways.length) this.drawWays(ctx, info, l);
    for (const l of on) if (l.flows.length) this.drawFlows(ctx, info, this.art.get(l.id).flows);
    app.animating = !!app.cityview?.active || on.some(l => l.flows.length);
    for (const l of this.model.ext) {
      const net = this.art.get(l.id).net;
      if (!net) continue;
      if (!on.includes(l)) { net.hits = []; continue; }
      const cam = app.cam, dpr = app.map.dpr;
      ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      net.draw(ctx, (x, y) => cam.toScreen(x, y), { z, style: "civ", view: [cam.vw, cam.vh], labels: !app.cityview?.active });
      ctx.restore();
    }
    if (app.cityview?.active) return;
    // Illustrationen in Bildschirmkoordinaten
    const items = [];
    if (this.on("wonders")) for (const w of app.wonders.wonders) {
      const big = BIG.has(w.short);
      if (z < (big ? 0.2 : 0.55)) continue;
      items.push({ kind: "wonder", it: w, color: KIND_COLOR[w.kind], r: big ? 12 : 10, label: z > (big ? 0.7 : 1.1) ? w.short : null });
    }
    for (const l of on) for (const s of l.sites) {
      if (z > (s.minZoom?.civ ?? l.minZoom ?? .3)) items.push({ kind: "site", it: s, color: s.color.civ, r: s.size?.civ ?? 8, label: z > (s.labelZoom ?? l.labelZoom ?? 1.2) ? s.label ?? s.short ?? s.name : null });
    }
    this.drawSprites(ctx, items, info);
  }

  drawLabels(ctx, info) {
    const z = info.z;
    if (!this.app.labels || z > 1.1) return;
    ctx.save();
    const a = Math.min(1, (1.1 - z) / 0.4);
    ctx.globalAlpha = 0.42 * a;
    ctx.fillStyle = "#f6edd2"; ctx.strokeStyle = "rgba(16,20,22,.55)";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    const size = (11 + 6 * Math.min(1, z / 0.5)) / z;
    ctx.font = `700 ${size}px "Alegreya SC", Georgia, serif`;
    ctx.lineWidth = size * 0.12;
    for (const l of this.app.labels) {
      ctx.save(); ctx.translate(l.x, l.y); ctx.rotate(l.rot * Math.PI / 180);
      const t = l.name.toUpperCase().split("").join(" ");
      ctx.strokeText(t, 0, 0); ctx.fillText(t, 0, 0); ctx.restore();
    }
    ctx.restore();
  }

  drawWays(ctx, info, l) {
    const z = info.z, P = this.art.get(l.id).ways, shown = new Set(this.model.ways(l, "civ").map(w => w.kind));
    ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
    // Schiene: dunkle Linie mit hellen Querstrichen (klassische Kartensignatur)
    const rw = (z < 0.5 ? 0.9 : 1.3) / z;   // Bildschirm-Pixel → Welt
    if (z > 0.45 && shown.has("tram")) { ctx.strokeStyle = "rgba(150,100,190,.85)"; ctx.lineWidth = rw * 0.9; ctx.stroke(P.tram); }
    for (const k of z < 0.35 ? ["rail"] : ["branch", "rail"]) {
      if (!shown.has(k)) continue;
      ctx.strokeStyle = "#2a2622"; ctx.lineWidth = rw * (k === "rail" ? 1.6 : 1.1); ctx.stroke(P[k]);
      if (z > 0.5) { ctx.strokeStyle = "#efe6cf"; ctx.lineWidth = rw * (k === "rail" ? 0.8 : 0.5); ctx.setLineDash([4 / z, 4 / z]); ctx.stroke(P[k]); ctx.setLineDash([]); }
    }
    const k = Math.min(1.6, Math.max(0.55, z * 1.3));   // Linien wachsen mit dem Zoom etwas mit
    for (const [kind, col, w, from] of ROADS) {
      if (z < from || !shown.has(kind)) continue;
      ctx.strokeStyle = "rgba(30,24,16,.7)"; ctx.lineWidth = (w * k + 1.2) / z; ctx.stroke(P[kind]);
      ctx.strokeStyle = col; ctx.lineWidth = w * k / z; ctx.stroke(P[kind]);
    }
    // Autobahn-Schilder
    if (z > 0.35) this.roadShields(ctx, info, l.ways);
    // Bahnhöfe
    if (z > 0.9) {
      for (const s of l.stations) {
        const r = (s.kind === "fern" ? 5 : s.kind === "s" ? 3.2 : 2.4) / z;
        ctx.fillStyle = "#efe6cf"; ctx.strokeStyle = "#2a2622"; ctx.lineWidth = 1.2 / z;
        ctx.beginPath(); ctx.arc(s.x, s.y, r, 0, 7); ctx.fill(); ctx.stroke();
        if (z > 2.2 || (s.kind === "fern" && z > 1.2)) {
          ctx.font = `600 ${11 / z}px "Alegreya Sans", sans-serif`; ctx.fillStyle = "#efe6cf"; ctx.strokeStyle = "rgba(16,20,22,.85)"; ctx.lineWidth = 3 / z;
          ctx.textAlign = "left"; ctx.textBaseline = "middle";
          ctx.strokeText(s.name, s.x + r + 3 / z, s.y); ctx.fillText(s.name, s.x + r + 3 / z, s.y);
        }
      }
    }
    ctx.restore();
  }

  roadShields(ctx, info, ways) {
    const z = info.z, seen = new Set(), [x0, y0, x1, y1] = info.view;
    for (const r of ways) {
      if (r.kind !== "motorway" || !r.ref || seen.has(r.ref)) continue;
      const k = Math.floor(r.p.length / 4) * 2, x = r.p[k], y = r.p[k + 1];
      if (x < x0 || x > x1 || y < y0 || y > y1) continue;
      seen.add(r.ref);
      ctx.save(); ctx.translate(x, y); ctx.scale(1 / z, 1 / z);
      ctx.font = `800 10px "Alegreya Sans", sans-serif`;
      const w = ctx.measureText(r.ref).width + 8;
      ctx.fillStyle = "#2a5db0"; ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.roundRect(-w / 2, -7, w, 14, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(r.ref, 0, 0.5);
      ctx.restore();
    }
  }

  drawFlows(ctx, info, flows) {
    const z = info.z, t = info.now / 1000, sel = this.app.sel?.id;
    ctx.save(); ctx.lineCap = "round";
    const max = flows[0].n;
    for (const r of flows) {
      const dim = sel && r.from !== sel && r.to !== sel;
      const w = (1 + 7 * Math.sqrt(r.n / max)) / Math.sqrt(z);
      ctx.globalAlpha = dim ? 0.15 : 0.9;
      ctx.strokeStyle = "rgba(16,20,22,.8)"; ctx.lineWidth = w + 2 / z; ctx.stroke(r.p);
      ctx.strokeStyle = r.color; ctx.lineWidth = w; ctx.stroke(r.p);
      // fließende Punkte Richtung Arbeitsort
      ctx.strokeStyle = "rgba(255,248,220,.9)"; ctx.lineWidth = w * 0.45;
      const dash = 3 / z, gap = 14 / z;
      ctx.setLineDash([dash, gap]); ctx.lineDashOffset = -(t * 30 / z) % (dash + gap);
      ctx.stroke(r.p); ctx.setLineDash([]);
    }
    ctx.restore();
  }

  focus() { const { sel } = this.app.store.get(); return sel?.kind === "wonder" ? this.app.sel : this.model.find(sel)?.obj; }

  // Gebäude-Illustrationen: Größe wächst mit dem Zoom, Fußpunkt auf dem Ort
  drawSprites(ctx, items, info) {
    const cam = this.app.cam, dpr = this.app.map.dpr, z = info.z;
    const f = Math.max(.62, Math.min(1.55, .5 + z * .55));
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const placed = [];
    // Der ausgewählte Ort zuerst: ihn darf kein Nachbar verdrängen, und er bekommt immer seinen Namen
    const focus = this.focus();
    items.sort((a, b) => (b.it === focus) - (a.it === focus) || b.r - a.r);
    for (const m of items) {
      const [sx, sy] = cam.toScreen(m.it.x, m.it.y);
      const size = m.r * 3.3 * f, cy = sy - size * .32;
      if (sx < -size || sy < -size || sx > cam.vw + size || sy > cam.vh + size) continue;
      if (placed.some(p => Math.abs(p[0] - sx) < (p[2] + size) * .36 && Math.abs(p[1] - cy) < (p[2] + size) * .3)) continue;
      placed.push([sx, cy, size]);
      const foot = sy + size * .12;
      ctx.fillStyle = "rgba(0,0,0,.32)"; ctx.beginPath(); ctx.ellipse(sx + 2, foot, size * .42, size * .1, 0, 0, 7); ctx.fill();
      drawSprite(ctx, sprite(motifOf(m.kind, m.it), "civ", size, m.color, m.it), sx, foot);
      if (m.it === focus) m.label ??= m.it.label ?? m.it.short ?? m.it.name;
      if (m.label) {
        ctx.font = `600 11.5px "Alegreya Sans", sans-serif`; ctx.textBaseline = "middle"; ctx.textAlign = "center";
        const w = ctx.measureText(m.label).width;
        ctx.fillStyle = "rgba(16,20,22,.85)"; ctx.beginPath(); ctx.roundRect(sx - w / 2 - 5, foot + 4, w + 10, 16, 3); ctx.fill();
        ctx.fillStyle = m.color; ctx.fillRect(sx - w / 2 - 5, foot + 4, 2.5, 16);
        ctx.fillStyle = "#efe6cf"; ctx.fillText(m.label, sx, foot + 12.5);
      }
      this.hits.push({ sx, sy: cy, r: size * .45, m });
    }
    ctx.restore();
  }

  hit(sx, sy) {
    for (let i = this.hits.length - 1; i >= 0; i--) { const h = this.hits[i]; if (Math.hypot(h.sx - sx, h.sy - sy) <= h.r) return h.m; }
    for (const l of this.model.ext) { const st = this.on(l.id) && this.art.get(l.id).net?.hit(sx, sy); if (st) return { kind: "stop", it: st, layer: l }; }
    return null;
  }

  tooltip(m) {
    const it = m.it;
    const city = it.city ? this.app.byId.get(it.city)?.name : "";
    if (m.kind === "wonder") {
      const met = it.metrics ?? {};
      const row = (l, v) => v ? `<div class="row"><span>${l}</span><span>${v}</span></div>` : "";
      const badges = this.app.registry?.badges("wonder", it) ?? [];
      return `<b>${esc(it.name)}</b><div class="row"><span>${esc(it.kind_label)}</span><span>${esc(city)}</span></div>` +
        badges.map(b => `<div class="row"><span>${esc(b.name)}</span><span>${esc(b.label)}</span></div>`).join("") +
        row("Beschäftigte", met.employees && `${fmtShort(met.employees.value)}${met.employees.year ? " (" + met.employees.year + ")" : ""}`) +
        row("Studierende", met.students && `${fmtShort(met.students.value)}${met.students.year ? " (" + met.students.year + ")" : ""}`) +
        row("Besucher", met.visitors && `${fmtShort(met.visitors.value)} (${met.visitors.year})`) +
        row("Seit", met.inception);
    }
    if (m.kind === "stop") return `<b>${esc(it.name)}</b><div class="row"><span>${esc(m.layer.net.modes[it.mode])}${city ? " · " + esc(city) : ""}</span></div><div class="badges">${this.art.get(m.layer.id).net.badges(it)}</div>`;
    if (m.kind === "site") return `<b>${esc(it.name)}</b><div class="row"><span>${esc(it.sub)}</span><span>${esc(it.value ?? city)}</span></div>` +
      (it.tip ?? []).map(([a, b]) => `<div class="row"><span>${esc(a)}</span>${b == null ? "" : `<span>${esc(b)}</span>`}</div>`).join("");
    return "";
  }

  open(m) {
    const c = m.it.city ? this.app.byId.get(m.it.city) : null;
    if (m.kind === "stop") return this.app.select(this.model.selOf("stop", m.it));
    if (m.kind === "wonder") return this.app.openWonder(m.it);
    if (c) this.app.openCity(c);
  }
}
