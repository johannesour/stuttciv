// Unit-Tests für das Laden nach Manifest und die Schnittstelle für Erweiterungen (ohne Browser)
import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createData, openData } from "../../site/js/core/data.js";
import { installPlugins } from "../../site/js/core/plugins.js";
import regionalplan from "../../site/js/features/regionalplan.js";
import militaer from "../../site/js/features/militaer.js";
import gruenderorte from "../../site/js/features/gruenderorte.js";
import weltmarktfuehrer from "../../site/js/features/weltmarktfuehrer.js";
import ressourcen from "../../site/js/features/ressourcen.js";
import forschung from "../../site/js/features/forschung.js";
import pendler from "../../site/js/features/pendler.js";
import verkehr from "../../site/js/features/verkehr.js";
import oepnv from "../../site/js/features/oepnv.js";
import { FEATURES } from "../../site/js/features/index.js";
import { createStore } from "../../site/js/core/store.js";
import { createLayers } from "../../site/js/core/layers.js";
import { searchPool } from "../../site/js/core/domain/places.js";
import { search } from "../../site/js/core/domain/search.js";
import { wonderOfCompany } from "../../site/js/core/domain/dedupe.js";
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
  assert.equal(r.sections("city", {}, { tab: "land" }).length, 1);
  assert.equal(r.sections("city", {}, { tab: "work" }).length, 0);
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
  assert.deepEqual(r.layers().map(l => [l.id, l.on.civ, l.on.scifi]), [["x", false, false], ["z", false, false]]);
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
  assert.deepEqual(r.facts("wirtschaftsfoerderung"), [{ text: "Satz", city: null }]);
  assert.equal(errors.callCount(), 2);
}));

test("gruenderorte: Ebene aus den echten Daten, Motiv je Art, Link nur wenn vorhanden", async () => {
  const real = JSON.parse(readFileSync(new URL("../../site/data/startups.json", import.meta.url)));
  const r = await installPlugins([async () => ({ default: gruenderorte })], { load: async () => real });
  const [l] = r.layers();
  assert.deepEqual([l.id, l.on.civ, l.sites.length], ["startups", false, real.items.length]);
  assert.ok(l.sites.every(s => ART[s.sprite] && s.sub && s.city));
  const by = n => l.sites.find(s => s.name === n);
  assert.deepEqual(by("Coworking0711").links, [{ label: "Website", url: "https://www.coworking0711.de" }]);
  assert.deepEqual(by("Coworking0711").tip, [["Website", "www.coworking0711.de"]]);
  assert.deepEqual([by("Coworking0711").sprite, by("Makerspace Universum").sprite], ["office", "maker"]);
  assert.deepEqual([by("Technologiepark").links, by("Technologiepark").tip], [[], []]);
  assert.ok(r.facts("wirtschaftsfoerderung")[0].text.startsWith(`${real.items.length} `));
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

test("plugins: optionale Dateien dürfen fehlen, Wunder nehmen nur Kennzeichen an", () => quiet(async ({ errors }) => {
  let got;
  const load = async n => { if (n === "fehlt") throw new Error("404"); return n; };
  const r = await installPlugins([
    async () => ({ default: { id: "a", data: ["da"], optional: ["fehlt"], install(api, f) { got = f; api.badge("wonder", w => ({ name: "N", label: w.id })); } } }),
    plugin("b", api => api.section("wonder", { build: () => null })),
  ], { load });
  assert.deepEqual(got, { da: "da", fehlt: null });
  assert.deepEqual(r.installed, ["a"]);
  assert.deepEqual(r.badges("wonder", { id: "w" }), [{ name: "N", label: "w" }]);
  assert.equal(errors.callCount(), 1);
}));

test("dedupe: Firmen über Namensteile, Rechtsformen und kurze Wörter zählen nicht", () => {
  const ws = [{ kind: "landmark", name: "Kärcher-Turm" }, { kind: "company", name: "Kärcher" }, { kind: "company", name: "Lapp Holding SE" }];
  assert.equal(wonderOfCompany(ws, "Alfred Kärcher"), ws[1]);
  assert.equal(wonderOfCompany(ws, "Lapp Group"), ws[2]);
  assert.equal(wonderOfCompany(ws, "RECARO Holding"), null);
  assert.equal(wonderOfCompany(ws, "TTS SE"), null);
});

const real = n => JSON.parse(readFileSync(new URL(`../../site/data/${n}.json`, import.meta.url)));
const withReal = (feature, gone = []) => installPlugins([async () => ({ default: feature })], { load: async n => { if (gone.includes(n)) throw new Error("404"); return real(n); } });

test("weltmarktfuehrer: Ort oder Kennzeichen am Wunder, nie beides", async () => {
  const r = await withReal(weltmarktfuehrer), [l] = r.layers(), total = real("research").champions.length;
  const marked = real("wonders").wonders.filter(w => r.badges("wonder", w).length);
  assert.deepEqual([l.id, l.on.civ, l.sites.length, marked.length], ["champions", true, total - 12, 12]);
  assert.ok(!l.sites.some(s => s.name === "Robert Bosch") && marked.some(w => w.name === "Robert Bosch"));
  assert.ok(l.sites.every(s => ART[s.sprite] && s.city && s.links[0].label === "Index-Profil"));
  const by = n => l.sites.find(s => s.name === n);
  assert.deepEqual(by("TeamViewer").rows, [["Branche", by("TeamViewer").sub.split(" · ")[1]], ["Stammsitz", "Göppingen"], ["Beschäftigte", "1.925"], ["Umsatz", "0,75 Mrd. €"], ["Quelle", "Weltmarktführer-Index DACH"]]);
  assert.deepEqual([by("Exyte").size.civ, by("TeamViewer").size.civ], [11, 9.5]);
  assert.equal((await withReal(weltmarktfuehrer, ["wonders"])).layers()[0].sites.length, total, "ohne Wunder bleiben alle Orte");
  // fehlende Angaben entfallen, statt als 0 zu erscheinen
  const [m] = (await installPlugins([async () => ({ default: weltmarktfuehrer })], { load: async () => ({ champions: [{ name: "Test", employees: null, revenue: null, branche: "B", town: "O", x: 1, y: 2 }] }) })).layers();
  assert.deepEqual(m.sites[0].tip, [["Quelle", "Weltmarktführer-Index"]]);
});

test("forschung: ohne die Institute, die schon Wunder sind, mit Motiv je Art", async () => {
  const [l] = (await withReal(forschung)).layers(), ids = new Set(real("wonders").wonders.map(w => w.id));
  assert.deepEqual([l.id, l.on.civ, l.sites.length], ["research", true, real("research").institutes.filter(i => !ids.has(i.id)).length]);
  assert.ok(l.sites.every(s => ART[s.sprite] && s.city && s.sub));
  const by = n => l.sites.find(s => s.short === n);
  assert.equal(by("Fraunhofer IPA"), undefined);
  assert.deepEqual(["DLR Stuttgart", "HLRS", "WINSENT Windtestfeld", "Bosch Forschungscampus", "ZSW"].map(n => by(n).sprite), ["aerospace", "datacenter", "wind", "hq", "lab"]);
  assert.equal(by("ZSW").rows[0][0], "Einrichtung");
});

test("plugins: Abschnitt nur für eine Ansicht, Satz mit Gemeinde braucht beides", () => quiet(async ({ errors }) => {
  const r = await installPlugins([
    plugin("a", api => api.section("city", { tab: "t", look: "civ", build: () => ({ title: "T", items: [] }) })),
    plugin("b", api => api.fact("landwirtschaft", "In {city}", { city: "1" })),
    plugin("c", api => api.fact("landwirtschaft", "In {city}")), plugin("d", api => api.fact("landwirtschaft", "Hier", { city: "1" })),
  ], {});
  assert.deepEqual([{ look: "civ" }, { look: "scifi" }, {}].map(o => r.sections("city", {}, o).length), [1, 0, 1]);
  assert.deepEqual(r.facts("landwirtschaft"), [{ text: "In {city}", city: "1" }]);
  assert.equal(errors.callCount(), 2);
}));

test("ressourcen: Ebene, Schildchen im Überblick und Sätze der Landwirtin", async () => {
  const r = await withReal(ressourcen), [l] = r.layers(), { items } = real("resources");
  assert.deepEqual([l.id, l.on, l.search, l.sites.length], ["resources", { civ: true, scifi: false }, false, items.length]);
  assert.ok(l.sites.every(s => ART[s.sprite] && s.sprite !== "factory" && s.city && s.sub));
  const by = n => l.sites.find(s => s.name === n);
  const wine = by("Weinberge Remshalden");
  assert.deepEqual([wine.label, wine.value, wine.tip, wine.rows[0], wine.listed], ["Remshalden · 123 ha", "123 ha", [["Weinberge in OSM auf Gemeindegebiet", "Remshalden"]], ["Fläche", "123,0 ha"], false]);
  assert.deepEqual([by("Kraftwerk Pleidelsheim").rows[0], by("Kraftwerk Pleidelsheim").listed], [["Leistung", "4,4 MW"], true]);
  // Quelle ohne Menge: keine erfundene 0
  const spring = by("Sauerbrunnen");
  assert.deepEqual([spring.label, spring.value, spring.rows[0][0]], ["Sauerbrunnen", null, "Details"]);
  const [s] = r.sections("city", { id: "08119090" }, { tab: "overview", look: "civ" });
  assert.ok(s.items.some(i => i.tag === "Weinbau · 123 ha"));
  assert.deepEqual(r.sections("city", { id: "0" }), []);
  assert.equal(r.facts("landwirtschaft").length, 3);
});

test("pendler: Ströme, Abschnitte, Ausspruch, Sätze und Meldungen", async () => {
  const r = await withReal(pendler), [l] = r.layers(), { routes } = real("commuters");
  assert.deepEqual([l.id, l.on, l.label, l.flows.length, l.sites], ["commuters", { civ: false, scifi: true }, { civ: "Pendler", scifi: "Transitströme" }, routes.length, []]);
  assert.ok(l.flows.every((f, i) => i === 0 || l.flows[i - 1].n >= f.n));
  const secs = r.sections("city", { id: "08111000", name: "Stuttgart" }, { tab: "work", look: "civ" });
  assert.equal(secs[0].title, "Größte Pendlerströme hierher");
  assert.deepEqual([secs[0].items.length, secs[0].items[0].share, secs[0].items[0].value], [6, 1, "13.219"]);
  assert.match(r.sections("city", { id: "0", name: "X" })[0].items[0].text, /^Kein Pendlerstrom von oder nach X/);
  assert.match(r.quote("verkehr"), /13\.219 Menschen von Esslingen am Neckar nach Stuttgart/);
  assert.equal(r.facts("verkehr").length, 3);
  assert.deepEqual(r.ticker()[0], { label: "Transit", name: "Esslingen am Neckar → Stuttgart", text: "13.219 Pendler/Tag" });
  assert.equal((await withReal(oepnv)).quote("verkehr"), null);
});

test("verkehr und oepnv: Wege, Bahnhöfe, Flughafen, Liniennetz", async () => {
  const r = await withReal(verkehr), [l] = r.layers(), inf = real("infrastructure");
  assert.equal(l.ways.length, inf.roads.length + inf.rail.length);
  assert.deepEqual([...new Set(l.ways.map(w => w.kind))].sort(), ["branch", "motorway", "primary", "rail", "secondary", "tram"]);
  assert.deepEqual(l.sites.map(s => [s.name, s.sprite]), [["Flughafen Stuttgart", "airport"], ["Hafen Stuttgart", "port"], ["Hafen Plochingen", "port"]]);
  assert.ok(l.sites.every(s => ART[s.sprite]));
  assert.equal(r.sections("city", { id: "08111000" }, { tab: "work" })[0].title, "Bahnhöfe");
  assert.deepEqual(r.facts("verkehr").map(f => f.text), [`${inf.stations.length} Bahnhöfe und Haltepunkte auf der Karte.`]);
  const [t] = (await withReal(oepnv)).layers();
  assert.equal(t.hint, "VVS-Liniennetz, 25 Linien");
  assert.ok(t.net.stops.every(s => t.net.modes[s.mode]));
});

test("layers: Voreinstellung je Look, eigene Wahl gilt in beiden", async () => {
  const store = createStore({ look: "civ", layers: {} });
  const reg = await installPlugins([plugin("a", api => {
    api.layer({ id: "a", label: "A", on: { civ: true, scifi: false }, sites: [{ name: "S" }], ways: [{ kind: "tram" }, { kind: "rail" }], coveredBy: { tram: "b" } });
    api.layer({ id: "b", label: "B", on: true, net: { stops: [{ name: "H" }] } });
  })], {});
  const L = createLayers(store, reg, { wonders: {} });
  assert.deepEqual([L.isOn("a", "civ"), L.isOn("a", "scifi"), L.isOn("gibtsnicht")], [true, false, false]);
  L.show("a"); assert.deepEqual(store.get().layers, {}, "schon sichtbar, keine eigene Wahl");
  assert.deepEqual(L.ways(L.get("a"), "civ").map(w => w.kind), ["rail"]);
  L.toggle("b"); assert.deepEqual([L.isOn("b", "civ"), L.isOn("b", "scifi")], [false, false]);
  assert.equal(L.ways(L.get("a"), "civ").length, 2);
  L.set("a", true); assert.equal(L.isOn("a", "scifi"), true);
  assert.deepEqual([L.list("civ").map(l => l.id), L.list("scifi").map(l => l.id)], [["wonders", "a", "b"], ["wonders", "names", "a", "b"]]);
  const site = L.get("a").sites[0];
  assert.deepEqual(L.selOf("site", site), { kind: "site", id: "a:0" });
  assert.equal(L.find({ kind: "site", id: "a:0" }).obj, site);
  assert.deepEqual([L.find({ kind: "stop", id: "a:0" }), L.find(null)], [null, null]);
});

test("Suche: eine Liste für beide Looks, keine doppelten Bahnhöfe, jeder Treffer hat ein Ziel", async () => {
  const reg = await installPlugins(FEATURES, { load: async n => real(n) }), [cities, kreise, region, wonders] = ["cities", "kreise", "region", "wonders"].map(real);
  assert.equal(reg.installed.length, FEATURES.length);
  const L = createLayers(createStore({ look: "civ", layers: {} }), reg, { wonders });
  const pool = searchPool({ cities, kreise, region, wonders }, L), hits = q => search(pool, q, 9);
  assert.ok(pool.every(p => p.label && (p.sel || p.at) && (!p.layer || L.get(p.layer))));
  assert.deepEqual(hits("Filderstadt").filter(h => h.label === "Filderstadt").map(h => h.type), ["city", "stop"]);
  assert.equal(hits("Esslingen am Neckar")[0].type, "city");
  assert.equal(hits("Hafen Plochingen")[0].type, "site");
});
