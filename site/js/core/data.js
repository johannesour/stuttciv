// Lädt die Dateien aus data/manifest.json (erzeugt von pipeline/build_manifest.py).
// load je Datei: core (Pflicht), start (beim Start, darf fehlen), feature (lädt die Erweiterung), lazy (bei Bedarf).

export function createData(manifest, fetchFn = (...a) => globalThis.fetch(...a)) {
  const files = manifest?.files ?? {}, cache = new Map();

  // Wirft bei Fehlern. Parallele und spätere Aufrufe teilen sich den Abruf, nach einem Fehler ist ein neuer Versuch möglich.
  function load(name) {
    if (!Object.hasOwn(files, name)) return Promise.reject(new Error(`${name}: nicht im Manifest`));
    if (!cache.has(name)) {
      const p = Promise.resolve(fetchFn(`data/${files[name].file}`))
        .then(r => { if (!r.ok) throw new Error(`${files[name].file}: ${r.status}`); return r.json(); });
      p.catch(() => cache.delete(name));
      cache.set(name, p);
    }
    return cache.get(name);
  }

  // Alle Dateien einer Gruppe als { name: Inhalt }. Fehlende sind null, außer bei core: dort bricht der Start ab.
  async function group(kind) {
    const names = Object.keys(files).filter(n => files[n].load === kind);
    const get = kind === "core" ? load : n => load(n).catch(e => { console.warn(`Daten fehlen: ${e.message}`); return null; });
    return Object.fromEntries(await Promise.all(names.map(async n => [n, await get(n)])));
  }

  return { load, group };
}

export async function openData(fetchFn = (...a) => globalThis.fetch(...a)) {
  const r = await fetchFn("data/manifest.json");
  if (!r.ok) throw new Error(`manifest.json: ${r.status}`);
  return createData(await r.json(), fetchFn);
}
