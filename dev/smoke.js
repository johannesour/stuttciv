// Prüft alle Beiträge und Bausteine mit den echten Daten, ohne die Karte zu starten: http://127.0.0.1:8417/dev/smoke.html
// Neue Erweiterungen und Linsen sind automatisch dabei. Das Ergebnis steht auch in window.__smoke (für tests/e2e/smoke.spec.js).
import { openData } from "/js/core/data.js";
import { installPlugins } from "/js/core/plugins.js";
import { createStore } from "/js/core/store.js";
import { createLayers } from "/js/core/layers.js";
import { searchPool } from "/js/core/domain/places.js";
import { describePlace, describeCell } from "/js/core/domain/describe.js";
import { ensureValues } from "/js/core/domain/lens.js";
import { FEATURES } from "/js/features/index.js";
import { cityPanel, kreisPanel, regionPanel, wonderPanel } from "/js/panels.js";
import { modals } from "/js/modals.js";
import { SciFi } from "/js/scifi.js";
import { sprite, drawSprite, motifOf, ART } from "/js/sprites.js";
import { tooltipHtml } from "/js/ui/tooltip.js";
import { legendHtml } from "/js/ui/legend.js";
import { esc } from "/js/format.js";

const $ = id => document.getElementById(id), results = [], problems = [];
// Fehler, die Module selbst abfangen und nur melden, zählen hier auch
for (const kind of ["warn", "error"]) { const old = console[kind]; console[kind] = (...a) => { problems.push(a.map(String).join(" ")); old.apply(console, a); }; }

async function check(name, fn) {
  const before = problems.length;
  let note, ok = true;
  try { note = await fn(); } catch (e) { ok = false; note = e.message; }
  if (problems.length > before) { ok = false; note = problems.slice(before).join(" | "); }
  results.push({ name, ok, note });
  $("checks").insertAdjacentHTML("beforeend", `<li class="${ok ? "ok" : "bad"}">${esc(name)} <small>${esc(note ?? "")}</small></li>`);
}
const need = (cond, text) => { if (!cond) throw new Error(text); };
// Spuren fehlender Werte im fertigen Text
const LEAK = /undefined|\bNaN\b|\[object|\bnull\b|Infinity|\{city\}/;
const clean = (html, where) => {
  const d = document.createElement("template"); d.innerHTML = html;
  const text = d.content.textContent, m = text.match(LEAK);
  need(!m, `${where}: „${text.slice(Math.max(0, m?.index - 30), m?.index + 30)}“`);
  need(text.trim(), `${where}: leer`);
};

const data = await openData();
const [core, extra, registry] = await Promise.all([data.group("core"), data.group("start"), installPlugins(FEATURES, data)]);
const { cities, kreise, world, region } = core;
const model = Object.freeze({ ...core, ...extra, registry, byId: new Map(cities.map(c => [c.id, c])) });
const store = createStore({ look: "scifi", lens: null, sel: null, layers: {} }), layers = createLayers(store, registry, extra);
const places = [...model.wonders.wonders.map(obj => ({ kind: "wonder", obj })), ...layers.ext.flatMap(layer => [
  ...layer.sites.map(obj => ({ kind: "site", obj, layer })), ...(layer.net?.stops ?? []).map(obj => ({ kind: "stop", obj, layer }))])];

await check("Daten vollständig", () => {
  const gone = Object.keys(extra).filter(k => !extra[k]); need(!gone.length, `fehlt: ${gone}`); need(!problems.length, problems.join(" | "));
  return `${Object.keys({ ...core, ...extra }).length} Dateien beim Start`;
});
await check("Erweiterungen installiert", () => { need(registry.installed.length === FEATURES.length, `nur ${registry.installed}`); return registry.installed.join(", "); });
await check("Ebenen: Motive und Koordinaten", () => {
  for (const { kind, obj } of places) {
    need(Number.isFinite(obj.x) && Number.isFinite(obj.y), `${obj.name}: keine Koordinaten`);
    need(kind !== "site" || ART[obj.sprite], `${obj.name}: Motiv „${obj.sprite}“ fehlt`);
  }
  for (const l of layers.ext) for (const f of l.flows) need(model.byId.has(f.from) && model.byId.has(f.to), `${l.id}: Strom ohne Gemeinde`);
  return `${layers.ext.length} Ebenen, ${places.length} Orte`;
});
await check("Civ: Steckbriefe", () => {
  for (const c of cities) clean(cityPanel(model, c), c.name);
  kreise.forEach((k, i) => clean(kreisPanel(model, i), k.name));
  for (const w of model.wonders.wonders) clean(wonderPanel(model, w), w.name);
  clean(regionPanel(model), "Region");
  return `${cities.length} Gemeinden, ${kreise.length} Kreise, ${model.wonders.wonders.length} Wunder, Region`;
});
await check("Dialoge", () => {
  const all = { advisors: () => modals.advisors(model), help: () => modals.help(model), sources: () => modals.sources(model) };
  for (const k of ["pop", "food", "prod", "gold", "sci", "cul", "jobs"]) all[`Ertrag ${k}`] = () => modals.yieldReport(model, k);
  for (const [name, open] of Object.entries(all)) { open(); clean($("modal").innerHTML, name); modals.close(); }
  return Object.keys(all).join(", ");
});
await check("Tooltips", () => {
  for (const p of places) clean(tooltipHtml(describePlace(p, model)), p.obj.name);
  for (let i = 0; i < world.owner.length; i += 7) clean(tooltipHtml(describeCell(i, model)), `Hex ${i}`);
  return `${places.length} Orte, jedes siebte Hex`;
});
const lenses = model.lenses.lenses;
await check("Linsen und Legenden", async () => {
  need((await Promise.all(lenses.map(l => ensureValues(l)))).every(Boolean), "Werte nicht ladbar");
  for (const l of lenses) { clean(legendHtml(l, { source: model.sources.find(s => s.id === l.source) }), l.name); need(model.sources.some(s => s.id === l.source), `${l.name}: Quelle ${l.source} fehlt`); }
  return `${lenses.length} Linsen`;
});
await check("Suche: jeder Treffer hat ein Ziel", () => {
  const pool = searchPool(model, layers);
  for (const p of pool) { clean(`${esc(p.label)} ${esc(p.sub)}`, p.label); need(p.at || p.sel, `${p.label}: kein Ziel`); need(!["site", "stop"].includes(p.type) || layers.find(p.sel)?.obj === p.ref, `${p.label}: falsches Ziel`); }
  return `${pool.length} Einträge`;
});
await check("Sci-Fi: Dossiers über den Store", async () => {
  const sf = new SciFi($("scifi"), model, { store, layers, modals: {}, share() {}, toCiv() {} });
  await sf.show();
  const sels = [...cities.map(c => ({ kind: "city", id: c.id })), ...kreise.map((_, id) => ({ kind: "kreis", id })), { kind: "region", id: null },
    ...places.map(p => p.kind === "wonder" ? { kind: "wonder", id: p.obj.id } : layers.selOf(p.kind, p.obj))];
  for (const sel of sels) {
    store.set({ sel });
    const el = $("scifi").querySelector(".sf-dossier");
    need(!el.hidden, `${sel.kind} ${sel.id}: kein Dossier`); clean(el.innerHTML, `${sel.kind} ${sel.id}`);
  }
  clean($("scifi").querySelector(".ticker").innerHTML, "Laufband");
  store.set({ sel: null }); need($("scifi").querySelector(".sf-dossier").hidden, "Dossier bleibt offen");
  sf.hide();
  return `${sels.length} Dossiers`;
});

// ── Ansicht zum Durchsehen ───────────────────────────
for (const l of layers.ext.filter(l => l.sites.length)) {
  const kinds = [...new Map(l.sites.map(s => [s.sprite, s])).values()], card = document.createElement("div");
  card.className = "card"; card.innerHTML = `<b>${esc(l.label.civ)}</b><br>`;
  for (const look of ["civ", "scifi"]) {
    const c = document.createElement("canvas"); c.width = kinds.length * 64; c.height = 64; c.className = `as-${look}`;
    kinds.forEach((s, i) => drawSprite(c.getContext("2d"), sprite(motifOf("site", s), look, 44, s.color[look], s), i * 64 + 32, 54));
    card.append(c, document.createElement("br"));
  }
  $("layers").append(card);
}
$("legends").innerHTML = lenses.map(l => `<div class="legend">${legendHtml(l)}</div>`).join("");
const samples = [places.find(p => p.kind === "wonder"), places.find(p => p.kind === "stop"), ...layers.ext.filter(l => l.sites.length).map(layer => ({ kind: "site", obj: layer.sites[0], layer }))];
$("tips").innerHTML = samples.map(p => `<div id="tooltip">${tooltipHtml(describePlace(p, model))}</div>`).join("");

const bad = results.filter(r => !r.ok).length;
$("summary").textContent = bad ? `${bad} von ${results.length} Prüfungen fehlgeschlagen` : `Alle ${results.length} Prüfungen bestanden`;
$("summary").className = bad ? "bad" : "ok";
window.__smoke = { done: true, results };
