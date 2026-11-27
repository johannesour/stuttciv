"""Gründerszene: Coworking-Spaces, Inkubatoren, Acceleratoren, Gründer- und Technologiezentren → site/data/startups.json

Quelle: OpenStreetMap (office=coworking, amenity=coworking_space sowie Namen mit Gründer-/Innovations-Begriffen)
und Hochschulen/Forschungsinstitute aus der Wunder-Liste als Gründungsquellen. Kreisweite Gründungsdynamik
(Betriebsgründungen) kommt aus der Regionaldatenbank (build_economy.py).
"""
import json
import re

import osmium
from pyproj import Transformer
from shapely import wkb

import hexgrid as H
from common import RAW, OUT, write_json

T = Transformer.from_crs(4326, 25832, always_xy=True)
world = json.loads((OUT / "world.json").read_text())
cities = json.loads((OUT / "cities.json").read_text())
OWNER, GEM = world["owner"], world["gem"]
fab = osmium.geom.WKBFactory()
NAME_RE = re.compile(r"Gründer|Startup|Start-up|Inkubator|Incubator|Accelerator|Akzelerator|Innovationszentrum|Innovationspark|"
                     r"Innovation Hub|Innovation Lab|Innovationslabor|Technologiezentrum|Technologiepark|TechnologieZentrum|"
                     r"Gründungszentrum|Impact Hub|Coworking|Co-Working|ARENA2036|Makerspace|Fablab|FabLab", re.I)
SKIP_RE = re.compile(r"Schule|Kita|Kindergarten|Kirche|Parkplatz|Haltestelle|Sporthalle|GmbH|AG\b|Abteilung|Institut für", re.I)

items = []
fp = osmium.FileProcessor(str(RAW / "stuttgart-regbez-latest.osm.pbf")).with_locations().with_areas() \
    .with_filter(osmium.filter.KeyFilter("office", "amenity", "name"))
for o in fp:
    if o.is_relation():
        continue
    t = o.tags
    name = t.get("name", "")
    kind = None
    if t.get("office") == "coworking" or t.get("amenity") == "coworking_space":
        kind = "coworking"
    elif name and re.search(r"Coworking|Co-Working", name, re.I) and not SKIP_RE.search(name):
        kind = "coworking"
    elif name and NAME_RE.search(name) and not SKIP_RE.search(name) and (t.get("office") or t.get("building") or t.get("amenity") in (None, "research_institute", "university", "college")):
        kind = "incubator" if re.search(r"Gründ|Startup|Start-up|Inkubator|Incubator|Accelerator|Akzelerator|ARENA2036|Impact Hub", name, re.I) else \
            "maker" if re.search(r"Makerspace|Fablab", name, re.I) else "innovation"
    if not kind:
        continue
    try:
        g = wkb.loads(fab.create_point(o) if o.is_node() else fab.create_multipolygon(o) if o.is_area() else fab.create_linestring(o), hex=True)
    except Exception:
        continue
    p = g.centroid
    e, n = T.transform(p.x, p.y)
    x, y = H.en_to_px(e, n)
    c = int(H.px_to_cell(x, y))
    if c < 0 or OWNER[c] < 0:
        continue
    items.append({"kind": kind, "name": name or "Coworking", "x": round(float(x), 1), "y": round(float(y), 1),
                  "city": cities[GEM[c]]["id"], "website": t.get("website") or t.get("contact:website"), "osm": f"{o.type_str()}{o.id}"})

# Dubletten (gleicher Name, nah beieinander) entfernen
seen, uniq = [], []
for it in items:
    if any(it["name"] == s["name"] and abs(it["x"] - s["x"]) < 8 and abs(it["y"] - s["y"]) < 8 for s in seen):
        continue
    seen.append(it)
    uniq.append(it)
write_json("startups.json", {
    "kinds": {"coworking": "Coworking-Space", "incubator": "Gründerzentrum / Inkubator / Accelerator", "innovation": "Innovations- oder Technologiezentrum", "maker": "Makerspace / FabLab"},
    "items": uniq, "sources": ["osm"],
    "note": "Orte der Gründerszene aus OpenStreetMap. Einzelne Startups sind nicht enthalten: Dafür gibt es keine offene, vollständige Quelle."})
from collections import Counter
print(f"  Gründerszene: {len(uniq)} Orte {Counter(i['kind'] for i in uniq)}")
for i in uniq[:25]:
    print("   ", i["kind"], "|", i["name"])
