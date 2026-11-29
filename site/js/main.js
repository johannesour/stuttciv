// Einstieg: Daten laden, Karte und Oberfläche verdrahten
import { Grid } from "./hex.js";
import { Camera } from "./camera.js";
import { MapRenderer } from "./map.js";
import { Banners } from "./banners.js";
import { Minimap } from "./minimap.js";
import { App } from "./app.js";
import { SciFi } from "./scifi.js";
import { slug } from "./format.js";

const load = n => fetch(`data/${n}.json`).then(r => { if (!r.ok) throw new Error(`${n}.json: ${r.status}`); return r.json(); });
const optional = n => load(n).catch(() => null);

async function boot() {
  const [world, cities, kreise, region] = await Promise.all(["world", "cities", "kreise", "region"].map(load));
  const extra = Object.fromEntries(await Promise.all(
    ["lenses", "sources", "wonders", "resources", "infrastructure", "commuters", "districts", "military", "labels", "startups"]
      .map(async n => [n, await optional(n)])));
  const grid = new Grid(world.grid);
  const cam = new Camera(world.width, world.height);
  const canvas = document.getElementById("map");
  const map = new MapRenderer(canvas, world, grid, cam);
  map.resize();
  cam.fit(1.0);

  const app = new App({ world, cities, kreise, region, grid, cam, map, ...extra });
  const banners = new Banners(document.getElementById("banners"), cities, cam, c => app.openCity(c));
  const mini = new Minimap(document.getElementById("minimap"), world, grid, map.terrain, cam);
  mini.setBorders({ region: map.borderRegion, kreis: map.borderKreis });
  app.banners = banners; app.minimap = mini;
  window.__stuttciv = { app, map, cam, grid, world };

  let raf = 0;
  const frame = now => {
    raf = 0;
    const moving = cam.step(now);
    const pending = map.draw(now);
    banners.update(); mini.draw(); app.frame(now);
    if (moving || pending || app.animating) request();
  };
  const request = () => { if (!raf) raf = requestAnimationFrame(frame); };
  app.request = request; mini.onMove = request;
  addEventListener("resize", () => { if (!appEl.hidden) { map.resize(); request(); } sf?.onResize(); });
  const appEl = document.getElementById("app"); let sf = null;

  // Eingabe: Ziehen, Rad, Pinch
  const pts = new Map(); let lastPinch = 0, moved = false, downAt = null;
  canvas.addEventListener("pointerdown", e => {
    canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    moved = false; downAt = [e.clientX, e.clientY]; cam.anim = null; canvas.classList.add("dragging");
  });
  canvas.addEventListener("pointermove", e => {
    if (!pts.has(e.pointerId)) { app.hover(e.clientX, e.clientY); return; }
    const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4) moved = true;
    if (pts.size === 1) cam.pan(e.clientX - prev[0], e.clientY - prev[1]);
    else if (pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (lastPinch) cam.zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, d / lastPinch);
      lastPinch = d;
    }
    app.hideTooltip(); request();
  });
  const up = e => {
    pts.delete(e.pointerId); lastPinch = 0; canvas.classList.remove("dragging");
    if (!moved && pts.size === 0 && e.type === "pointerup") app.click(e.clientX, e.clientY);
  };
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("pointerleave", () => app.hideTooltip());
  canvas.addEventListener("wheel", e => {
    e.preventDefault();
    const f = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022));
    cam.anim = null; cam.zoomAt(e.clientX, e.clientY, f); app.hideTooltip(); request();
  }, { passive: false });
  canvas.addEventListener("dblclick", e => { cam.flyTo(...cam.toWorld(e.clientX, e.clientY), cam.z * 2); request(); });

  app.init();
  request();

  // Look-Umschalter: Civ ⟷ Sci-Fi. Kamera, Auswahl und Linse wandern mit.
  sf = new SciFi(document.getElementById("scifi"), { world, cities, region, commuters: extra.commuters, lenses: extra.lenses },
    { onSelect: c => app.setHash(slug(c.name)) });
  const sw = document.getElementById("look-switch"), brand = document.getElementById("brand");
  let look = "civ";
  const setLook = (next, { save = true } = {}) => {
    if (next === look) return;
    look = next;
    if (next === "scifi") {
      sf.show({ camera: { x: cam.x, y: cam.y, z: cam.z }, city: app.selKind === "city" ? app.sel : null, lensId: app.lenses.active?.id || null });
      sf.switchSlot.append(sw); appEl.hidden = true; app.hideTooltip();
    } else {
      const st = sf.hide();
      brand.after(sw); appEl.hidden = false; map.resize();
      cam.anim = null; cam.x = st.camera.x; cam.y = st.camera.y; cam.z = st.camera.z; cam.clamp();
      if (st.city && app.sel !== st.city) app.openCity(st.city, { fly: false });
      if ((app.lenses.active?.id || null) !== st.lensId) app.lenses.set(st.lensId);
      request();
    }
    document.body.dataset.look = next;
    sw.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.look === next));
    if (save) try { localStorage.setItem("stuttciv-look", next); } catch { /* Speicher gesperrt */ }
  };
  sw.addEventListener("click", e => { const b = e.target.closest("button"); if (b) setLook(b.dataset.look); });
  addEventListener("keydown", e => {
    if ((e.key === "t" || e.key === "T") && !e.metaKey && !e.ctrlKey && !e.altKey && !e.target.closest?.("input, textarea")) setLook(look === "civ" ? "scifi" : "civ");
  });
  let saved = null; try { saved = localStorage.getItem("stuttciv-look"); } catch { /* Speicher gesperrt */ }
  if (saved === "scifi") setLook("scifi", { save: false });
  const ld = document.getElementById("loading");
  ld.classList.add("gone"); setTimeout(() => ld.remove(), 600);
}

boot().catch(err => {
  console.error(err);
  document.querySelector("#loading p").textContent = `Karte konnte nicht geladen werden: ${err.message}`;
});
