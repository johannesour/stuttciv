import { test, expect } from "@playwright/test";
import { watch, open, isMobile, canvasInk, overlap, freeSpot } from "./helpers.js";

test.describe("Grundfunktion", () => {
  test("lädt ohne Fehler, ohne fremde Requests, Karte ist gezeichnet", async ({ page, baseURL }) => {
    const w = watch(page, baseURL);
    await open(page);
    await expect(page.locator("#map")).toBeVisible();
    expect(await canvasInk(page, "#map")).toBeGreaterThan(40);
    await expect(page.locator("#banners > *").first()).toBeVisible();
    await page.waitForTimeout(800);
    expect(w.issues, w.issues.join("\n")).toEqual([]);
    expect(w.foreign, w.foreign.join("\n")).toEqual([]);
  });

  test("kein horizontales Scrollen, Topbar und Leiste im Bild", async ({ page }) => {
    await open(page);
    const { sw, cw } = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
    expect(sw).toBeLessThanOrEqual(cw);
    const vp = page.viewportSize();
    for (const sel of ["#topbar", "#lensbar"]) {
      const b = await page.locator(sel).boundingBox();
      expect(b, sel).not.toBeNull();
      expect(b.x).toBeGreaterThanOrEqual(-1); expect(b.x + b.width).toBeLessThanOrEqual(vp.width + 1);
      expect(b.y).toBeGreaterThanOrEqual(-1); expect(b.y + b.height).toBeLessThanOrEqual(vp.height + 1);
    }
  });
});

test.describe("Kopfleiste", () => {
  for (const look of ["civ", "scifi"]) {
    test(`alle Bedienelemente vollständig im Bild (${look})`, async ({ page }) => {
      await open(page, { look });
      const out = await page.evaluate(look => {
        const root = look === "civ" ? document.getElementById("topbar") : document.querySelector("#scifi .sf-top") || document.getElementById("scifi");
        // Elemente in quer scrollbaren Leisten sind per Scrollen erreichbar
        const inScroller = e => { for (let p = e.parentElement; p && p !== root.parentElement; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX) && p.scrollWidth > p.clientWidth) return true; return false; };
        return [...root.querySelectorAll("button, input, a")].filter(e => e.offsetParent && getComputedStyle(e).visibility !== "hidden" && !inScroller(e))
          .map(e => [e.id || e.dataset.tool || e.dataset.look || e.textContent.trim().slice(0, 12), e.getBoundingClientRect()])
          .filter(([, r]) => r.width > 2 && r.top < 120 && (r.left < -1 || r.right > innerWidth + 1)).map(([n, r]) => `${n}: ${Math.round(r.left)}–${Math.round(r.right)} / ${innerWidth}`);
      }, look);
      expect(out).toEqual([]);
      if (look === "scifi") {
        // quer scrollbare Ressourcenleiste: Hinweis-Verlauf, wenn nicht alles passt
        const st = await page.evaluate(() => { const s = document.querySelector("#scifi .sf-strip"); return { over: s.scrollWidth > s.clientWidth + 2, hint: s.classList.contains("more-r") }; });
        expect(st.hint).toBe(st.over);
      }
    });
  }
});

test.describe("Footer", () => {
  for (const look of ["civ", "scifi"]) {
    test(`sichtbar mit Impressum, GitHub und Lizenz (${look})`, async ({ page }) => {
      await open(page, { look });
      const f = page.locator("#credits");
      await expect(f).toBeVisible();
      await expect(f.getByRole("link", { name: "Impressum" })).toHaveAttribute("href", "https://startup-stuttgart.de/impressum");
      await expect(f.getByRole("link", { name: /GitHub/ })).toHaveAttribute("href", "https://github.com/johannesour/stuttciv");
      await expect(f.getByRole("link", { name: /nicht-kommerziell/ })).toBeVisible();
      for (const a of await f.locator("a").all()) await expect(a).toHaveAttribute("rel", /noopener/);
      const fb = await f.boundingBox(), vp = page.viewportSize();
      expect(fb.x).toBeGreaterThanOrEqual(0); expect(fb.x + fb.width).toBeLessThanOrEqual(vp.width + 1);
      // darf keine Bedienelemente verdecken
      // in Sci-Fi darf der Footer auf schmalen Geräten in der Statuszeile sitzen, aber nicht über deren Text
      const others = look === "civ" ? ["#lensbar", "#minimap"] : ["#scifi .sf-status .probe", "#scifi .sf-status .ticker", "#scifi .sf-hint", "#scifi .sf-scan"];
      for (const s of others) {
        const o = page.locator(s);
        if (await o.isVisible()) expect(overlap(fb, await o.boundingBox()), `Footer überdeckt ${s}`).toBeFalsy();
      }
    });

    test(`überdeckt das Info-Panel nicht (${look})`, async ({ page }) => {
      await open(page, { look, hash: "#ludwigsburg" });
      const p = page.locator(look === "civ" ? ".panel" : "#scifi .sf-dossier");
      await expect(p).toBeVisible();
      const fb = await page.locator("#credits").boundingBox();
      // Handy quer: Panel nutzt die volle Höhe, der Footer wird solange ausgeblendet
      if (look === "civ" && page.viewportSize().height <= 520) {
        await expect(page.locator("#credits"), "Footer weicht dem Panel aus").toBeHidden();
      } else expect(overlap(fb, await p.boundingBox()), "Footer überdeckt das Panel").toBeFalsy();
    });
  }
});

test.describe("Info-Panel Lesbarkeit", () => {
  test("Schrift ≥ 12 px, Abgeordnete vollständig sichtbar", async ({ page }) => {
    await open(page, { hash: "#ludwigsburg" });
    await page.locator(".tabs button", { hasText: "Politik" }).click();
    const small = await page.evaluate(() => [...document.querySelectorAll(".panel-body *")]
      .filter(e => e.offsetParent && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
      .filter(e => parseFloat(getComputedStyle(e).fontSize) < 12).map(e => e.textContent.trim().slice(0, 30)));
    expect(small, "zu kleine Schrift").toEqual([]);
    const pills = page.locator(".mdbs .pill");
    expect(await pills.count()).toBeGreaterThan(0);
    for (const pl of await pills.all()) {
      const clipped = await pl.evaluate(e => { const r = e.getBoundingClientRect(), q = e.parentElement.getBoundingClientRect(); return r.top < q.top - 1 || r.bottom > q.bottom + 1; });
      expect(clipped).toBeFalsy();
    }
  });
});

test.describe("Erstbesuch", () => {
  test("Willkommen erscheint einmal und lässt sich schließen", async ({ page }) => {
    await open(page, { welcomed: false });
    const wl = page.locator("#welcome");
    await expect(wl).toBeVisible();
    await wl.locator('[data-a="explore"]').click();
    await expect(wl).toBeHidden();
    await page.reload();
    await expect(page.locator("#loading")).toBeHidden({ timeout: 30_000 });
    await page.waitForTimeout(800);
    await expect(wl).toBeHidden();
  });

  test("„Mit Stuttgart starten“ öffnet den Steckbrief", async ({ page }) => {
    await open(page, { welcomed: false });
    await page.locator('#welcome [data-a="start"]').click();
    await expect(page.locator("#panel")).toBeVisible();
    await expect(page.locator("#panel")).toContainText("Stuttgart");
  });
});

test.describe("Civ-Look", () => {
  test("Suche findet Esslingen und öffnet den Steckbrief", async ({ page }) => {
    await open(page);
    const inp = page.locator("#search-input");
    // Handy: Lupe antippen klappt das Feld auf
    if (isMobile(page)) { await page.locator("#topbar .search svg").click(); await expect(inp).toBeFocused(); }
    await inp.fill("Esslingen");
    const hit = page.locator("#search-results li", { hasText: "Esslingen am Neckar" }).first();
    await expect(hit).toBeVisible();
    await hit.click();
    // Panel muss nach dem Loslassen offen bleiben (Regression: Klick fiel auf die Karte durch)
    await page.waitForTimeout(300);
    await expect(page.locator("#panel")).toBeVisible();
    await expect(page.locator("#panel h2, #panel h1").first()).toContainText("Esslingen am Neckar");
    await expect(page).toHaveURL(/#esslingen-am-neckar/);
  });

  test("Deeplink öffnet Gemeinde, Tabs schalten um, Escape schließt", async ({ page }) => {
    await open(page, { hash: "#ludwigsburg" });
    const p = page.locator("#panel");
    await expect(p).toContainText("Ludwigsburg");
    const tabs = p.locator('[role="tab"]');
    const n = await tabs.count();
    expect(n).toBeGreaterThan(1);
    await tabs.nth(1).click();
    await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
    if (!isMobile(page)) { await page.keyboard.press("Escape"); await expect(p).toBeHidden(); }
  });

  test("Regionalplan erscheint in beiden Looks", async ({ page }) => {
    await open(page, { hash: "#ludwigsburg" });
    const p = page.locator("#panel");
    await expect(p.locator(".pill", { hasText: "Mittelzentrum" })).toHaveCount(1);   // im flachen Querformat per CSS ausgeblendet
    await p.locator('[role="tab"][data-t="land"]').click();
    await expect(p.locator("section", { hasText: "Regionalplan" }).first()).toContainText("Grünzug");
    await page.locator('#look-switch [data-look="scifi"]').click();
    const d = page.locator("#scifi .sf-dossier");
    await expect(d).toContainText("Mittelzentrum");
    await expect(d).toContainText("Siedlungsbereich");
    await expect(d).toContainText("Geoportal Raumordnung");
  });

  test("Karte läuft auch ohne die Daten einer Erweiterung", async ({ page }) => {
    await page.route(/\/data\/regionalplan\.json$/, r => r.fulfill({ status: 404, body: "" }));
    await open(page, { hash: "#ludwigsburg" });
    const p = page.locator("#panel");
    await expect(p).toContainText("Ludwigsburg");
    await expect(p).not.toContainText("Mittelzentrum");
    expect(await canvasInk(page, "#map")).toBeGreaterThan(40);
  });

  test("Deeplink mit Linse, Zurück stellt die vorige Auswahl wieder her", async ({ page }) => {
    await open(page, { hash: "#ludwigsburg&linse=daypop" });
    const p = page.locator("#panel");
    await expect(p).toContainText("Ludwigsburg");
    await expect(page.locator("#legend")).toBeVisible();
    await page.evaluate(() => window.__stuttciv.app.openKreis(1));
    await expect(page).toHaveURL(/#kreis-bb&linse=daypop$/);
    await page.goBack();
    await expect(page).toHaveURL(/#ludwigsburg&linse=daypop$/);
    await expect(p.locator("h1, h2").first()).toContainText("Ludwigsburg");
    await page.goto("/#linse-daypop");   // altes Linsenformat
    await expect(page).toHaveURL(/#linse=daypop$/);
  });

  test("Militär: Suchtreffer schaltet Ebene und Schalter ein, in beiden Looks", async ({ page }) => {
    await open(page);
    const chip = page.locator('[data-layer="military"]');
    await expect(chip).toHaveAttribute("aria-pressed", "false");
    if (isMobile(page)) await page.locator("#topbar .search svg").click();
    await page.locator("#search-input").fill("Patch Barracks");
    await page.locator("#search-results li", { hasText: "Militär" }).first().click();
    await expect(chip).toHaveAttribute("aria-pressed", "true");
    // Ort wird gezeichnet und liefert seinen Tooltip
    await expect.poll(() => page.evaluate(() => {
      const L = window.__stuttciv.app.layers, h = L.hits.find(h => h.m.it.name === "Patch Barracks");
      return h ? JSON.stringify(L.describe(h.m)) : "";
    })).toContain("76 ha");
    await page.locator('#look-switch [data-look="scifi"]').click();
    await page.locator('#scifi [data-tool="search"]').click();
    await page.locator("#scifi .sf-search input").fill("Kelley");
    await page.locator("#scifi .sf-search li").first().click();
    await expect(page.locator("#scifi .sf-dossier")).toContainText("US-Streitkräfte");
    await expect(page.locator('#scifi .toggles input[data-t="military"]')).toBeChecked();
  });

  test("Gründerorte: Suche, Tooltip und Website-Link", async ({ page }) => {
    await open(page);
    if (isMobile(page)) await page.locator("#topbar .search svg").click();
    await page.locator("#search-input").fill("Coworking0711");
    await page.locator("#search-results li", { hasText: "Gründerorte" }).first().click();
    await expect(page.locator('[data-layer="startups"]')).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => page.evaluate(() => {
      const L = window.__stuttciv.app.layers, h = L.hits.find(h => h.m.it.name === "Coworking0711");
      return h ? JSON.stringify(L.describe(h.m)) : "";
    })).toMatch(/Coworking-Space.*Stuttgart.*Website.*www\.coworking0711\.de/);
    await page.locator('#look-switch [data-look="scifi"]').click();
    await page.locator('#scifi [data-tool="search"]').click();
    await page.locator("#scifi .sf-search input").fill("Coworking0711");
    await page.locator("#scifi .sf-search li").first().click();
    await expect(page.locator("#scifi .sf-dossier").getByRole("link", { name: "Website" })).toHaveAttribute("href", "https://www.coworking0711.de");
    await expect(page.locator('#scifi .toggles input[data-t="startups"]')).toBeChecked();
  });

  test("Weltmarktführer und Forschung: Suche, Tooltip, Dossier und Kennzeichen am Wunder", async ({ page }) => {
    await open(page);
    if (isMobile(page)) await page.locator("#topbar .search svg").click();
    await page.locator("#search-input").fill("EMAG");
    await page.locator("#search-results li", { hasText: "Weltmarktführer" }).first().click();
    const tip = name => page.evaluate(n => {
      const L = window.__stuttciv.app.layers, h = L.hits.find(h => h.m.it.name === n);
      return h ? JSON.stringify(L.describe(h.m)) : "";
    }, name);
    await expect.poll(() => tip("EMAG")).toMatch(/Salach.*Beschäftigte.*2,5 Tsd\..*Umsatz.*496,0 Mio\. €.*Weltmarktführer-Index/);
    // Bosch steht als Wunder auf der Karte und trägt dort das Kennzeichen
    expect(await page.evaluate(() => {
      const a = window.__stuttciv.app;
      return JSON.stringify(a.layers.describe({ kind: "wonder", it: a.wonders.wonders.find(w => w.name === "Robert Bosch") }));
    })).toContain("Weltmarktführer");
    await page.locator('#look-switch [data-look="scifi"]').click();
    const find = async q => {
      await page.locator('#scifi [data-tool="search"]').click();
      await page.locator("#scifi .sf-search input").fill(q);
      await page.locator("#scifi .sf-search li").first().click();
    };
    const d = page.locator("#scifi .sf-dossier");
    await find("EMAG");
    await expect(d).toContainText("0,50 Mrd. €");
    await expect(d.getByRole("link", { name: "Index-Profil" })).toHaveAttribute("href", /^https:\/\/www\.weltmarktfuehrerindex\.de\//);
    await find("ZSW");
    await expect(d).toContainText("Zentrum für Sonnenenergie");
    await find("Robert Bosch");
    await expect(d).toContainText("(Weltmarktführer-Index)");
  });

  test("Ressourcen: Schildchen im Steckbrief, Landwirtin, in Sci-Fi zunächst aus", async ({ page }) => {
    await open(page, { hash: "#remshalden" });
    await expect(page.locator(".panel-body")).toContainText("Weinbau · 123 ha");
    await expect(page.locator('[data-layer="resources"]')).toHaveAttribute("aria-pressed", "true");
    await page.locator("#btn-advisors").evaluate(b => b.click());   // auf dem Handy kann das Panel ihn verdecken
    await expect(page.locator("#modal")).toContainText(/Größte Weinbaugemeinde: .+ mit \d+ ha Reben/);
    await expect(page.locator("#modal")).not.toContainText("{city}");
    await page.keyboard.press("Escape");
    await page.locator('#look-switch [data-look="scifi"]').click();
    await expect(page.locator('#scifi .toggles input[data-t="resources"]')).not.toBeChecked();
  });

  test("Pendler, Verkehr und Liniennetz: Steckbrief, Berater, Schalter gelten in beiden Looks", async ({ page }) => {
    await open(page, { hash: "#boeblingen" });
    await page.locator('#panel [role="tab"][data-t="work"]').click();
    await expect(page.locator(".panel-body")).toContainText("Größte Pendlerströme hierher");
    await expect(page.locator(".panel-body")).toContainText("Bahnhöfe");
    await page.locator("#btn-advisors").evaluate(b => b.click());
    await expect(page.locator("#modal")).toContainText("unsere wichtigste Handelsroute");
    await page.keyboard.press("Escape");
    // Voreinstellung je Look, eigene Wahl gilt in beiden
    const chip = id => page.locator(`[data-layer="${id}"]`), box = id => page.locator(`#scifi .toggles input[data-t="${id}"]`);
    await expect(chip("commuters")).toHaveAttribute("aria-pressed", "false");
    await chip("transit").evaluate(b => b.click());
    await expect(chip("transit")).toHaveAttribute("aria-pressed", "false");
    await page.locator('#look-switch [data-look="scifi"]').click();
    await expect(box("commuters")).toBeChecked();
    await expect(box("transit")).not.toBeChecked();
    await expect(box("transport")).not.toBeChecked();
    await box("transport").evaluate(b => b.click());
    await expect(box("transport")).toBeChecked();
  });

  test("Suchtreffer wird nie von Nachbarn verdeckt und wandert in den anderen Look", async ({ page }) => {
    await open(page);
    if (isMobile(page)) await page.locator("#topbar .search svg").click();
    await page.locator("#search-input").fill("TeamViewer");
    await page.locator("#search-results li").first().click();
    await expect.poll(() => page.evaluate(() => window.__stuttciv.app.layers.hits.some(h => h.m.it.name === "TeamViewer"))).toBe(true);
    await page.locator('#look-switch [data-look="scifi"]').click();
    await expect(page.locator("#scifi .sf-dossier h1")).toContainText("TeamViewer");
    // Haltestelle: Suche öffnet ihr Dossier, Zurück in Civ bleibt sie ausgewählt
    await page.locator('#scifi [data-tool="search"]').click();
    await page.locator("#scifi .sf-search input").fill("Charlottenplatz");
    await page.locator("#scifi .sf-search li").first().click();
    await expect(page.locator("#scifi .sf-dossier")).toContainText("STADTBAHN");
    expect(await page.evaluate(() => window.__stuttciv.store.get().sel.kind)).toBe("stop");
  });

  test("Sci-Fi-Dossier zeigt Kennzahlen eines Wunders lesbar", async ({ page }) => {
    await open(page, { hash: "#wunder-fraunhofer-ipa", look: "scifi" });
    const d = page.locator("#scifi .sf-dossier");
    await expect(d).toContainText("732 (2024)");
    await expect(d).not.toContainText("[object");
  });

  test("Ebenen schalten, Linse färbt die Karte", async ({ page }) => {
    await open(page);
    const chip = page.locator('[data-layer="research"]');
    await chip.scrollIntoViewIfNeeded();
    const before = await chip.getAttribute("aria-pressed");
    await chip.click();
    await expect(chip).toHaveAttribute("aria-pressed", before === "true" ? "false" : "true");
    await page.locator("#btn-lenses").scrollIntoViewIfNeeded();
    await page.locator("#btn-lenses").click();
    const opt = page.locator('#lens-menu .lens-opt[data-l]:not([data-l=""])').first();
    await expect(opt).toBeVisible();
    await opt.click();
    await expect(page.locator("#legend")).toBeVisible();
  });

  test("Hilfe und Quellen öffnen und schließen", async ({ page }) => {
    await open(page);
    for (const id of ["#btn-help", "#btn-pedia"]) {
      await page.locator(id).click();
      const m = page.locator("#modal");
      await expect(m).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(m).toBeHidden();
    }
    await page.locator("#btn-pedia").click();
    await expect(page.locator("#modal")).toContainText("OpenStreetMap");
    await expect(page.locator("#modal")).toContainText("Weltmarktführer");
  });

  test("Karte lässt sich ziehen", async ({ page }) => {
    await open(page);
    const [cx, cy] = await freeSpot(page);
    const before = await page.evaluate(() => location.hash);
    const shot1 = await page.locator("#map").screenshot();
    await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 120, cy + 60, { steps: 6 }); await page.mouse.up();
    await page.waitForTimeout(400);
    const shot2 = await page.locator("#map").screenshot();
    expect(Buffer.compare(shot1, shot2)).not.toBe(0);
    expect(await page.evaluate(() => location.hash)).toBe(before);
  });
});

test.describe("Sci-Fi-Look", () => {
  test("Umschalten hin und zurück, Karte gezeichnet", async ({ page, baseURL }) => {
    const w = watch(page, baseURL);
    await open(page);
    await page.locator('#look-switch [data-look="scifi"]').click();
    await expect(page.locator("#scifi")).toBeVisible();
    await page.waitForTimeout(1200);
    expect(await canvasInk(page, "#scifi .sf-map")).toBeGreaterThan(20);
    await expect(page.locator('#look-switch [data-look="scifi"]')).toHaveAttribute("aria-pressed", "true");
    await page.locator('#look-switch [data-look="civ"]').click();
    await expect(page.locator("#scifi")).toBeHidden();
    await expect(page.locator("#map")).toBeVisible();
    expect(w.issues, w.issues.join("\n")).toEqual([]);
  });

  test("Suche und Quellen im Sci-Fi-Look", async ({ page }) => {
    await open(page, { look: "scifi" });
    await page.locator('#scifi [data-tool="search"]').click();
    const box = page.locator("#scifi .sf-search");
    await expect(box).toBeVisible();
    await box.locator("input").fill("Böblingen");
    await box.locator("li").first().click();
    await expect(page.locator("#scifi")).toContainText(/BÖBLINGEN|Böblingen/);
    await page.locator('#scifi [data-tool="sources"]').click();
    await expect(page.locator("#modal")).toBeVisible();
  });

  test("Escape schließt nur die Suche, das Panel dahinter bleibt offen", async ({ page }) => {
    test.skip(isMobile(page), "keine Tastatur");
    await open(page, { hash: "#ludwigsburg" });
    await page.locator("#search-input").fill("Filderstadt");
    await expect(page.locator("#search-results li")).toHaveCount(2);   // Gemeinde und Haltestelle, der Bahnhof nicht noch einmal
    await page.keyboard.press("Escape");
    await expect(page.locator("#search-results")).toBeHidden();
    await expect(page.locator("#panel")).toBeVisible();
    await page.locator('#look-switch [data-look="scifi"]').click();
    const d = page.locator("#scifi .sf-dossier"), box = page.locator("#scifi .sf-search");
    await expect(d).toContainText("Ludwigsburg");
    await page.locator('#scifi [data-tool="search"]').click();
    await box.locator("input").fill("xyz");
    await expect(box).toContainText("KEIN TREFFER");
    await page.keyboard.press("Escape");
    await expect(box).toBeHidden();
    await expect(d).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(d).toBeHidden();
    await expect(page).toHaveURL(/\/$/);
  });

  test("Taste T wechselt den Look (Desktop)", async ({ page }) => {
    test.skip(isMobile(page), "keine Tastatur");
    await open(page);
    await page.locator("#map").click({ position: { x: 5, y: 200 } }).catch(() => {});
    await page.keyboard.press("t");
    await expect(page.locator("#scifi")).toBeVisible();
    await page.keyboard.press("t");
    await expect(page.locator("#scifi")).toBeHidden();
  });
});

test.describe("Barrierearmut", () => {
  test("alle Buttons und Links haben einen Namen", async ({ page }) => {
    await open(page);
    const nameless = await page.evaluate(() => [...document.querySelectorAll("button, a[href]")]
      .filter(e => e.offsetParent !== null)
      .filter(e => !(e.textContent.trim() || e.getAttribute("aria-label") || e.getAttribute("title")))
      .map(e => e.outerHTML.slice(0, 80)));
    expect(nameless).toEqual([]);
    await expect(page.locator("html")).toHaveAttribute("lang", "de");
  });
});
