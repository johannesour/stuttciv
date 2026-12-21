// Teilbarer Zustand im URL-Hash:  #<auswahl>&linse=<id>
//   auswahl: ludwigsburg | kreis-lb | wunder-<name> | region   (wie bisher, alte Links bleiben gültig)
//   linse:   ID aus lenses.json; das alte Format #linse-<id> wird weiter gelesen
// Auswahl- und Linsenwechsel legen einen Verlaufseintrag an (Zurück macht sie rückgängig).
// Kamera und Ebenen stehen bewusst nicht in der URL.

export function parseHash(hash) {
  const out = { sel: null, lens: null };
  let raw = String(hash || "").replace(/^#/, "");
  try { raw = decodeURIComponent(raw); } catch { /* kaputte Kodierung: roh weiterlesen */ }
  for (const part of raw.split("&")) {
    if (!part) continue;
    const eq = part.indexOf("=");
    if (eq > 0) { if (part.slice(0, eq) === "linse") out.lens = part.slice(eq + 1) || null; }
    else if (part.startsWith("linse-")) out.lens = part.slice(6) || null;
    else if (!out.sel) out.sel = part;
  }
  return out;
}

export function formatHash({ sel, lens }) {
  const parts = [];
  if (sel) parts.push(encodeURIComponent(sel));
  if (lens) parts.push("linse=" + encodeURIComponent(lens));
  return parts.length ? "#" + parts.join("&") : "";
}

// Verbindet Store und Adresszeile.
//   codec.encode(sel) → Token oder null,  codec.decode(token) → sel oder null
export function bindUrl(store, codec, win = globalThis) {
  const { history, location } = win;
  const read = () => {
    const p = parseHash(location.hash);
    return { sel: p.sel ? codec.decode(p.sel) : null, lens: p.lens };
  };
  const write = (s, mode) => {
    const h = formatHash({ sel: s.sel ? codec.encode(s.sel) : null, lens: s.lens });
    if (h === location.hash || (!h && !location.hash)) return;
    const url = h || location.pathname + location.search;
    if (mode === "push") history.pushState(null, "", url); else history.replaceState(null, "", url);
  };
  const unsub = store.subscribe((s, { changed, meta }) => {
    if (!changed.has("sel") && !changed.has("lens")) return;
    if (meta.source === "url") return;
    write(s, meta.history === "replace" ? "replace" : "push");
  });
  const fromUrl = initial => {
    store.set(read(), { source: "url", initial });
    write(store.get(), "replace");   // unbekannte Teile aus der Adresse entfernen
  };
  const onNav = () => fromUrl(false);
  win.addEventListener("hashchange", onNav);
  win.addEventListener("popstate", onNav);
  return {
    applyCurrent: () => fromUrl(true),
    dispose() { unsub(); win.removeEventListener("hashchange", onNav); win.removeEventListener("popstate", onNav); },
  };
}
