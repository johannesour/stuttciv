"""Verzeichnis der ausgelieferten Daten → site/data/manifest.json

Das Frontend lädt nach dieser Liste statt nach fest eingebauten Namen. load sagt, wann:
- core:    Pflicht, ohne sie startet die Karte nicht
- start:   beim Start, fehlt eine Datei, bleibt nur ihre Funktion weg
- feature: lädt die Erweiterung in site/js/features/, die sie braucht
- lazy:    erst bei Bedarf (Hex-Linsen)
Neue Dateien ohne Eintrag hier gelten als start.
"""
from common import OUT, write_json

CORE = {"world", "cities", "kreise", "region"}
FEATURE = {"commuters", "infrastructure", "transit", "regionalplan", "military", "startups", "research", "resources"}


def when(name):
    return "core" if name in CORE else "feature" if name in FEATURE else "lazy" if name.startswith("lens_") else "start"


missing = [n for n in sorted(CORE) if not (OUT / f"{n}.json").exists()]
if missing:
    raise SystemExit(f"Pflichtdateien fehlen: {', '.join(missing)}")
files = {p.stem: {"file": p.name, "load": when(p.stem), "bytes": p.stat().st_size}
         for p in sorted(OUT.glob("*.json")) if p.name != "manifest.json"}
write_json("manifest.json", {"files": files})
print(f"  {len(files)} Dateien")
