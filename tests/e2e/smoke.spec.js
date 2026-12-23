// Prüfseite dev/smoke.html: alle Panels, Dossiers, Tooltips, Legenden und Suchziele mit den echten Daten.
// Die Seite gibt es nur lokal (pipeline/serve.py), deshalb entfällt der Test live.
import { test, expect } from "@playwright/test";

test("Smoke-Seite: alle Prüfungen bestanden", async ({ page, request, baseURL }, info) => {
  test.skip(!/127\.0\.0\.1|localhost/.test(baseURL), "nur lokal");
  test.skip(!["desktop-chrome", "desktop-firefox", "desktop-safari"].includes(info.project.name), "ein Lauf je Browser genügt");
  expect((await request.get("/dev/../.env")).status(), "Server gibt nur site/ und dev/ heraus").toBe(404);
  await page.goto("/dev/smoke.html");
  await page.waitForFunction(() => window.__smoke?.done, null, { timeout: 45_000 });
  const results = await page.evaluate(() => window.__smoke.results);
  expect(results.length).toBeGreaterThan(8);
  expect(results.filter(r => !r.ok)).toEqual([]);
});
