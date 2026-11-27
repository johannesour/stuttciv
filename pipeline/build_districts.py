"""Bezirke für die Stadtansicht → site/data/districts.json

Jedes Hex einer Gemeinde bekommt genau einen Bezirkstyp. Sonderbezirke (Wunder, Bahnhof, Kraftwerk …)
gehen vor; sonst entscheidet die Landbedeckung. Alle Regeln stehen im Katalog und werden in der Oberfläche angezeigt.
"""
import json
from collections import Counter

import numpy as np

import hexgrid as H
from common import OUT, write_json

w = json.loads((OUT / "world.json").read_text())
cities = json.loads((OUT / "cities.json").read_text())
wonders = json.loads((OUT / "wonders.json").read_text())["wonders"]
res = json.loads((OUT / "resources.json").read_text())["items"]
inf = json.loads((OUT / "infrastructure.json").read_text())
mil = json.loads((OUT / "military.json").read_text())["sites"]
sup = json.loads((OUT / "startups.json").read_text())["items"] if (OUT / "startups.json").exists() else []
P = {k: np.array(v) for k, v in w["pct"].items()}
feat, rel, elev = np.array(w["feat"]), np.array(w["rel"]), np.array(w["elev"])

CATALOG = [
    ("center", "Ortskern", "#e8b923", "Das Hex mit der Ortsmitte (Rathaus-Lage laut VG250)."),
    ("campus", "Campus", "#5aa9e6", "Hochschule oder Forschungsinstitut aus der Wunder-Liste liegt im Hex."),
    ("hq", "Konzernsitz", "#e08a3c", "Zentrale eines Großunternehmens aus der Wunder-Liste liegt im Hex."),
    ("culture", "Kulturbezirk", "#b07ce8", "Bauwerk, Museum oder Theater aus der Wunder-Liste liegt im Hex."),
    ("leisure", "Freizeit", "#8cc152", "Zoo, Park, Stadion, Bad oder Messe aus der Wunder-Liste liegt im Hex."),
    ("airport", "Flughafen", "#efe6cf", "Flughafengelände."),
    ("port", "Hafen", "#5aa9e6", "Neckarhafen."),
    ("station", "Bahnhof", "#d8ccb0", "Bahnhof mit Fern- oder S-Bahn-Halt im Hex."),
    ("power", "Kraftwerk", "#e08a3c", "Heizkraftwerk ab 20 MW im Hex."),
    ("garrison", "Kaserne", "#8a9a6a", "Militärfläche ab 8 ha im Hex."),
    ("works", "Werkbezirk", "#e08a3c", "Gewerbefläche in einer Gemeinde mit Industrieschwerpunkt (Anteil Produzierendes Gewerbe an den Jobs mindestens 1,2-mal so hoch wie in der Region)."),
    ("logistics", "Handel & Logistik", "#5aa9e6", "Gewerbefläche in einer Gemeinde mit Schwerpunkt Handel, Verkehr, Gastgewerbe (Standortquotient ≥ 1,2)."),
    ("office", "Büroviertel", "#b07ce8", "Dicht bebautes Hex in einer Gemeinde mit Dienstleistungsschwerpunkt (Standortquotient ≥ 1,2)."),
    ("startup", "Gründerort", "#8cc152", "Coworking-Space, Gründer- oder Technologiezentrum laut OSM im Hex."),
    ("industry", "Gewerbe", "#9aa0a6", "Mindestens 35 % Industrie- und Gewerbefläche (OSM)."),
    ("quarry", "Steinbruch", "#b8b1a2", "Mindestens 25 % Steinbruch (OSM)."),
    ("urban", "Stadtviertel", "#c8b8a0", "Mindestens 45 % bebaut (WorldCover)."),
    ("suburb", "Wohngebiet", "#d9c3a0", "20 bis 45 % bebaut."),
    ("vineyard", "Weinberg", "#9b4f8f", "Mindestens 15 % Rebfläche."),
    ("orchard", "Streuobst", "#8cc152", "Mindestens 18 % Obstwiesen."),
    ("forest", "Wald", "#3e6e36", "Mindestens 50 % Wald."),
    ("farm", "Acker", "#c4b060", "Überwiegend Ackerland."),
    ("meadow", "Wiese", "#76984a", "Überwiegend Grünland."),
    ("water", "Gewässer", "#3b7a9c", "Überwiegend Wasser."),
]
cat_ids = [c[0] for c in CATALOG]


def site_cells(items, pred=lambda x: True):
    out = {}
    for it in items:
        if pred(it):
            c = int(H.px_to_cell(it["x"], it["y"]))
            if c >= 0:
                out.setdefault(c, []).append(it)
    return out


wc = site_cells(wonders)
st = site_cells(inf["stations"], lambda s: s["kind"] in ("fern", "s"))
pw = site_cells(res, lambda r: r["type"] == "thermal" and (r["value"] or 0) >= 20)
ml = site_cells(mil)
ap = site_cells(inf["airports"])
pt = site_cells(inf["ports"])
sp = site_cells(sup)


def land_type(i):
    if w["base"][i] == 0:
        return "water"
    if feat[i] == 5:
        return "quarry"
    if feat[i] == 4:
        return "industry"
    b = P["built"][i]
    if b >= 45:
        return "urban"
    if feat[i] == 2:
        return "vineyard"
    if b >= 20:
        return "suburb"
    if feat[i] == 3:
        return "orchard"
    if feat[i] == 1:
        return "forest"
    return "farm" if P["crop"][i] >= P["grass"][i] else "meadow"


out = {}
for c in cities:
    cells = c["cells"]
    d = {}
    for i in cells:
        typ, label = land_type(i), None
        if i in ap:
            typ, label = "airport", ap[i][0]["name"]
        elif i in pt:
            typ, label = "port", pt[i][0]["name"]
        elif i in wc:
            wn = sorted(wc[i], key=lambda x: ["science", "company", "landmark", "museum", "leisure", "natural"].index(x["kind"]))[0]
            typ = {"science": "campus", "company": "hq", "landmark": "culture", "museum": "culture", "leisure": "leisure", "natural": "leisure"}[wn["kind"]]
            label = wn["short"]
        elif i in pw:
            typ, label = "power", pw[i][0]["name"]
        elif i in st:
            typ, label = "station", st[i][0]["name"]
        elif i in ml:
            typ, label = "garrison", ml[i][0]["name"]
        elif i in sp:
            typ, label = "startup", sp[i][0]["name"]
        elif typ == "industry" and max(c.get("lq_prod", 0), c.get("lq_trade", 0)) >= 1.2:
            typ = "works" if c.get("lq_prod", 0) >= c.get("lq_trade", 0) else "logistics"
        elif typ == "urban" and c.get("lq_serv", 0) >= 1.2:
            typ = "office"
        d[i] = (typ, label)
    if c["cell"] in d and d[c["cell"]][0] not in ("airport", "campus", "hq", "culture", "leisure", "port"):
        d[c["cell"]] = ("center", c["name"])
    counts = Counter(t for t, _ in d.values())
    out[c["id"]] = {"cells": [[i, cat_ids.index(t), l] for i, (t, l) in d.items()],
                    "mix": {t: n for t, n in counts.most_common()}}

write_json("districts.json", {
    "catalog": [{"id": i, "name": n, "color": col, "rule": r} for i, n, col, r in CATALOG],
    "note": "Bezirke beschreiben, was auf dem jeweiligen Hex tatsächlich liegt. Sonderbezirke gehen vor Landbedeckung.",
    "cities": out})
print(f"  Bezirke für {len(out)} Gemeinden")
