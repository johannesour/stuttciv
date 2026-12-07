// Nimmt Stuttciv Bild für Bild auf: angehaltene Uhr (page.clock), Kamera pro Bild gesetzt, 1920×1080.
// node capture/shoot.mjs --stills            → ein Standbild je Szene (assets/stills/<id>.jpg)
// node capture/shoot.mjs [id …]               → Clips (assets/clips/<id>.mp4), ohne id alle
import { chromium } from "@playwright/test";
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, rmSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PROJ = path.resolve(HERE, "..");
const SITE_ROOT = path.resolve(PROJ, "..");
const PORT = 8421, FPS = 30, W = 1920, H = 1080;

const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;     // wie die Seite (easeInOutCubic)
const lerpCam = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.exp(Math.log(a[2]) + (Math.log(b[2]) - Math.log(a[2])) * t)];
const linear = t => t;
const sine = t => -(Math.cos(Math.PI * t) - 1) / 2;

// Szenen. cam(t) liefert [x, y, z] in Weltpixeln; t läuft 0…1 über die Aufnahmedauer.
// at(t, s) schaltet Zustände zu Zeitpunkten. key = Zeitpunkt (s) für das Storyboard-Standbild.
export const SHOTS = [
  { id: "title", dur: 4.5, key: 2.5, ui: "clean",
    cam: t => lerpCam([2934, 2190, 0.29], [2934, 2170, 0.31], sine(t)) },
  { id: "terrain", dur: 4.5, key: 2.0, ui: "clean",
    cam: t => lerpCam([2720, 2060, 1.55], [3180, 2010, 1.7], sine(t)) },
  { id: "cities", dur: 4.0, key: 3.0, ui: "clean",
    cam: t => lerpCam([2380, 1900, 0.62], [2097, 2190, 1.25], ease(Math.min(1, t * 1.25))) },
  { id: "lens-density", dur: 2.0, key: 1.0, ui: "lens", lens: "density",
    cam: t => lerpCam([2860, 2180, 0.300], [2860, 2180, 0.306], linear(t)) },
  { id: "lens-rent", dur: 2.0, key: 1.0, ui: "lens", lens: "rent",
    cam: t => lerpCam([2860, 2180, 0.306], [2860, 2180, 0.312], linear(t)) },
  { id: "lens-vineyard", dur: 2.0, key: 1.0, ui: "lens", lens: "vineyard",
    cam: t => lerpCam([2860, 2180, 0.312], [2860, 2180, 0.318], linear(t)) },
  { id: "layers", dur: 4.5, key: 3.0, ui: "clean",
    layers: [[0.0, "transit"], [0.7, "champions"], [1.4, "research"], [2.1, "wonders"]],
    cam: t => lerpCam([2300, 2080, 0.78], [2180, 2120, 0.92], sine(t)) },
  { id: "town", dur: 4.5, key: 3.2, ui: "panel", city: "08118048",
    cam: t => lerpCam([2300, 1700, 0.55], [2147 + 420 / 1.05, 1467.8, 1.05], ease(Math.min(1, t * 1.4))) },
  { id: "commuters", dur: 4.0, key: 2.5, ui: "clean", only: ["commuters"],
    cam: t => lerpCam([2400, 1950, 0.42], [2330, 1950, 0.5], sine(t)) },
  { id: "scifi", dur: 3.5, key: 2.6, ui: "scifi" },
  { id: "end", dur: 4.5, key: 2.0, ui: "clean",
    cam: t => lerpCam([2934, 2170, 0.31], [2934, 2190, 0.29], sine(t)) },
];

const HIDE = {
  clean: "#topbar,#lensbar,#minimap,#legend,#credits,#tooltip,#panel,#toast,#cityhud{display:none!important}",
  lens: "#topbar,#lensbar,#minimap,#credits,#tooltip,#panel,#toast,#cityhud{display:none!important}" +
        "#legend{left:auto!important;right:56px!important;top:56px!important;bottom:auto!important;transform:scale(1.45);transform-origin:top right;width:300px!important}",
  panel: "#topbar,#lensbar,#minimap,#legend,#credits,#tooltip,#toast,#cityhud{display:none!important}" +
         ".panel{top:40px!important;bottom:auto!important;height:690px!important;right:40px!important;width:440px!important;zoom:1.45}",
  scifi: "#credits,#tooltip,#scifi .sf-hint{display:none!important}",
};

async function server() {
  const p = spawn("python3", [path.join(SITE_ROOT, "pipeline/serve.py"), String(PORT)], { stdio: "ignore" });
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${PORT}/`); return p; } catch { await new Promise(r => setTimeout(r, 100)); } }
  throw new Error("Server startet nicht");
}

async function openPage(browser, shot) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, reducedMotion: "no-preference" });
  const page = await ctx.newPage();
  await page.addInitScript(() => { localStorage.setItem("stuttciv-welcomed", "1"); localStorage.setItem("stuttciv-look", "civ"); });
  await page.clock.install({ time: new Date("2026-11-30T12:00:00Z") });
  await page.goto(`http://127.0.0.1:${PORT}/`);
  for (let i = 0; i < 300; i++) {
    await page.clock.runFor(100);
    if (await page.evaluate(() => !!window.__stuttciv && !document.getElementById("loading"))) break;
  }
  await page.addStyleTag({ content: HIDE[shot.ui] + "#loading{display:none!important}" });
  await page.evaluate(s => {
    const { app } = window.__stuttciv;
    for (const k of Object.keys(app.layers.state)) app.layers.state[k] = false;      // Grundzustand: nur Gelände + Banner
    if (s.layers || s.only) for (const k of s.only ?? []) app.layers.state[k] = true;
    if (s.lens) app.lenses.set(s.lens);
    app.request();
  }, { layers: shot.layers, only: shot.only, lens: shot.lens });
  if (shot.city) await page.evaluate(id => { const { app } = window.__stuttciv; app.openCity(app.byId.get(id), { fly: false }); }, shot.city);
  if (shot.ui === "scifi") {
    await page.evaluate(() => { const { cam, world } = window.__stuttciv; cam.x = world.width / 2; cam.y = world.height / 2; cam.z = 0.24; });
    await page.keyboard.press("t");
  }
  await page.clock.runFor(1500);   // Kacheln, Schriften und Einblendungen fertig
  return { ctx, page };
}

async function frameAt(page, shot, sec) {
  const t = Math.min(1, sec / shot.dur);
  await page.evaluate(({ cam, on }) => {
    const s = window.__stuttciv;
    if (cam) { s.cam.anim = null; [s.cam.x, s.cam.y, s.cam.z] = cam; s.cam.clamp(); }
    for (const k of on) s.app.layers.state[k] = true;
    s.app.request();
  }, { cam: shot.cam ? shot.cam(t) : null, on: (shot.layers ?? []).filter(([at]) => at <= sec).map(([, k]) => k) });
  await page.clock.runFor(1000 / FPS);
}

const args = process.argv.slice(2), stills = args.includes("--stills");
const want = args.filter(a => !a.startsWith("--"));
const shots = SHOTS.filter(s => !want.length || want.includes(s.id));
const srv = await server();
const browser = await chromium.launch({ args: ["--use-gl=angle", "--ignore-gpu-blocklist"] });
try {
  for (const shot of shots) {
    const { ctx, page } = await openPage(browser, shot);
    if (stills) {
      mkdirSync(path.join(PROJ, "assets/stills"), { recursive: true });
      // bis zum Schlüsselbild vorspulen (Ebenen/Animationen brauchen ihre Vorgeschichte)
      for (let f = 0; f <= Math.round(shot.key * FPS); f += 3) await frameAt(page, shot, f / FPS);
      await page.screenshot({ path: path.join(PROJ, `assets/stills/${shot.id}.jpg`), type: "jpeg", quality: 90 });
      console.log("Standbild", shot.id);
    } else {
      const dir = path.join(PROJ, "capture/frames", shot.id);
      rmSync(dir, { recursive: true, force: true }); mkdirSync(dir, { recursive: true });
      mkdirSync(path.join(PROJ, "assets/clips"), { recursive: true });
      const n = Math.round(shot.dur * FPS);
      for (let f = 0; f < n; f++) {
        await frameAt(page, shot, f / FPS);
        await page.screenshot({ path: path.join(dir, `${String(f).padStart(4, "0")}.png`), type: "png" });
      }
      execFileSync("ffmpeg", ["-v", "error", "-y", "-framerate", String(FPS), "-i", path.join(dir, "%04d.png"),
        "-c:v", "libx264", "-preset", "slow", "-crf", "12", "-pix_fmt", "yuv420p", "-g", "15", "-movflags", "+faststart",
        path.join(PROJ, `assets/clips/${shot.id}.mp4`)]);
      rmSync(dir, { recursive: true, force: true });
      console.log("Clip", shot.id, n, "Bilder");
    }
    await ctx.close();
  }
} finally {
  await browser.close(); srv.kill();
}
