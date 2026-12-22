// Karten-Ebenen: Verkehr, Wunder, Ressourcen, Pendler, Landschaften und die Ebenen der Erweiterungen
import { icon } from "./icons.js";
import { fmt, fmtInt, fmtShort, esc } from "./format.js";
import { KREIS_COLORS } from "./terrain.js";
import { sprite, drawSprite, motifOf } from "./sprites.js";
import { Transit } from "./transit.js";

const LAYERS = [
  { id: "wonders", label: "Wunder", ic: "star", on: true },
  { id: "resources", label: "Ressourcen", ic: "gem", on: true },
  { id: "transit", label: "S- & U-Bahn", ic: "train", on: true },
  { id: "transport", label: "Verkehr", ic: "car", on: true },
  { id: "champions", label: "Weltmarktführer", ic: "gold", on: true },
  { id: "research", label: "Forschung", ic: "sci", on: true },
  { id: "startups", label: "Gründer", ic: "jobs", on: false },
  { id: "commuters", label: "Pendler", ic: "route", on: false },
];

const KIND_COLOR = { landmark: "#e8b923", museum: "#b07ce8", leisure: "#8cc152", natural: "#a7c4a0", science: "#5aa9e6", company: "#e08a3c" };

// Kleine Vektor-Glyphen für Medaillons (Mittelpunkt 0,0, Radius ~1)
const GLYPH = {
  landmark(c) { c.beginPath(); c.moveTo(-.15, -.75); c.lineTo(.15, -.75); c.lineTo(.3, .6); c.lineTo(-.3, .6); c.closePath(); c.fill(); c.fillRect(-.5, .55, 1, .2); },
  museum(c) { c.beginPath(); c.moveTo(0, -.75); c.lineTo(.7, -.35); c.lineTo(-.7, -.35); c.closePath(); c.fill(); for (const x of [-.45, -.15, .15, .45]) c.fillRect(x - .07, -.3, .14, .75); c.fillRect(-.7, .45, 1.4, .2); },
  leisure(c) { star(c, .75); c.fill(); },
  natural(c) { c.beginPath(); c.moveTo(-.8, .6); c.lineTo(-.15, -.6); c.lineTo(.2, 0); c.lineTo(.4, -.3); c.lineTo(.85, .6); c.closePath(); c.fill(); },
  science(c) { c.beginPath(); c.moveTo(-.22, -.75); c.lineTo(.22, -.75); c.lineTo(.22, -.2); c.lineTo(.65, .65); c.lineTo(-.65, .65); c.lineTo(-.22, -.2); c.closePath(); c.fill(); },
  company(c) { c.beginPath(); c.moveTo(-.75, .65); c.lineTo(-.75, -.1); c.lineTo(-.3, .2); c.lineTo(-.3, -.1); c.lineTo(.15, .2); c.lineTo(.15, -.75); c.lineTo(.5, -.75); c.lineTo(.5, .2); c.lineTo(.75, .2); c.lineTo(.75, .65); c.closePath(); c.fill(); },
  thermal(c) { c.beginPath(); c.moveTo(.15, -.8); c.lineTo(-.45, .1); c.lineTo(-.02, .1); c.lineTo(-.2, .8); c.lineTo(.45, -.15); c.lineTo(.02, -.15); c.closePath(); c.fill(); },
  hydro(c) { c.beginPath(); c.moveTo(0, -.8); c.bezierCurveTo(.5, -.1, .6, .2, .6, .3); c.arc(0, .3, .6, 0, Math.PI); c.bezierCurveTo(-.6, .2, -.5, -.1, 0, -.8); c.fill(); },
  solar(c) { c.beginPath(); c.arc(0, 0, .38, 0, 7); c.fill(); c.lineWidth = .14; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; c.beginPath(); c.moveTo(Math.cos(a) * .52, Math.sin(a) * .52); c.lineTo(Math.cos(a) * .8, Math.sin(a) * .8); c.stroke(); } },
  quarry(c) { c.beginPath(); c.moveTo(-.7, .6); c.lineTo(-.4, .2); c.lineTo(-.1, .2); c.lineTo(.15, -.2); c.lineTo(.45, -.2); c.lineTo(.7, -.6); c.lineTo(.7, .6); c.closePath(); c.fill(); },
  mineral(c) { c.beginPath(); c.arc(0, .35, .55, Math.PI, 0); c.fill(); c.fillRect(-.08, -.6, .16, .7); c.beginPath(); c.arc(-.3, -.45, .18, 0, 7); c.arc(.3, -.45, .18, 0, 7); c.fill(); },
  wine(c) { for (const [x, y] of [[-.3, -.25], [.05, -.25], [.4, -.25], [-.12, .1], [.22, .1], [.05, .45]]) { c.beginPath(); c.arc(x - .05, y, .2, 0, 7); c.fill(); } },
  orchard(c) { c.beginPath(); c.arc(0, .1, .58, 0, 7); c.fill(); c.fillRect(-.06, -.75, .12, .35); },
  wind(c) { c.lineWidth = .14; c.beginPath(); c.moveTo(0, .1); c.lineTo(-.05, .85); c.lineTo(.05, .85); c.closePath(); c.fill(); for (let k = 0; k < 3; k++) { const a = -Math.PI / 2 + k * 2 * Math.PI / 3; c.beginPath(); c.moveTo(0, .05); c.lineTo(Math.cos(a) * .75, .05 + Math.sin(a) * .75); c.stroke(); } c.beginPath(); c.arc(0, .05, .12, 0, 7); c.fill(); },
  battery(c) { c.fillRect(-.45, -.55, .9, 1.2); c.fillRect(-.18, -.75, .36, .2); c.fillStyle = "#14191b"; c.fillRect(-.3, -.1, .6, .18); },
  airport(c) { c.beginPath(); c.moveTo(0, -.85); c.lineTo(.12, -.2); c.lineTo(.8, .15); c.lineTo(.8, .3); c.lineTo(.12, .15); c.lineTo(.1, .55); c.lineTo(.3, .75); c.lineTo(-.3, .75); c.lineTo(-.1, .55); c.lineTo(-.12, .15); c.lineTo(-.8, .3); c.lineTo(-.8, .15); c.lineTo(-.12, -.2); c.closePath(); c.fill(); },
  port(c) { c.lineWidth = .16; c.beginPath(); c.arc(0, -.5, .16, 0, 7); c.moveTo(0, -.34); c.lineTo(0, .7); c.moveTo(-.35, -.15); c.lineTo(.35, -.15); c.moveTo(-.6, .25); c.quadraticCurveTo(-.5, .7, 0, .7); c.quadraticCurveTo(.5, .7, .6, .25); c.stroke(); },
};
function star(c, r) { c.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * .45 : r; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); } c.closePath(); }

export class Layers {
  constructor(app) {
    this.app = app;
    this.ext = app.registry?.layers() ?? [];   // Ebenen aus site/js/features/
    this.all = [...LAYERS, ...this.ext.map(l => ({ id: l.id, label: l.label, ic: l.icon, on: l.on }))];
    if (!app.store.get().layers) app.store.set({ layers: Object.fromEntries(this.all.map(l => [l.id, l.on])) });
    this.hits = [];
    this.resTypes = new Map((app.resources?.types ?? []).map(t => [t.id, t]));
    this.transit = app.transit ? new Transit(app.transit) : null;
    // Doppelungen mit Wundern vermeiden: gleiche Wikidata-ID bzw. gleicher Firmenname
    const wonders = app.wonders?.wonders ?? [], wIds = new Set(wonders.map(w => w.id));
    const token = s => s.toLowerCase().split(/[\s,.()]+/).filter(t => t.length >= 4 && !["group", "holding", "gmbh"].includes(t));
    this.wmfOf = new Map();
    this.champions = (app.research?.champions ?? []).filter(c => {
      const w = wonders.find(w => w.kind === "company" && token(c.name).some(t => w.name.toLowerCase().includes(t)));
      if (w) { this.wmfOf.set(w.id, c); return false; }
      return true;
    });
    this.institutes = (app.research?.institutes ?? []).filter(i => !wIds.has(i.id));
    this.prepare();
    this.renderToggles();
  }

  get state() { return this.app.store.get().layers; }
  set(id, on) { this.app.store.set({ layers: { ...this.state, [id]: on } }); }

  available(id) {
    const a = this.app;
    return { wonders: a.wonders, resources: a.resources, transport: a.infrastructure, transit: a.transit, champions: a.research?.champions?.length, research: a.research?.institutes?.length, commuters: a.commuters, startups: a.startups }[id] ?? this.ext.some(l => l.id === id);
  }

  renderToggles() {
    const el = document.getElementById("layer-toggles");
    el.innerHTML = this.all.filter(l => this.available(l.id)).map(l => `<button class="chip" data-layer="${esc(l.id)}" aria-pressed="${this.state[l.id]}" title="${esc(l.label)}">${icon(l.ic)}<span class="lbl">${esc(l.label)}</span></button>`).join("");
    el.addEventListener("click", e => {
      const b = e.target.closest("[data-layer]"); if (!b) return;
      this.set(b.dataset.layer, !this.state[b.dataset.layer]);
    });
    this.app.store.subscribe((st, { changed }) => {
      if (!changed.has("layers")) return;
      el.querySelectorAll("[data-layer]").forEach(b => b.setAttribute("aria-pressed", !!st.layers[b.dataset.layer]));
      this.app.request();
    });
  }

  prepare() {
    const inf = this.app.infrastructure;
    const path = pts => { const p = new Path2D(); p.moveTo(pts[0], pts[1]); for (let k = 2; k < pts.length; k += 2) p.lineTo(pts[k], pts[k + 1]); return p; };
    if (inf) {
      this.roads = [3, 2, 1].map(c => { const p = new Path2D(); inf.roads.filter(r => r.c === c).forEach(r => p.addPath(path(r.p))); return p; });
      this.rail = { main: new Path2D(), branch: new Path2D(), stadtbahn: new Path2D() };
      inf.rail.forEach(r => this.rail[r.k]?.addPath(path(r.p)));
    }
    const byId = this.app.byId;
    this.routes = (this.app.commuters?.routes ?? []).map(r => {
      const a = byId.get(r.from), b = byId.get(r.to);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy);
      const cx = mx - dy * 0.18, cy = my + dx * 0.18;
      const p = new Path2D(); p.moveTo(a.x, a.y); p.quadraticCurveTo(cx, cy, b.x, b.y);
      return { ...r, a, b, p, len };
    });
  }

  // ── Zeichnen ───────────────────────────────────────
  draw(ctx, info) {
    const z = info.z, app = this.app;
    this.hits = [];
    if (!app.cityview?.active) this.drawLabels(ctx, info);
    if (this.state.transport && app.infrastructure) this.drawTransport(ctx, info);
    if (this.state.commuters && this.routes.length) this.drawCommuters(ctx, info);
    else app.animating = app.cityview?.active ?? false;
    if (this.state.transit && this.transit) {
      const cam = app.cam, dpr = app.map.dpr;
      ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.transit.draw(ctx, (x, y) => cam.toScreen(x, y), { z, style: "civ", view: [cam.vw, cam.vh], labels: !app.cityview?.active });
      ctx.restore();
    } else if (this.transit) this.transit.hits = [];
    if (app.cityview?.active) return;
    // Illustrationen in Bildschirmkoordinaten
    const items = [];
    if (this.state.resources && app.resources) for (const r of app.resources.items) {
      const minZ = r.type === "thermal" || r.type === "wine" || r.type === "mastr_wind" ? 0.2 : r.type === "orchard" || r.type === "quarry" || r.type.startsWith("mastr_") ? 0.45 : 0.6;
      const glyph = { mastr_solar: "solar", mastr_wind: "wind", mastr_bio: "orchard", mastr_storage: "battery" }[r.type] ?? r.type;
      if (z >= minZ) items.push({ kind: "resource", it: r, glyph, color: this.resTypes.get(r.type)?.color ?? "#ccc", r: 9, label: z > 1.4 ? r.name.replace(/^(Weinberge|Streuobstwiesen) /, "") : null, val: r.value ? `${fmt(r.value, r.value < 10 ? 1 : 0)} ${r.unit}` : null });
    }
    if (this.state.wonders && app.wonders) for (const w of app.wonders.wonders) {
      const big = ["Fernsehturm", "Residenzschloss", "Wilhelma", "Mercedes-Benz Museum", "Porsche Museum", "Uni Stuttgart", "Bosch", "Mercedes-Benz", "Porsche", "Weissenhofsiedlung", "Burg Teck", "Hohenstaufen", "Uni Hohenheim", "Flughafen"].includes(w.short);
      if (z < (big ? 0.2 : 0.55)) continue;
      items.push({ kind: "wonder", it: w, glyph: w.kind, color: KIND_COLOR[w.kind], r: big ? 12 : 10, label: z > (big ? 0.7 : 1.1) ? w.short : null, ring: true });
    }
    if (this.state.transport && app.infrastructure && z >= 0.2) {
      for (const a of app.infrastructure.airports) items.push({ kind: "airport", it: a, glyph: "airport", color: "#efe6cf", r: 12, label: z > .5 ? "Flughafen" : null });
      for (const p of app.infrastructure.ports) if (z > .45) items.push({ kind: "port", it: p, glyph: "port", color: "#5aa9e6", r: 9, label: z > 1 ? p.name : null });
    }
    if (this.state.champions) for (const c of this.champions) if (z > .22) items.push({ kind: "champion", it: c, color: "#e8b923", r: c.employees > 10000 ? 11 : 9.5, label: z > 1 ? c.name : null });
    if (this.state.research) for (const i of this.institutes) if (z > .3) items.push({ kind: "institute", it: i, color: "#7fc8ff", r: i.kind === "industry" || i.kind === "dlr" ? 10.5 : 9, label: z > 1.1 ? i.short : null });
    if (this.state.startups && app.startups) for (const st of app.startups.items) if (z > .25) items.push({ kind: "startup", it: st, glyph: st.kind === "coworking" ? "company" : st.kind === "maker" ? "quarry" : "science", color: "#8cc152", r: 8, label: z > 1.2 ? st.name : null });
    for (const l of this.ext) if (this.state[l.id] && z > .3) for (const s of l.sites) items.push({ kind: "site", it: s, color: s.color.civ, r: 8, label: z > 1.2 ? s.name : null });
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

  drawTransport(ctx, info) {
    const z = info.z;
    ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
    // Schiene: dunkle Linie mit hellen Querstrichen (klassische Kartensignatur)
    const rw = (z < 0.5 ? 0.9 : 1.3) / z;   // Bildschirm-Pixel → Welt
    if (z > 0.45 && !(this.state.transit && this.transit)) { ctx.strokeStyle = "rgba(150,100,190,.85)"; ctx.lineWidth = rw * 0.9; ctx.stroke(this.rail.stadtbahn); }
    for (const k of z < 0.35 ? ["main"] : ["branch", "main"]) {
      ctx.strokeStyle = "#2a2622"; ctx.lineWidth = rw * (k === "main" ? 1.6 : 1.1); ctx.stroke(this.rail[k]);
      if (z > 0.5) { ctx.strokeStyle = "#efe6cf"; ctx.lineWidth = rw * (k === "main" ? 0.8 : 0.5); ctx.setLineDash([4 / z, 4 / z]); ctx.stroke(this.rail[k]); ctx.setLineDash([]); }
    }
    // Straßen
    const k = Math.min(1.6, Math.max(0.55, z * 1.3));   // Linien wachsen mit dem Zoom etwas mit
    const spec = [[0, "#e8833a", 2.6], [1, "#f2d14b", 1.8], [2, "#f4ecd6", 1.1]];
    for (const [i, col, w] of spec.slice().reverse()) {
      if ((i === 2 && z < 0.7) || (i === 1 && z < 0.3)) continue;
      ctx.strokeStyle = "rgba(30,24,16,.7)"; ctx.lineWidth = (w * k + 1.2) / z; ctx.stroke(this.roads[i]);
      ctx.strokeStyle = col; ctx.lineWidth = w * k / z; ctx.stroke(this.roads[i]);
    }
    // Autobahn-Schilder
    if (z > 0.35) this.roadShields(ctx, info);
    // Bahnhöfe
    if (z > 0.9) {
      for (const s of this.app.infrastructure.stations) {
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

  roadShields(ctx, info) {
    const z = info.z, seen = new Set(), [x0, y0, x1, y1] = info.view;
    for (const r of this.app.infrastructure.roads) {
      if (r.c < 3 || !r.ref || seen.has(r.ref)) continue;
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

  drawCommuters(ctx, info) {
    const z = info.z, t = info.now / 1000, sel = this.app.sel?.id;
    ctx.save(); ctx.lineCap = "round";
    const max = this.routes[0]?.n ?? 1;
    for (const r of this.routes) {
      const dim = sel && r.from !== sel && r.to !== sel;
      const w = (1 + 7 * Math.sqrt(r.n / max)) / Math.sqrt(z);
      ctx.globalAlpha = dim ? 0.15 : 0.9;
      ctx.strokeStyle = "rgba(16,20,22,.8)"; ctx.lineWidth = w + 2 / z; ctx.stroke(r.p);
      ctx.strokeStyle = KREIS_COLORS[r.b.kreis]; ctx.lineWidth = w; ctx.stroke(r.p);
      // fließende Punkte Richtung Arbeitsort
      ctx.strokeStyle = "rgba(255,248,220,.9)"; ctx.lineWidth = w * 0.45;
      const dash = 3 / z, gap = 14 / z;
      ctx.setLineDash([dash, gap]); ctx.lineDashOffset = -(t * 30 / z) % (dash + gap);
      ctx.stroke(r.p); ctx.setLineDash([]);
    }
    ctx.restore();
    this.app.animating = true;
  }

  // Gebäude-Illustrationen statt Medaillons: Größe wächst mit dem Zoom, Fußpunkt auf dem Ort
  drawSprites(ctx, items, info) {
    const cam = this.app.cam, dpr = this.app.map.dpr, z = info.z;
    const f = Math.max(.62, Math.min(1.55, .5 + z * .55));
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const placed = [];
    items.sort((a, b) => b.r - a.r);
    for (const m of items) {
      const [sx, sy] = cam.toScreen(m.it.x, m.it.y);
      const size = m.r * 3.3 * f, cy = sy - size * .32;
      if (sx < -size || sy < -size || sx > cam.vw + size || sy > cam.vh + size) continue;
      if (placed.some(p => Math.abs(p[0] - sx) < (p[2] + size) * .36 && Math.abs(p[1] - cy) < (p[2] + size) * .3)) continue;
      placed.push([sx, cy, size]);
      const foot = sy + size * .12;
      ctx.fillStyle = "rgba(0,0,0,.32)"; ctx.beginPath(); ctx.ellipse(sx + 2, foot, size * .42, size * .1, 0, 0, 7); ctx.fill();
      drawSprite(ctx, sprite(motifOf(m.kind, m.it), "civ", size, m.color, m.it), sx, foot);
      if (m.label) {
        ctx.font = `600 11.5px "Alegreya Sans", sans-serif`; ctx.textBaseline = "middle"; ctx.textAlign = "center";
        const text = m.val ? `${m.label} · ${m.val}` : m.label, w = ctx.measureText(text).width;
        ctx.fillStyle = "rgba(16,20,22,.85)"; ctx.beginPath(); ctx.roundRect(sx - w / 2 - 5, foot + 4, w + 10, 16, 3); ctx.fill();
        ctx.fillStyle = m.color; ctx.fillRect(sx - w / 2 - 5, foot + 4, 2.5, 16);
        ctx.fillStyle = "#efe6cf"; ctx.fillText(text, sx, foot + 12.5);
      }
      this.hits.push({ sx, sy: cy, r: size * .45, m });
    }
    ctx.restore();
  }

  drawMedallions(ctx, items, info) {
    const cam = this.app.cam, dpr = this.app.map.dpr;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const placed = [];
    items.sort((a, b) => b.r - a.r);
    for (const m of items) {
      const [sx, sy] = cam.toScreen(m.it.x, m.it.y);
      if (sx < -30 || sy < -30 || sx > cam.vw + 30 || sy > cam.vh + 30) continue;
      if (placed.some(p => Math.hypot(p[0] - sx, p[1] - sy) < p[2] + m.r - 2)) continue;
      placed.push([sx, sy, m.r]);
      const r = m.r;
      ctx.fillStyle = "rgba(0,0,0,.45)"; ctx.beginPath(); ctx.arc(sx + 1, sy + 2, r + 1.5, 0, 7); ctx.fill();
      ctx.fillStyle = "#14191b"; ctx.beginPath(); ctx.arc(sx, sy, r + 1.5, 0, 7); ctx.fill();
      ctx.fillStyle = m.ring ? "#14191b" : m.color; ctx.strokeStyle = m.color; ctx.lineWidth = m.ring ? 2 : 0;
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fill(); if (m.ring) ctx.stroke();
      ctx.save(); ctx.translate(sx, sy); ctx.scale(r * 0.62, r * 0.62);
      ctx.fillStyle = m.ring ? m.color : "#14191b"; ctx.strokeStyle = ctx.fillStyle;
      (GLYPH[m.glyph] ?? GLYPH.leisure)(ctx);
      ctx.restore();
      if (m.label) {
        ctx.font = `600 11.5px "Alegreya Sans", sans-serif`; ctx.textBaseline = "middle"; ctx.textAlign = "left";
        const text = m.val ? `${m.label}  ${m.val}` : m.label;
        const w = ctx.measureText(text).width;
        ctx.fillStyle = "rgba(16,20,22,.85)"; ctx.beginPath(); ctx.roundRect(sx + r + 3, sy - 8, w + 10, 16, 3); ctx.fill();
        ctx.fillStyle = "#efe6cf"; ctx.fillText(text, sx + r + 8, sy + .5);
      }
      this.hits.push({ sx, sy, r: r + 3, m });
    }
    ctx.restore();
  }

  hit(sx, sy) {
    for (let i = this.hits.length - 1; i >= 0; i--) { const h = this.hits[i]; if (Math.hypot(h.sx - sx, h.sy - sy) <= h.r) return h.m; }
    const st = this.state.transit && this.transit?.hit(sx, sy);
    if (st) return { kind: "stop", it: st };
    return null;
  }

  tooltip(m) {
    const it = m.it;
    const city = it.city ? this.app.byId.get(it.city)?.name : "";
    if (m.kind === "wonder") {
      const met = it.metrics ?? {};
      const row = (l, v) => v ? `<div class="row"><span>${l}</span><span>${v}</span></div>` : "";
      const wmf = this.wmfOf.get(it.id);
      return `<b>${esc(it.name)}</b><div class="row"><span>${esc(it.kind_label)}</span><span>${esc(city)}</span></div>` +
        (wmf ? `<div class="row"><span>Weltmarktführer</span><span>${esc(wmf.branche)}</span></div>` : "") +
        row("Beschäftigte", met.employees && `${fmtShort(met.employees.value)}${met.employees.year ? " (" + met.employees.year + ")" : ""}`) +
        row("Studierende", met.students && `${fmtShort(met.students.value)}${met.students.year ? " (" + met.students.year + ")" : ""}`) +
        row("Besucher", met.visitors && `${fmtShort(met.visitors.value)} (${met.visitors.year})`) +
        row("Seit", met.inception);
    }
    if (m.kind === "resource") {
      const t = this.resTypes.get(it.type);
      return `<b>${esc(it.name)}</b><div class="row"><span>${esc(t?.name ?? "")}</span><span>${it.value ? fmt(it.value, it.value < 10 ? 1 : 0) + " " + it.unit : ""}</span></div><div class="row"><span>${esc(it.detail)}</span><span>${esc(city)}</span></div>`;
    }
    if (m.kind === "airport") return `<b>${esc(it.name)}</b><div class="row"><span>Verkehrsflughafen (STR)</span><span>${esc(city)}</span></div>`;
    if (m.kind === "port") return `<b>${esc(it.name)}</b><div class="row"><span>${esc(it.type)}</span><span>${esc(city)}</span></div>`;
    if (m.kind === "startup") return `<b>${esc(it.name)}</b><div class="row"><span>${esc(this.app.startups.kinds[it.kind])}</span><span>${esc(city)}</span></div>${it.website ? `<div class="row"><span>Website</span><span>${esc(it.website.replace(/^https?:\/\//, "").slice(0, 34))}</span></div>` : ""}`;
    if (m.kind === "champion") return `<b>${esc(it.name)}</b><div class="row"><span>Weltmarktführer · ${esc(it.branche)}</span><span>${esc(it.town)}</span></div><div class="row"><span>Beschäftigte</span><span>${fmtShort(it.employees)}</span></div><div class="row"><span>Umsatz</span><span>${fmtShort(it.revenue)} €</span></div><div class="row"><span>Quelle</span><span>Weltmarktführer-Index</span></div>`;
    if (m.kind === "institute") return `<b>${esc(it.name)}</b><div class="row"><span>${esc(this.app.research.kinds[it.kind] ?? "Forschung")}</span><span>${esc(city)}</span></div>${it.desc ? `<div class="row"><span>${esc(it.desc)}</span></div>` : ""}`;
    if (m.kind === "stop") return `<b>${esc(it.name)}</b><div class="row"><span>${it.mode === "s" ? "S-Bahn" : "Stadtbahn"}${city ? " · " + esc(city) : ""}</span></div><div class="badges">${this.transit.badges(it)}</div>`;
    if (m.kind === "site") return `<b>${esc(it.name)}</b><div class="row"><span>${esc(it.sub)}</span><span>${esc(it.value)}</span></div>`;
    return "";
  }

  open(m) {
    const c = m.it.city ? this.app.byId.get(m.it.city) : null;
    if (m.kind === "stop") { this.app.cam.flyTo(m.it.x, m.it.y, Math.max(this.app.cam.z, 2)); this.app.request(); return; }
    if (m.kind === "wonder") return this.app.openWonder(m.it);
    if (c) this.app.openCity(c);
  }

  searchables() {
    const out = [];
    // Treffer einer Ebene: Ebene einschalten (Schalter zieht über den Store nach) und hinfliegen
    const goTo = (layer, p, z) => () => { this.set(layer, true); this.app.cam.flyTo(p.x, p.y, z); this.app.request(); };
    for (const w of this.app.wonders?.wonders ?? []) out.push({ label: w.name, sub: w.kind_label, go: () => this.app.openWonder(w), score: 5e5 });
    for (const c of this.app.cities) if (c.mayor && !c.mayor.vacant) out.push({ label: c.mayor.name, sub: `${c.mayor.title} ${c.name}`, go: () => this.app.openCity(c), score: 2e5 });
    for (const k of this.app.kreise) if (k.landrat) out.push({ label: k.landrat.name, sub: `${k.landrat.title} ${k.name}`, go: () => this.app.openKreis(this.app.kreise.indexOf(k)), score: 3e5 });
    for (const m of this.app.region.mdb ?? []) out.push({ label: m.name, sub: `MdB, WK ${m.wk} ${this.app.region.wahlkreise[m.wk] ?? ""}`, go: () => { const c = this.app.cities.find(c => c.wahlkreise?.includes(m.wk)); if (c) this.app.openCity(c, { tab: "politics" }); }, score: 1e5 });
    for (const c of this.champions) out.push({ label: c.name, sub: `Weltmarktführer · ${c.town}`, go: goTo("champions", c, 1.8), score: 4e5 });
    for (const i of this.institutes) out.push({ label: i.short === i.name ? i.name : `${i.short} – ${i.name}`, sub: this.app.research.kinds[i.kind] ?? "Forschung", go: goTo("research", i, 2), score: 4e5 });
    for (const st of this.app.startups?.items ?? []) out.push({ label: st.name, sub: this.app.startups.kinds[st.kind], go: goTo("startups", st, 2.2), score: 2 });
    for (const s of this.transit?.stops ?? []) out.push({ label: s.name, sub: (s.mode === "s" ? "S-Bahn · " : "Stadtbahn · ") + this.transit.linesOf(s).map(l => l.ref).join(" "), go: goTo("transit", s, 2.4), score: 1.5 });
    for (const s of this.app.infrastructure?.stations ?? []) if (s.kind !== "halt") out.push({ label: s.name, sub: "Bahnhof", go: () => { this.app.cam.flyTo(s.x, s.y, 2.4); this.app.request(); }, score: 1 });
    for (const l of this.ext) for (const s of l.sites) out.push({ label: s.name, sub: [l.label, this.app.byId.get(s.city)?.name].filter(Boolean).join(" · "), go: goTo(l.id, s, 2), score: 3 });
    return out;
  }
}
