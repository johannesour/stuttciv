// Zentraler Zustand der Oberfläche. Ein einziges Objekt, nur über set() geändert.
// Abonnenten erfahren, welche Schlüssel sich geändert haben, und bekommen meta durchgereicht
// (z. B. { source: "url" } oder { fly: false }), damit sie wissen, woher eine Änderung kommt.
//
// Zustand:
//   look    "civ" | "scifi"
//   lens    Linsen-ID oder null (Gelände)
//   sel     null | { kind: "city" | "kreis" | "wonder" | "region" | "site" | "stop", id }
//   layers  { [ebenenId]: boolean }   nur selbst geschaltete Ebenen, sonst gilt die Voreinstellung (core/layers.js)

export const sameSel = (a, b) => a === b || (!!a && !!b && a.kind === b.kind && a.id === b.id);

const same = (k, a, b) => {
  if (k === "sel") return sameSel(a, b);
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ka = Object.keys(a), kb = Object.keys(b);
    return ka.length === kb.length && ka.every(x => a[x] === b[x]);
  }
  return a === b;
};

// Auch die Werte einfrieren: eine direkte Änderung wie state.layers.x = true liefe an den Abonnenten vorbei und wirft so
const lock = v => v && typeof v === "object" ? Object.freeze(v) : v;
const lockAll = o => Object.freeze(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, lock(v)])));

export function createStore(initial = {}) {
  let state = lockAll(initial);
  const subs = new Set();
  let depth = 0;
  return {
    get: () => state,
    // Gibt die geänderten Schlüssel zurück (leer, wenn nichts passiert ist)
    set(patch, meta = {}) {
      const changed = Object.keys(patch).filter(k => !same(k, state[k], patch[k]));
      if (!changed.length) return changed;
      const prev = state;
      state = lockAll({ ...state, ...Object.fromEntries(changed.map(k => [k, patch[k]])) });
      if (++depth > 20) { depth = 0; throw new Error("store: Endlosschleife zwischen Abonnenten"); }
      try { for (const fn of [...subs]) fn(state, { prev, changed: new Set(changed), meta }); }
      finally { depth--; }
      return changed;
    },
    subscribe(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
}
