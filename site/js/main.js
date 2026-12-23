// Einstieg: Daten laden, Karte und Oberfläche verdrahten
import { Grid } from "./hex.js";
import { Camera } from "./camera.js";
import { MapRenderer } from "./map.js";
import { Banners } from "./banners.js";
import { Minimap } from "./minimap.js";
import { App } from "./app.js";
import { SciFi } from "./scifi.js";
import { createStore } from "./core/store.js";
import { createLayers } from "./core/layers.js";
import { openData } from "./core/data.js";
import { installPlugins } from "./core/plugins.js";
import { FEATURES } from "./features/index.js";
import { modals } from "./modals.js";
import { showWelcome, seenWelcome } from "./welcome.js";

async function boot() {
  const data = await openData();
  const [{ world, cities, kreise, region }, extra, registry] = await Promise.all([data.group("core"), data.group("start"), installPlugins(FEATURES, data)]);
  const grid = new Grid(world.grid);
  const cam = new Camera(world.width, world.height);
  const canvas = document.getElementById("map");
  const map = new MapRenderer(canvas, world, grid, cam);
  map.resize();
  // Startansicht: die Region selbst (nicht das ganze Raster) zwischen Kopf- und Linsenleiste einpassen
  const bbox = [1e9, 1e9, -1e9, -1e9];
  for (let i = 0; i < grid.N; i++) if (world.owner[i] >= 0) { const x = grid.cx[i], y = grid.cy[i]; bbox[0] = Math.min(bbox[0], x); bbox[1] = Math.min(bbox[1], y); bbox[2] = Math.max(bbox[2], x); bbox[3] = Math.max(bbox[3], y); }
  const fitRegion = () => {
    const top = 56, bottom = innerWidth > 720 ? 64 : 120, side = innerWidth > 720 ? 40 : 12;
    const z = Math.min((cam.vw - 2 * side) / (bbox[2] - bbox[0]), (cam.vh - top - bottom) / (bbox[3] - bbox[1]));
    cam.z = Math.max(cam.minZ, z); cam.x = (bbox[0] + bbox[2]) / 2; cam.y = (bbox[1] + bbox[3]) / 2 - (top - bottom) / 2 / cam.z; cam.clamp();
  };
  cam.fit(1.0); fitRegion();

  let saved = null; try { saved = localStorage.getItem("stuttciv-look"); } catch { /* Speicher gesperrt */ }
  const store = createStore({ look: "civ", lens: null, sel: null, layers: {} });
  const layers = createLayers(store, registry, extra);
  // Datenpaket, aus dem beide Looks, Panels und Dialoge lesen. Bedienelemente und Zustand gehören nicht hinein.
  const model = Object.freeze({ world, cities, kreise, region, registry, ...extra, byId: new Map(cities.map(c => [c.id, c])) });
  const app = new App({ ...model, data: model, grid, cam, map, store, layerModel: layers });
  const banners = new Banners(document.getElementById("banners"), cities, cam, c => app.openCity(c));
  const mini = new Minimap(document.getElementById("minimap"), world, grid, map.terrain, cam);
  mini.setBorders({ region: map.borderRegion, kreis: map.borderKreis });
  app.banners = banners; app.minimap = mini;
  window.__stuttciv = { app, map, cam, grid, world, store };

  let raf = 0, ready = false;
  const ld = document.getElementById("loading");
  const reveal = () => {
    if (ready) return; ready = true; ld.classList.add("gone"); setTimeout(() => ld.remove(), 600);
    if (!seenWelcome() && !location.hash) setTimeout(() => app.showWelcome?.(), 450);
  };
  const frame = now => {
    raf = 0;
    const moving = cam.step(now);
    const pending = map.draw(now);
    if (!pending) reveal();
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
    const own = pts.delete(e.pointerId); lastPinch = 0; canvas.classList.remove("dragging");
    // nur Klicks, die auch auf der Karte begonnen haben (nicht z. B. Loslassen nach Klick in der Suchliste)
    if (own && !moved && pts.size === 0 && e.type === "pointerup") app.click(e.clientX, e.clientY);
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
  sf = new SciFi(document.getElementById("scifi"),
    model, { store, layers, modals: { close: () => modals.close(), advisors: () => app.advisors(), help: () => app.help(), sources: () => modals.sources(model), yieldReport: k => modals.yieldReport(model, k) },
      share: () => app.share(), toCiv: () => setLook("civ") });
  const sw = document.getElementById("look-switch"), brand = document.getElementById("brand");
  const setLook = (next, meta) => store.set({ look: next }, meta);
  // Look-Wechsel: Auswahl und Linse liegen im Store, nur die Kamera wird übergeben
  store.subscribe((s, { changed, meta }) => {
    if (!changed.has("look")) return;
    const next = s.look;
    document.body.dataset.look = next;
    if (next === "scifi") {
      sf.show({ camera: { x: cam.x, y: cam.y, z: cam.z } });
      sf.switchSlot.append(sw); appEl.hidden = true; app.hideTooltip();
    } else {
      const st = sf.hide();
      brand.after(sw); appEl.hidden = false; map.resize();
      cam.anim = null; cam.x = st.camera.x; cam.y = st.camera.y; cam.z = st.camera.z; cam.clamp();
      request();
    }
    sw.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.look === next));
    if (meta.save !== false) try { localStorage.setItem("stuttciv-look", next); } catch { /* Speicher gesperrt */ }
  });
  const look = () => store.get().look;
  const stuttgart = cities.find(c => c.capital) || cities[0];
  app.showWelcome = () => showWelcome(look(), {
    onStart: () => look() === "scifi" ? sf.focusCity(stuttgart) : app.openCity(stuttgart),
  });
  sw.addEventListener("click", e => { const b = e.target.closest("button"); if (b) setLook(b.dataset.look); });
  addEventListener("keydown", e => {
    if (!document.getElementById("welcome").hidden || !document.getElementById("modal").hidden) return;
    if ((e.key === "t" || e.key === "T") && !e.metaKey && !e.ctrlKey && !e.altKey && !e.target.closest?.("input, textarea")) setLook(look() === "civ" ? "scifi" : "civ");
  });
  document.body.dataset.look = "civ";
  if (saved === "scifi") setLook("scifi", { save: false });
  setTimeout(reveal, 4000);   // Sicherheitsnetz, falls das Gelände länger braucht
}

boot().catch(err => {
  console.error(err);
  document.querySelector("#loading p").textContent = `Karte konnte nicht geladen werden: ${err.message}`;
});
