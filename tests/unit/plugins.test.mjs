// Unit-Tests für das Laden nach Manifest und die Schnittstelle für Erweiterungen (ohne Browser)
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createData, openData } from "../../site/js/core/data.js";
import { installPlugins } from "../../site/js/core/plugins.js";
import regionalplan from "../../site/js/features/regionalplan.js";
import militaer from "../../site/js/features/militaer.js";
import gruenderorte from "../../site/js/features/gruenderorte.js";
import { ART } from "../../site/js/sprites.js";

const manifest = { files: {
  a: { file: "a.json", load: "core" }, b: { file: "b.json", load: "start" },
  c: { file: "c.json", load: "start" }, d: { file: "d.json", load: "feature" },
} };
const ok = v => ({ ok: true, json: async () => v }), gone = { ok: false, status: 404 };
const quiet = async fn => {
  const w = mock.method(console, "warn", () => {}), e = mock.method(console, "error", () => {});
  try { return await fn({ warns: w.mock, errors: e.mock }); } finally { w.mock.restore(); e.mock.restore(); }
};
const plugin = (id, install, data) => async () => ({ default: { id, data, install } });

test("data: Gruppen laut Manifest, fehlende Startdatei ist null, fehlende Pflichtdatei bricht ab", () => quiet(async () => {
  const seen = [];
  const d = createData(manifest, async u => { seen.push(u); return u === "data/c.json" ? gone : ok(u); });
  assert.deepEqual(await d.group("core"), { a: "data/a.json" });
  assert.deepEqual(await d.group("start"), { b: "data/b.json", c: null });
  assert.ok(!seen.includes("data/d.json"), "Dateien der Erweiterungen lädt der Start nicht");
  await assert.rejects(createData(manifest, async () => gone).group("core"), /a\.json: 404/);
  await assert.rejects(d.load("toString"), /nicht im Manifest/);
}));

test("data: ein Abruf je Datei, nach Fehler neuer Versuch", async () => {
  let n = 0;
  const d = createData(manifest, async () => ++n === 1 ? gone : ok(n));
  await assert.rejects(d.load("a"));
  assert.deepEqual(await Promise.all([d.load("a"), d.load("a")]), [2, 2]);
  assert.equal(await d.load("a"), 2);
  await assert.rejects(openData(async () => gone), /manifest\.json: 404/);
});

test("plugins: Beiträge nach Panel und Tab, null entfällt", async () => {
  const r = await installPlugins([plugin("x", (api, { d }) => {
    api.badge("city", c => c.big ? { name: "N", label: d } : null);
    api.section("city", { tab: "land", build: () => ({ title: "T", items: [] }) });
  }, ["d"])], { load: async n => n.toUpperCase() });
  assert.deepEqual(r.badges("city", { big: true }), [{ name: "N", label: "D" }]);
  assert.deepEqual(r.badges("city", {}), []);
  assert.equal(r.sections("city", {}, "land").length, 1);
  assert.equal(r.sections("city", {}, "work").length, 0);
  assert.equal(r.sections("city", {}).length, 1, "ohne Tab alle Abschnitte");
});

test("plugins: defekte Erweiterungen stören die anderen nicht", () => quiet(async ({ errors, warns }) => {
  const badge = api => api.badge("city", () => ({ name: "g", label: "gut" }));
  const r = await installPlugins([
    async () => { throw new Error("404"); },
    plugin("ohneDaten", badge, ["fehlt"]),
    plugin("halb", api => { badge(api); throw new Error("kaputt"); }),
    plugin("falsch", api => api.badge("gibtsnicht", () => null)),
    plugin("gut", badge), plugin("gut", badge),
    plugin("wirft", api => api.badge("city", () => { throw new Error("beim Zeichnen"); })),
  ], { load: async () => { throw new Error("fehlt"); } });
  assert.deepEqual(r.installed, ["gut", "wirft"]);
  assert.deepEqual(r.badges("city", {}).map(b => b.label), ["gut"]);
  assert.equal(warns.callCount(), 2);
  assert.equal(errors.callCount(), 4, "halb, falsch, doppelt, beim Zeichnen");
}));

test("plugins: Ebenen, doppelte und unvollständige werden abgelehnt", () => quiet(async ({ errors }) => {
  const layer = id => api => api.layer({ id, label: id, sites: [] });
  const r = await installPlugins([plugin("a", layer("x")), plugin("b", layer("x")), plugin("c", api => api.layer({ id: "y" })), plugin("d", layer("z"))], {});
  assert.deepEqual(r.layers().map(l => [l.id, l.on]), [["x", false], ["z", false]]);
  assert.equal(errors.callCount(), 2);
}));

test("militaer: Ebene aus den echten Daten, fehlende Angaben entfallen", async () => {
  const real = JSON.parse(readFileSync(new URL("../../site/data/military.json", import.meta.url)));
  const load = async sites => (await installPlugins([async () => ({ default: militaer })], { load: async () => ({ sites }) })).layers()[0];
  const l = await load(real.sites);
  assert.equal(l.id, "military"); assert.equal(l.sites.length, real.sites.length);
  const patch = l.sites.find(s => s.name === "Patch Barracks");
  assert.deepEqual(patch.rows, [["Betreiber", "US-Streitkräfte"], ["Fläche", "76 ha"]]);
  assert.ok(l.sites.every(s => ART[s.sprite] && Number.isFinite(s.x) && Number.isFinite(s.y)));
  assert.deepEqual((await load([{ name: "?", x: 1, y: 2, operator: null }])).sites[0].rows, [["Betreiber", "k. A."]]);
  assert.equal(patch.flag, "us");
  const pol = l.sites.find(s => s.name.startsWith("Polizeipräsidium"));
  assert.deepEqual([pol.sub, pol.flag], ["Betreiber k. A.", null], "kein geratener Betreiber");
});

test("plugins: Sätze für Berater nur für bekannte Figuren", () => quiet(async ({ errors }) => {
  const r = await installPlugins([plugin("a", api => api.fact("wirtschaftsfoerderung", "Satz")), plugin("b", api => api.fact("koch", "x")), plugin("c", api => api.fact("wirtschaftsfoerderung"))], {});
  assert.deepEqual(r.facts("wirtschaftsfoerderung"), ["Satz"]);
  assert.equal(errors.callCount(), 2);
}));

test("gruenderorte: Ebene aus den echten Daten, Motiv je Art, Link nur wenn vorhanden", async () => {
  const real = JSON.parse(readFileSync(new URL("../../site/data/startups.json", import.meta.url)));
  const r = await installPlugins([async () => ({ default: gruenderorte })], { load: async () => real });
  const [l] = r.layers();
  assert.deepEqual([l.id, l.on, l.sites.length], ["startups", false, real.items.length]);
  assert.ok(l.sites.every(s => ART[s.sprite] && s.sub && s.city));
  const by = n => l.sites.find(s => s.name === n);
  assert.deepEqual(by("Coworking0711").link, { label: "Website", url: "https://www.coworking0711.de" });
  assert.deepEqual([by("Coworking0711").sprite, by("Makerspace Universum").sprite], ["office", "maker"]);
  assert.equal(by("Technologiepark").link, null);
  assert.ok(r.facts("wirtschaftsfoerderung")[0].startsWith(`${real.items.length} `));
});

test("Wunder: Gründungsjahr ohne führende Null", () => {
  const { wonders } = JSON.parse(readFileSync(new URL("../../site/data/wonders.json", import.meta.url)));
  for (const w of wonders) if (w.metrics.inception != null) assert.match(w.metrics.inception, /^-?[1-9]\d*$/, w.name);
});

test("regionalplan: Quelle je Stufe, 0 ha und fehlende Gemeinden ohne Text", async () => {
  const gemeinden = {
    1: { central: "Mittelzentrum", central_level: 2, central_partner: "A/B", settlement: "Siedlungsbereich", green_share: 0, pv_ha: 0, housing_focus: ["X", "Y"] },
    2: { central: "Kleinzentrum", central_level: 4, settlement: "Eigenentwicklung", green_share: 0.5, pv_ha: 12 },
  };
  const r = await installPlugins([async () => ({ default: regionalplan })], { load: async () => ({ gemeinden }) });
  const [b] = r.badges("city", { id: "1" });
  assert.equal(b.source, "lep_bw"); assert.equal(b.title, "Doppelzentrum A/B");
  assert.equal(r.badges("city", { id: "2" })[0].source, "regionalplan");
  assert.deepEqual(r.sections("city", { id: "1" })[0].items, [{ label: "Grünzug", share: 0, color: "#5e9a3e" }, { text: "Schwerpunkt Wohnungsbau: X, Y" }]);
  assert.equal(r.sections("city", { id: "2" })[0].items[1].text, "12 ha Vorbehaltsgebiet für Solarparks.");
  assert.deepEqual([r.badges("city", { id: "9" }), r.sections("city", { id: "9" })], [[], []]);
});
