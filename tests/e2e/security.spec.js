import { test, expect } from "@playwright/test";
import { open } from "./helpers.js";

// Präparierte Daten: jeder Anzeigetext bekommt HTML-Payload, jeder Link wird javascript:
const PAY = `"'><img src=x onerror="window.__xss=1"><svg onload="window.__xss=1">`;
const TEXT = /^(name|short|title|label|party|branche|town|kind_label|desc|description|note|sub|publisher|used_for|license|fraction|operator|central|central_partner|housing_focus|industry_focus)$/;
const LINK = /^(url|homepage|website|wikipedia|wikidata|profile)$/;
function poison(o, key = "") {
  if (typeof o === "string") return LINK.test(key) ? "javascript:window.__xss=1" : TEXT.test(key) ? o + PAY : o;
  if (Array.isArray(o)) return o.map(v => poison(v, key));
  if (o && typeof o === "object") { const r = {}; for (const k in o) r[k] = poison(o[k], k); return r; }
  return o;
}

test.describe("Sicherheit", () => {
  test.skip(({ browserName, isMobile }) => browserName !== "chromium" || isMobile, "einmal reicht");

  test("präparierte Daten führen keinen Code aus (beide Looks)", async ({ page }) => {
    await page.route(/\/data\/(?!world|lens_)[a-z_]+\.json$/, async route => {
      const r = await route.fetch(); const j = await r.json();
      await route.fulfill({ response: r, json: poison(j) });
    });
    await open(page);
    await page.locator("#search-input").fill("Stuttgart");
    await page.locator("#search-input").press("Enter");
    await expect(page.locator("#panel")).toBeVisible();
    // durch alle Tabs, Region, Quellen, Suche, Tooltips
    const tabs = page.locator('#panel [role="tab"]');
    for (let i = 0; i < await tabs.count(); i++) await tabs.nth(i).click();
    await page.locator("#brand").click();
    await page.locator("#btn-pedia").click(); await page.keyboard.press("Escape");
    await page.locator("#btn-help").click(); await page.keyboard.press("Escape");
    await page.locator("#search-input").fill("a");
    const box = await page.locator("#map").boundingBox();
    for (let i = 0; i < 25; i++) await page.mouse.move(box.x + box.width * (0.2 + 0.03 * i), box.y + box.height * (0.3 + 0.015 * i));
    await page.locator('#look-switch [data-look="scifi"]').click();
    await page.waitForTimeout(1500);
    await page.evaluate(() => { const sf = document.querySelector("#scifi"); sf.querySelector('.toggles input[data-t="military"]')?.click(); });
    await page.locator('#scifi [data-tool="search"]').click();
    await page.locator("#scifi .sf-search input").fill("Patch Barracks");
    await page.locator("#scifi .sf-search li").first().click();
    await expect(page.locator("#scifi .sf-dossier")).toContainText("Betreiber");
    await page.locator('#scifi [data-tool="search"]').click();
    await page.locator("#scifi .sf-search input").fill("Coworking0711");
    await page.locator("#scifi .sf-search li").first().click();
    await expect(page.locator("#scifi .sf-dossier")).toContainText("Website");
    await page.locator('#scifi [data-tool="sources"]').click(); await page.keyboard.press("Escape");
    await page.locator('#scifi [data-tool="search"]').click();
    await page.locator("#scifi .sf-search input").fill("Stutt");
    await page.locator("#scifi .sf-search li").first().click();
    const sf = await page.locator("#scifi .sf-map").boundingBox();
    for (let i = 0; i < 25; i++) await page.mouse.move(sf.x + sf.width * (0.25 + 0.02 * i), sf.y + sf.height * (0.3 + 0.015 * i));
    await page.waitForTimeout(500);

    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
    const injected = await page.evaluate(() => [...document.querySelectorAll("[onerror],[onload],img[src='x']")]
      .map(e => { const p = e.closest("[id],[class]"); return (p?.id ? "#" + p.id : "." + String(p?.className).split(" ")[0]) + " > " + e.parentElement?.outerHTML.slice(0, 90); }));
    expect([...new Set(injected)].slice(0, 12)).toEqual([]);
    const badLinks = await page.evaluate(() => [...document.querySelectorAll("a[href]")].filter(a => /^\s*javascript:/i.test(a.getAttribute("href"))).length);
    expect(badLinks).toBe(0);
  });

  test("Hash mit HTML wird nicht ausgeführt", async ({ page }) => {
    await open(page, { hash: "#" + encodeURIComponent(`<img src=x onerror="window.__xss=1">`) });
    await page.waitForTimeout(800);
    expect(await page.evaluate(() => window.__xss)).toBeUndefined();
  });

  test("Sicherheits-Header sind gesetzt", async ({ request, baseURL }) => {
    const r = await request.get(baseURL + "/");
    const h = r.headers();
    expect(h["content-security-policy"]).toContain("script-src 'self'");
    expect(h["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(h["x-content-type-options"]).toBe("nosniff");
    expect(h["x-frame-options"]).toBe("DENY");
    if (baseURL.startsWith("https")) expect(h["strict-transport-security"]).toContain("max-age=");
  });

  test("keine internen Dateien ausgeliefert", async ({ request, baseURL }) => {
    test.skip(!baseURL.startsWith("https"), "nur live relevant");
    for (const p of [".env", ".env.local", ".git/config", "pipeline/common.py", "raw/", "package.json", "vercel.json", "README.md"]) {
      const r = await request.get(`${baseURL}/${p}`);
      expect(r.status(), p).toBe(404);
    }
  });
});
