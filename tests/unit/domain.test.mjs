// Unit-Tests der gemeinsamen Domänenlogik (Linsen, Rang, Suche), ohne Browser
import { test } from "node:test";
import assert from "node:assert/strict";
import { valueAt, normalize, colorOf, isDiverging, legendMid, rankOf, ranking, formatValue, ensureValues } from "../../site/js/core/domain/lens.js";
import { search, normText } from "../../site/js/core/domain/search.js";
import { wonderFacts } from "../../site/js/core/domain/wonder.js";
import { readFileSync } from "node:fs";

// Drei Hexes: zwei in Gemeinde 0 bzw. 1, eines außerhalb der Region
const world = { owner: [0, 0, -1], gem: [0, 1, -1] };

test("valueAt: Gemeinde- und Hex-Linsen, außerhalb keine Daten", () => {
  const gem = { level: "gemeinde", values: [10, null] }, hex = { level: "hex", values: [1, 2, 3] };
  assert.equal(valueAt(world, gem, 0), 10);
  assert.equal(valueAt(world, gem, 1), null, "fehlender Wert bleibt null, nicht 0");
  assert.equal(valueAt(world, gem, 2), null);
  assert.equal(valueAt(world, hex, 1), 2);
  assert.equal(valueAt(world, hex, 2), null, "Hex außerhalb der Region");
  assert.equal(valueAt(world, { level: "hex" }, 0), null, "Werte noch nicht geladen");
});

test("normalize: linear, logarithmisch, kategorial, begrenzt auf 0…1", () => {
  const lin = { domain: [0, 200] }, log = { domain: [10, 1000], scale: "log" }, cat = { format: "cat", categories: ["a", "b", "c"] };
  assert.equal(normalize(lin, 50), 0.25);
  assert.equal(normalize(lin, -5), 0);
  assert.equal(normalize(lin, 900), 1);
  assert.equal(normalize(lin, null), null);
  assert.equal(normalize(lin, NaN), null);
  assert.ok(Math.abs(normalize(log, 100) - 0.5) < 1e-9);
  assert.equal(normalize(log, 0), 0);
  assert.equal(normalize(cat, 2), 1);
  assert.equal(normalize({ domain: [5, 5] }, 5), 0, "leere Spanne teilt nicht durch 0");
});

test("colorOf: Rampe, Stufen, Kategorien", () => {
  const l = { domain: [0, 1], ramp: ["#000000", "#ffffff"] };
  assert.equal(colorOf(l, 0), "rgb(0,0,0)");
  assert.equal(colorOf(l, 1), "rgb(255,255,255)");
  assert.equal(colorOf(l, 0.26, 4), colorOf(l, 0.25), "auf Viertel gerundet");
  assert.equal(colorOf(l, null), null);
  assert.equal(colorOf({ format: "cat", ramp: ["#111111", "#222222"] }, 1), "#222222");
});

test("Legende: Mitte und divergierende Linsen", () => {
  assert.equal(legendMid({ domain: [0, 10] }), 5);
  assert.equal(legendMid({ domain: [-1, 3], center: 0 }), 0);
  assert.ok(Math.abs(legendMid({ domain: [1, 100], scale: "log" }) - 10) < 1e-9);
  assert.ok(isDiverging({ center: 0 }));
  assert.ok(!isDiverging({}));
  assert.ok(!isDiverging(null));
});

test("rankOf: 1 = größter Wert, Gleichstand teilt den Rang, Lücken zählen nicht", () => {
  const v = [5, null, 9, 5, 1];
  assert.deepEqual(rankOf(v, 9), { r: 1, n: 4 });
  assert.deepEqual(rankOf(v, 5), { r: 2, n: 4 });
  assert.deepEqual(rankOf(v, 1), { r: 4, n: 4 });
  assert.equal(rankOf(v, null), null);
});

test("ranking: absteigend, ohne fehlende Werte", () => {
  const cities = [{ n: "a", v: 2 }, { n: "b", v: null }, { n: "c", v: 7 }];
  assert.deepEqual(ranking(cities, c => c.v).map(x => x.it.n), ["c", "a"]);
});

test("formatValue: fehlende Werte sind „keine Daten“", () => {
  assert.equal(formatValue({ format: "pct" }, null), "keine Daten");
  assert.equal(formatValue({ format: "pct" }, NaN), "keine Daten");
});

test("ensureValues lädt einmal, auch bei parallelen Aufrufen", async () => {
  let calls = 0;
  const fetchFn = async url => { calls++; assert.equal(url, "data/lens_x.json"); return { ok: true, json: async () => [1, 2] }; };
  const l = { id: "x", file: "lens_x.json" };
  assert.deepEqual(await Promise.all([ensureValues(l, fetchFn), ensureValues(l, fetchFn)]), [true, true]);
  assert.deepEqual(l.values, [1, 2]);
  assert.equal(await ensureValues(l, fetchFn), true);
  assert.equal(calls, 1);
  const bad = { id: "y", file: "lens_y.json" };
  const err = console.error; console.error = () => {};
  try { assert.equal(await ensureValues(bad, async () => ({ ok: false, status: 404 })), false); }
  finally { console.error = err; }
  assert.equal(bad.values, undefined);
});

test("search: Akzente egal, Wortanfang zuerst, dann score, begrenzt", () => {
  const pool = [
    { label: "Ostfildern", score: 40 }, { label: "Filderstadt", score: 46 },
    { label: "Leinfelden-Echterdingen", score: 40 }, { label: "Böblingen", score: 51 },
  ];
  assert.deepEqual(search(pool, "fild").map(p => p.label), ["Filderstadt", "Ostfildern"]);
  assert.deepEqual(search(pool, "BOEB").map(p => p.label), [], "ö ist nicht oe");
  assert.deepEqual(search(pool, "bob").map(p => p.label), ["Böblingen"]);
  assert.equal(search(pool, "  ").length, 0);
  assert.equal(search(pool, "e", 2).length, 2);
  assert.equal(normText("Ébersbach"), "ebersbach");
});

test("wonderFacts: alle echten Wunder ohne [object Object], Jahr optional", () => {
  const { wonders } = JSON.parse(readFileSync(new URL("../../site/data/wonders.json", import.meta.url)));
  for (const w of wonders) for (const f of wonderFacts(w)) {
    assert.ok(typeof f.value === "string" && !/object|NaN|undefined|null/.test(f.value), `${w.name}: ${f.label} ${f.value}`);
  }
  assert.ok(wonders.every(w => wonderFacts(w).length === Object.keys(w.metrics ?? {}).length), "keine Kennzahl fällt weg");
  assert.deepEqual(wonderFacts({ kind: "company", metrics: { employees: { value: 732, year: "2024" }, revenue: { value: 2e9, year: null }, inception: "1971" } }),
    [{ key: "employees", label: "Beschäftigte", value: "732", year: "2024" }, { key: "revenue", label: "Umsatz", value: "2,0 Mrd. €", year: null }, { key: "inception", label: "Gegründet", value: "1971", year: null }]);
  assert.deepEqual(wonderFacts({}), []);
});
