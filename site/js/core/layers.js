// Die Ebenen beider Looks an einer Stelle: Wunder und Ortsnamen aus dem Kern, alles andere aus den Erweiterungen.
// Der Store merkt sich unter layers nur, was jemand selbst geschaltet hat. Ohne eigene Wahl gilt die Voreinstellung
// des jeweiligen Looks, eine eigene Wahl gilt in beiden.

const WONDERS = { id: "wonders", label: { civ: "Wunder", scifi: "Wunder" }, icon: "star", hint: "Bauwerke, Museen, Natur", on: { civ: true, scifi: true } };
const NAMES = { id: "names", looks: ["scifi"], label: { scifi: "Kolonie-Kennungen" }, hint: "Namen", on: { scifi: true } };

export function createLayers(store, registry, { wonders } = {}) {
  const ext = registry?.layers() ?? [], all = [...(wonders ? [WONDERS] : []), NAMES, ...ext], byId = new Map(all.map(l => [l.id, l]));
  // Adressen für Orte und Haltestellen: „<ebene>:<nummer>“
  const objects = new Map(), ids = new Map();
  const add = (kind, layer, list) => list.forEach((obj, i) => { const id = `${layer.id}:${i}`; objects.set(`${kind}/${id}`, { kind, id, layer, obj }); ids.set(obj, id); });
  for (const l of ext) { add("site", l, l.sites); add("stop", l, l.net?.stops ?? []); }

  const isOn = (id, look = store.get().look) => { const l = byId.get(id); return !!l && (store.get().layers[id] ?? !!l.on[look]); };
  const set = (id, on) => store.set({ layers: { ...store.get().layers, [id]: on } });
  return {
    ext, get: id => byId.get(id),
    list: look => all.filter(l => !l.looks || l.looks.includes(look)),
    isOn, set,
    toggle: id => set(id, !isOn(id)),
    // Einschalten, ohne eine Voreinstellung unnötig zur eigenen Wahl zu machen
    show(id) { if (byId.has(id) && !isOn(id)) set(id, true); },
    // Wege, die nicht schon eine andere sichtbare Ebene zeigt
    ways: (l, look) => l.ways.filter(w => !(l.coveredBy[w.kind] && isOn(l.coveredBy[w.kind], look))),
    // Auswahl { kind: "site" | "stop", id } ⇄ Ort
    find: sel => objects.get(`${sel?.kind}/${sel?.id}`) ?? null,
    selOf: (kind, obj) => ids.has(obj) ? { kind, id: ids.get(obj) } : null,
  };
}
