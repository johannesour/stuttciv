"""Erzeugt aus tools/caption.tpl.html je Szene eine eigene Einblendung (eindeutige IDs je Szene)."""
import json, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
TPL = (ROOT / "tools/caption.tpl.html").read_text()
CAPS = {
  "terrain": ("Gelände", "Jedes Hex aus echten Daten", "Höhenmodell und Landbedeckung malen die Karte", "Copernicus DEM GLO-30 · ESA WorldCover 2021"),
  "cities": ("Städte", "Stuttgart", "612.663 Einwohner · eine von 179 Gemeinden", "Gemeindeverzeichnis GV-ISys, Stand 31.12.2024"),
  "lenses": ("Linsen", "55 Linsen", "Färbe die Karte nach Dichte, Miete, Weinbau, Wahl …", "GV-ISys 2024 · Zensus 2022 · OpenStreetMap"),
  "town": ("Gemeinden", "Ludwigsburg", "Jede Gemeinde mit Steckbrief: Jobs, Pendler, Wahl, Land", "Statistisches Landesamt BW · Bundesagentur für Arbeit · Bundeswahlleiterin"),
  "commuters": ("Pendler", "114 Pendlerströme", "Nr. 1: Esslingen → Stuttgart, 13.219 Pendler", "Pendlerrechnung der Länder, Erwerbstätige 2024"),
  "scifi": ("Taste T", "Derselbe Datensatz als Sci-Fi", "Ein Tastendruck: Holo-Leitstand", "Gleiche Daten, zweiter Look"),
}
SCIFI = {"accent": "#3ef0ff", "headfont": "Chakra Petch"}
for key, (eb, head, sub, src) in CAPS.items():
    s = TPL.replace("cap-", f"{key}-").replace('data-composition-id="caption"', f'data-composition-id="cap-{key}"').replace('__timelines["caption"]', f'__timelines["cap-{key}"]')
    vals = {"eyebrow": eb, "head": head, "sub": sub, "src": src, **(SCIFI if key == "scifi" else {})}
    var = json.loads(s.split("data-composition-variables='")[1].split("'>")[0])
    for v in var:
        if v["id"] in vals: v["default"] = vals[v["id"]]
    pre, rest = s.split("data-composition-variables='", 1)
    s = pre + "data-composition-variables='" + json.dumps(var, ensure_ascii=False) + "'>" + rest.split("'>", 1)[1]
    defaults = {"Gelände": eb, "Jedes Hex aus echten Daten": head, "Höhenmodell und Landbedeckung malen die Karte": sub, "Copernicus DEM GLO-30 · ESA WorldCover 2021": src}
    body_start = s.index("<div id=\"" + f"{key}-scrim")
    head_part, body = s[:body_start], s[body_start:]
    for a, b in defaults.items(): body = body.replace(">" + a + "<", ">" + b + "<")
    if key == "scifi":  # links liegt das Scan-Panel des Sci-Fi-Looks
        head_part = head_part.replace("left: 112px; bottom: 96px;", "left: 640px; bottom: 96px;").replace("#scifi-scrim { position: absolute; left: 0;", "#scifi-scrim { position: absolute; left: 260px;").replace("font: 800 88px/1.02 var(--headfont)", "font: 800 72px/1.05 var(--headfont)")
    (ROOT / f"compositions/cap-{key}.html").write_text(head_part + body)
    print("cap-" + key)
