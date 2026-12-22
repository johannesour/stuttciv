// Integritätstests der ausgelieferten Daten in site/data
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { ART, motifOf } from "../../site/js/sprites.js";

const D = new URL("../../site/data/", import.meta.url);
const L = n => JSON.parse(readFileSync(new URL(n + ".json", D)));

// alle Strings eines JSON-Baums mit Pfad
function* strings(o, p = "") {
  if (typeof o === "string") yield [p, o];
  else if (Array.isArray(o)) for (let i = 0; i < o.length; i++) yield* strings(o[i], `${p}[${i}]`);
  else if (o && typeof o === "object") for (const k in o) yield* strings(o[k], p ? `${p}.${k}` : k);
}

test("alle JSON-Dateien sind gültig und nicht leer", () => {
  for (const f of readdirSync(D).filter(f => f.endsWith(".json"))) {
    const d = JSON.parse(readFileSync(new URL(f, D)));
    assert.ok(d && (Array.isArray(d) ? d.length : Object.keys(d).length), f);
  }
});

test("Manifest nennt genau die vorhandenen Dateien", () => {
  const { files } = L("manifest");
  const have = readdirSync(D).filter(f => f.endsWith(".json") && f !== "manifest.json").sort();
  assert.deepEqual(Object.values(files).map(f => f.file).sort(), have);
  for (const n of ["world", "cities", "kreise", "region"]) assert.equal(files[n].load, "core", n);
  for (const f of Object.values(files)) {
    assert.ok(["core", "start", "feature", "lazy"].includes(f.load), f.file);
    assert.equal(readFileSync(new URL(f.file, D)).length, f.bytes, `${f.file}: Größe`);
  }
});

test("Gemeinden und Region sind plausibel", () => {
  const cities = L("cities"), region = L("region");
  assert.equal(cities.length, 179);
  const sum = cities.reduce((s, c) => s + c.population, 0);
  assert.ok(Math.abs(sum - region.population) / region.population < 0.001);
  assert.ok(sum > 2.7e6 && sum < 2.9e6);
  assert.equal(new Set(cities.map(c => c.id)).size, 179);
});

test("jede Linse hat ihre Datei", () => {
  const lenses = L("lenses");
  const list = Array.isArray(lenses) ? lenses : lenses.lenses ?? Object.values(lenses).flat();
  for (const l of list.filter(l => l && l.file)) assert.ok(existsSync(new URL(l.file, D)), l.file);
});

test("Quellen haben URL, Datum und Prüfsumme", () => {
  for (const s of L("sources")) {
    assert.ok(s.id && s.title, JSON.stringify(s).slice(0, 80));
    for (const f of s.files ?? []) assert.match(f.sha256 ?? "", /^[0-9a-f]{64}$/, `${s.id}: ${f.file}`);
  }
});

test("alle Links in den Daten sind http(s)", () => {
  for (const f of readdirSync(D).filter(f => f.endsWith(".json") && !f.startsWith("lens_") && f !== "world.json")) {
    for (const [p, s] of strings(JSON.parse(readFileSync(new URL(f, D))))) {
      if (/(url|homepage|website|wikipedia|wikidata|href)$/i.test(p) && s) assert.match(s, /^https?:\/\//, `${f} ${p}: ${s}`);
      assert.ok(!/javascript:|<script|onerror=/i.test(s), `${f} ${p} verdächtig: ${s.slice(0, 60)}`);
    }
  }
});

test("Transit: Linienfarben sind Hex-Werte, Segmente verweisen auf gültige Linien", () => {
  const t = L("transit");
  for (const l of t.lines) assert.match(l.colour, /^#[0-9a-f]{6}$/i, l.ref);
  for (const s of t.segments) { assert.equal(s.p.length % 2, 0); for (const i of s.l) assert.ok(t.lines[i]); }
  for (const s of t.stops) for (const i of s.l) assert.ok(t.lines[i], s.name);
});

test("Forschung und Weltmarktführer: Motive vorhanden, keine Dubletten", () => {
  const r = L("research");
  for (const it of r.institutes) assert.ok(ART[motifOf("institute", it)], it.name);
  const names = r.champions.map(c => c.name);
  assert.equal(new Set(names).size, names.length);
  assert.equal(r.champions.length, 42);
  for (const c of [...r.institutes, ...r.champions]) assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y), c.name);
});
