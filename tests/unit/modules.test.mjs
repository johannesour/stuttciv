// Unit-Tests der reinen JS-Module (ohne Browser): node --test tests/unit
import { test } from "node:test";
import assert from "node:assert/strict";
import { esc, safeUrl, safeColor, slug, fmtShort, fmtPct, fmt } from "../../site/js/format.js";
import { Grid } from "../../site/js/hex.js";
import { Camera } from "../../site/js/camera.js";
import { formatValue, rampColor } from "../../site/js/core/domain/lens.js";
import { Transit } from "../../site/js/transit.js";
import { describePlace, describeCell } from "../../site/js/core/domain/describe.js";
import { tooltipHtml } from "../../site/js/ui/tooltip.js";
import { legendHtml } from "../../site/js/ui/legend.js";
import { ART, motifOf } from "../../site/js/sprites.js";

test("esc maskiert alle HTML-Sonderzeichen", () => {
  assert.equal(esc(`<img src=x onerror="a('b')">&`), "&lt;img src=x onerror=&quot;a(&#39;b&#39;)&quot;&gt;&amp;");
  assert.equal(esc(null), ""); assert.equal(esc(undefined), ""); assert.equal(esc(0), "0");
});

test("safeUrl lässt nur http(s) durch", () => {
  assert.equal(safeUrl("https://de.wikipedia.org/wiki/Stuttgart"), "https://de.wikipedia.org/wiki/Stuttgart");
  assert.equal(safeUrl("http://example.org/?a=1&b=2"), "http://example.org/?a=1&amp;b=2");
  for (const bad of ["javascript:alert(1)", " JavaScript:alert(1)", "data:text/html,<script>", "vbscript:x", "//evil.example", "", null, undefined])
    assert.equal(safeUrl(bad), "#", String(bad));
  assert.ok(!safeUrl('https://x.org/" onmouseover="alert(1)').includes('"'));
});

test("safeColor akzeptiert Hex und Namen, sonst Fallback", () => {
  assert.equal(safeColor("#E2001A"), "#E2001A");
  assert.equal(safeColor("red"), "red");
  assert.equal(safeColor('red;background:url(x)'), "#888");
  assert.equal(safeColor('#fff" onclick="x'), "#888");
  assert.equal(safeColor(undefined, "#000"), "#000");
});

test("slug: Umlaute und Sonderzeichen", () => {
  assert.equal(slug("Esslingen am Neckar"), "esslingen-am-neckar");
  assert.equal(slug("Schwäbisch Gmünd"), "schwaebisch-gmuend");
  assert.equal(slug("Großbottwar"), "grossbottwar");
  assert.equal(slug("  Bad Überkingen!! "), "bad-ueberkingen");
});

test("Zahlenformat deutsch", () => {
  assert.equal(fmt(1234.5, 1), "1.234,5");
  assert.equal(fmtPct(0.123), "12,3 %");
  assert.equal(fmt(null), "–");
  assert.match(fmtShort(2_780_000), /2,78\s*Mio/);
});

test("Hexgitter: cellAt trifft jede Zellmitte, Nachbarschaft ist symmetrisch", () => {
  const g = new Grid({ radius: 10, cols: 23, rows: 17 });
  for (let i = 0; i < g.N; i++) {
    assert.equal(g.cellAt(g.cx[i], g.cy[i]), i);
    for (let k = 0; k < 6; k++) {
      const n = g.neighbor(i, k);
      if (n < 0) continue;
      assert.equal(g.neighbor(n, (k + 3) % 6), i, `Zelle ${i} Kante ${k}`);
      assert.ok(Math.abs(Math.hypot(g.cx[n] - g.cx[i], g.cy[n] - g.cy[i]) - g.W) < 1e-3);
    }
  }
  assert.equal(g.cellAt(-500, -500), -1);
});

test("Kamera: toScreen/toWorld sind invers, zoomAt hält den Punkt fest", () => {
  const c = new Camera(4000, 3000); c.resize(1280, 800); c.fit();
  const [sx, sy] = c.toScreen(1234, 567), [wx, wy] = c.toWorld(sx, sy);
  assert.ok(Math.abs(wx - 1234) < 1e-6 && Math.abs(wy - 567) < 1e-6);
  c.z = 1; c.x = 2000; c.y = 1500;
  const before = c.toWorld(300, 200); c.zoomAt(300, 200, 1.5); const after = c.toWorld(300, 200);
  assert.ok(Math.hypot(before[0] - after[0], before[1] - after[1]) < 1e-6);
  c.z = 999; c.clamp(); assert.equal(c.z, c.maxZ);
  c.x = -50; c.clamp(); assert.equal(c.x, 0);
});

test("Linsen: Werte formatieren und Farbrampe", () => {
  assert.equal(formatValue({ format: "pct" }, 0.256), "26 %");
  assert.equal(formatValue({ format: "eur" }, 1234), "1.234 €");
  assert.equal(formatValue({ format: "cat", categories: ["a", "b"] }, 1), "b");
  assert.equal(formatValue({}, null), "keine Daten");
  assert.equal(rampColor(["#000000", "#ffffff"], 0), "rgb(0,0,0)");
  assert.equal(rampColor(["#000000", "#ffffff"], 1), "rgb(255,255,255)");
  assert.equal(rampColor(["#000000", "#ffffff"], 7), "rgb(255,255,255)");
});

test("Transit: Farben und Linienbezeichnungen aus Daten werden entschärft", () => {
  const t = new Transit({
    lines: [{ ref: "S1", colour: "#7AB51D", mode: "s" }, { ref: '<b>U1</b>', colour: 'x" onclick="evil()', mode: "u" }],
    segments: [{ p: [0, 0, 10, 0, 20, 5], l: [0, 1] }], stops: [{ name: "Hbf", x: 0, y: 0, l: [0, 1], mode: "s" }],
  });
  assert.equal(t.lines[1].colour, "#888");
  const html = tooltipHtml(describePlace({ kind: "stop", obj: t.stops[0], layer: { net: { lines: t.lines, modes: { s: "S-Bahn" } } } }, { byId: new Map() }));
  assert.match(html, /S-Bahn.*S1/);
  assert.ok(!html.includes("<b>U1") && !html.includes("onclick"));
  const pts = []; const ctx = { beginPath() {}, moveTo: (x, y) => pts.push([x, y]), lineTo: (x, y) => pts.push([x, y]) };
  t.path(ctx, [0, 0, 10, 0], 2);
  assert.deepEqual(pts.map(p => p.map(v => Math.round(v * 1000) / 1000)), [[0, 2], [10, 2]]);
});

test("Sprites: jedes Motiv aus motifOf existiert in ART", () => {
  const cases = [["wonder", { short: "?", kind: "museum" }], ["site", { sprite: "maker" }],
    ["site", { sprite: "barracks" }], ["site", { sprite: "gibtsnicht" }], ["site", { sprite: "airport" }], ["site", { sprite: "port" }],
    ["unbekannt", {}]];
  for (const [k, it] of cases) assert.ok(ART[motifOf(k, it)], `${k} → ${motifOf(k, it)}`);
});

test("Tooltip und Legende: maskieren Texte und Farben, leere Werte ohne zweite Spalte", () => {
  const html = tooltipHtml({ title: "<i>", rows: [["A", "<u>", 'x" onclick="evil()'], ["B", null], ["C", ""]] });
  assert.ok(!/<i>|<u>|onclick/.test(html));
  assert.equal(html.match(/<span/g).length, 4);
  const cat = legendHtml({ name: "N", format: "cat", values: [0, null, 0], categories: ["<x>", "leer"], ramp: ["#112233", "#445566"], description: "D" }, { note: "Hinweis." });
  assert.ok(cat.includes("&lt;x&gt;") && !cat.includes("leer") && cat.includes("Hinweis. D"));
  assert.equal(legendHtml({ name: "N", domain: [0, 10], ramp: ["#000000", "#ffffff"], description: "" }).match(/<span>/g).length, 3);
  const world = { gem: [-1], base: [0], feat: [0], rel: [0], elev: [300], tables: { base: ["Wasser"], feat: [""], rel: [""] } };
  assert.deepEqual(describeCell(0, { world, cities: [], kreise: [] }), { title: "Außerhalb der Region", rows: [["Gelände", "Wasser"], ["Höhe", "300 m ü. NHN"]] });
});
