import { expect } from "@playwright/test";

// Fehler, CSP-Verstöße, fehlgeschlagene und fremde Requests mitschreiben
export function watch(page, baseURL) {
  const issues = [], foreign = [];
  const origin = new URL(baseURL).origin;
  page.on("console", m => { if (m.type() === "error") issues.push(`console: ${m.text()}`); });
  page.on("pageerror", e => issues.push(`pageerror: ${e.message}`));
  page.on("requestfailed", r => { if (!/favicon/.test(r.url())) issues.push(`failed: ${r.url()} ${r.failure()?.errorText}`); });
  page.on("response", r => { if (r.status() >= 400 && !/favicon/.test(r.url())) issues.push(`${r.status()}: ${r.url()}`); });
  page.on("request", r => { const u = r.url(); if (/^https?:/.test(u) && !u.startsWith(origin)) foreign.push(u); });
  return { issues, foreign };
}

// Seite öffnen, Willkommen optional überspringen, warten bis die Karte steht
export async function open(page, { hash = "", welcomed = true, look = "civ" } = {}) {
  await page.addInitScript(([w, l]) => {
    try { if (w) localStorage.setItem("stuttciv-welcomed", "1"); localStorage.setItem("stuttciv-look", l); } catch {}
  }, [welcomed, look]);
  await page.goto("/" + hash);
  await expect(page.locator("#loading")).toBeHidden({ timeout: 30_000 });
}

export const isMobile = page => (page.viewportSize()?.width ?? 1200) <= 720;

// Anteil nicht-einfarbiger Pixel einer Canvas (prüft, dass wirklich gezeichnet wurde)
export const canvasInk = (page, sel) => page.evaluate(sel => {
  const c = document.querySelector(sel); if (!c || !c.width) return 0;
  const g = c.getContext("2d", { willReadFrequently: true }), d = g.getImageData(0, 0, c.width, c.height).data;
  const seen = new Set(); let n = 0;
  for (let i = 0; i < d.length; i += 4 * 97) { seen.add((d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4); n++; }
  return seen.size;
}, sel);

// Zwei Rechtecke überlappen?
export const overlap = (a, b) => a && b && a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

// Punkt, an dem wirklich die Karten-Canvas oben liegt (keine Banner, Leisten, Panels)
export const freeSpot = page => page.evaluate(() => {
  const W = innerWidth, H = innerHeight;
  for (const fy of [.45, .55, .35, .65, .3, .7]) for (const fx of [.5, .35, .65, .25, .75]) {
    const x = W * fx, y = H * fy;
    if (document.elementFromPoint(x, y)?.id === "map") return [x, y];
  }
  return [W / 2, H / 2];
});
