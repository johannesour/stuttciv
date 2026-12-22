// Unit-Tests für den zentralen Zustand und die URL-Kodierung (ohne Browser)
import { test } from "node:test";
import assert from "node:assert/strict";
import { createStore, sameSel } from "../../site/js/core/store.js";
import { parseHash, formatHash, bindUrl } from "../../site/js/core/urlstate.js";

test("store meldet nur echte Änderungen, mit Schlüsseln und meta", () => {
  const s = createStore({ look: "civ", lens: null, sel: null, layers: { a: true } });
  const seen = [];
  s.subscribe((st, ev) => seen.push([[...ev.changed].join(","), ev.meta.source ?? ""]));
  assert.deepEqual(s.set({ lens: null }), []);
  assert.deepEqual(s.set({ sel: { kind: "city", id: "1" } }), ["sel"]);
  assert.deepEqual(s.set({ sel: { kind: "city", id: "1" } }), [], "gleiche Auswahl, neues Objekt");
  assert.deepEqual(s.set({ layers: { a: true } }), [], "Ebenen flach verglichen");
  assert.throws(() => { s.get().layers.a = false; }, TypeError, "nur über set() änderbar");
  s.set({ lens: "dichte", look: "scifi" }, { source: "url" });
  assert.deepEqual(seen, [["sel", ""], ["lens,look", "url"]]);
  assert.equal(s.get().lens, "dichte");
  assert.throws(() => { s.get().lens = "x"; }, "Zustand ist eingefroren");
});

test("store erlaubt Änderungen aus Abonnenten, bricht Endlosschleifen ab", () => {
  const s = createStore({ n: 0 });
  s.subscribe(st => { if (st.n < 3) s.set({ n: st.n + 1 }); });
  s.set({ n: 1 });
  assert.equal(s.get().n, 3);
  const t = createStore({ n: 0 });
  t.subscribe(st => t.set({ n: st.n + 1 }));
  assert.throws(() => t.set({ n: 1 }), /Endlosschleife/);
});

test("sameSel vergleicht Art und ID", () => {
  assert.ok(sameSel(null, null));
  assert.ok(sameSel({ kind: "kreis", id: 0 }, { kind: "kreis", id: 0 }));
  assert.ok(!sameSel({ kind: "kreis", id: 0 }, { kind: "city", id: 0 }));
  assert.ok(!sameSel(null, { kind: "region", id: null }));
});

test("parseHash liest neue und alte Links", () => {
  assert.deepEqual(parseHash("#ludwigsburg"), { sel: "ludwigsburg", lens: null });
  assert.deepEqual(parseHash("#ludwigsburg&linse=dichte"), { sel: "ludwigsburg", lens: "dichte" });
  assert.deepEqual(parseHash("#linse=dichte"), { sel: null, lens: "dichte" });
  assert.deepEqual(parseHash("#linse-dichte"), { sel: null, lens: "dichte" }, "altes Format");
  assert.deepEqual(parseHash("#kreis-lb&foo=1"), { sel: "kreis-lb", lens: null });
  assert.deepEqual(parseHash(""), { sel: null, lens: null });
  assert.deepEqual(parseHash("#%E0%A4%A"), { sel: "%E0%A4%A", lens: null }, "kaputte Kodierung wirft nicht");
});

test("formatHash ist die Umkehrung von parseHash", () => {
  for (const o of [{ sel: "region", lens: null }, { sel: null, lens: "miete" }, { sel: "wunder-fernsehturm", lens: "alter" }, { sel: null, lens: null }])
    assert.deepEqual(parseHash(formatHash(o)), o);
  assert.equal(formatHash({ sel: null, lens: null }), "");
});

// Minimales Fenster für bindUrl
function fakeWin(hash = "") {
  const ev = {}, log = [];
  const location = { hash, pathname: "/", search: "" };
  const set = (kind, url) => { log.push([kind, url]); location.hash = url.startsWith("#") ? url : ""; };
  return {
    location, log,
    history: { pushState: (_, __, u) => set("push", u), replaceState: (_, __, u) => set("replace", u) },
    addEventListener: (n, f) => { ev[n] = f; }, removeEventListener: n => { delete ev[n]; },
    navigate(h) { location.hash = h; ev.hashchange?.(); },
  };
}
const codec = {
  encode: sel => sel.kind === "city" ? sel.id : sel.kind === "region" ? "region" : null,
  decode: t => t === "region" ? { kind: "region", id: null } : ["stuttgart", "ludwigsburg"].includes(t) ? { kind: "city", id: t } : null,
};

test("bindUrl: Startadresse füllt den Store, unbekannte Teile verschwinden", () => {
  const w = fakeWin("#nirgendwo&linse=dichte");
  const s = createStore({ sel: null, lens: null });
  bindUrl(s, codec, w).applyCurrent();
  assert.deepEqual(s.get(), { sel: null, lens: "dichte" });
  assert.deepEqual(w.log, [["replace", "#linse=dichte"]]);
});

test("bindUrl: Auswahl legt Verlaufseintrag an, Navigation wirkt zurück", () => {
  const w = fakeWin("");
  const s = createStore({ sel: null, lens: null, look: "civ" });
  bindUrl(s, codec, w).applyCurrent();
  assert.deepEqual(w.log, [], "leere Adresse bleibt leer");
  s.set({ sel: { kind: "city", id: "stuttgart" } });
  s.set({ lens: "miete" }, { history: "replace" });
  s.set({ look: "scifi" });
  assert.deepEqual(w.log, [["push", "#stuttgart"], ["replace", "#stuttgart&linse=miete"]], "Look ändert die Adresse nicht");
  w.navigate("#ludwigsburg");
  assert.deepEqual(s.get().sel, { kind: "city", id: "ludwigsburg" });
  assert.equal(s.get().lens, null);
  s.set({ sel: null });
  assert.deepEqual(w.log.at(-1), ["push", "/"]);
});
