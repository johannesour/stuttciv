"""Zieht die benötigten Objekte aus dem OSM-Extrakt und schreibt raw/osm_extract.pkl.

Kategorien: Flüsse, Wasserflächen, Weinberge, Straßen, Schienen, Bahnhöfe, Orte,
Flughafen, Militär, Steinbrüche, Kraftwerke, Sehenswürdigkeiten, Hochschulen, Gipfel, Quellen.
"""
import pickle
import sys

import osmium
from shapely import wkb
from shapely.geometry import box

from common import RAW

BBOX = box(8.62, 48.42, 10.12, 49.16)
SRC = RAW / "stuttgart-regbez-latest.osm.pbf"
fab = osmium.geom.WKBFactory()

out = {k: [] for k in [
    "river", "water", "vineyard", "road", "rail", "station", "place", "aerodrome", "military",
    "quarry", "power", "sight", "university", "peak", "spring", "industrial", "orchard", "port",
]}


def tags_of(o, keys=("name", "ref", "wikidata", "highway", "railway", "usage", "service", "place", "population",
                     "tourism", "historic", "amenity", "man_made", "power", "plant:source", "plant:output:electricity",
                     "ele", "natural", "waterway", "landuse", "aeroway", "iata", "military", "operator", "station",
                     "public_transport", "train", "light_rail", "subway", "network", "heritage", "leisure", "building")):
    t = o.tags
    return {k: t[k] for k in keys if k in t}


def add(cat, geom, o):
    if geom is None or geom.is_empty or not geom.intersects(BBOX):
        return
    out[cat].append({"id": f"{o.type_str()}{o.id}", "tags": tags_of(o), "geom": geom.intersection(BBOX)})


def classify(o):
    t = o.tags
    cats = []
    if o.is_way() and t.get("waterway") in ("river", "canal", "stream") and "name" in t:
        cats.append("river")
    if o.is_area() and (t.get("natural") == "water" or t.get("waterway") == "riverbank" or t.get("landuse") == "reservoir"):
        cats.append("water")
    if o.is_area() and t.get("landuse") == "vineyard":
        cats.append("vineyard")
    if o.is_area() and t.get("landuse") == "orchard":
        cats.append("orchard")
    if o.is_area() and t.get("landuse") == "industrial":
        cats.append("industrial")
    if o.is_way() and t.get("highway") in ("motorway", "trunk", "primary"):
        cats.append("road")
    if o.is_way() and t.get("railway") in ("rail", "light_rail", "subway") and t.get("service") is None:
        cats.append("rail")
    if o.is_node() and (t.get("railway") in ("station", "halt") or (t.get("public_transport") == "station" and "name" in t)):
        cats.append("station")
    if o.is_node() and t.get("place") in ("city", "town", "village", "suburb", "quarter", "hamlet") and "name" in t:
        cats.append("place")
    if t.get("aeroway") == "aerodrome" and (o.is_node() or o.is_area()):
        cats.append("aerodrome")
    if (o.is_area() or o.is_node()) and (t.get("landuse") == "military" or "military" in t):
        cats.append("military")
    if o.is_area() and t.get("landuse") == "quarry":
        cats.append("quarry")
    if (o.is_area() or o.is_node()) and t.get("power") == "plant":
        cats.append("power")
    if "wikidata" in t and (t.get("tourism") in ("museum", "attraction", "zoo", "theme_park", "gallery", "viewpoint")
                           or t.get("historic") in ("castle", "palace", "monastery", "ruins", "monument", "city_gate")
                           or t.get("man_made") == "tower" or t.get("amenity") in ("theatre", "concert_hall")
                           or t.get("leisure") in ("stadium", "park", "garden") or "heritage" in t):
        cats.append("sight")
    if t.get("amenity") in ("university", "college") and "name" in t:
        cats.append("university")
    if o.is_node() and t.get("natural") == "peak" and "name" in t:
        cats.append("peak")
    if o.is_node() and t.get("natural") == "spring" and "name" in t:
        cats.append("spring")
    if t.get("landuse") == "port" or t.get("industrial") == "port" or t.get("harbour") == "yes":
        cats.append("port")
    return cats


def geom_of(o):
    try:
        if o.is_node():
            return wkb.loads(fab.create_point(o), hex=True)
        if o.is_way():
            return wkb.loads(fab.create_linestring(o), hex=True)
        if o.is_area():
            return wkb.loads(fab.create_multipolygon(o), hex=True)
    except Exception:
        return None


keys = ["waterway", "natural", "landuse", "highway", "railway", "public_transport", "place", "aeroway", "military",
        "power", "wikidata", "amenity", "industrial", "harbour"]
fp = osmium.FileProcessor(str(SRC)).with_locations().with_areas().with_filter(osmium.filter.KeyFilter(*keys))
n = 0
for o in fp:
    n += 1
    if n % 2_000_000 == 0:
        print(f"  {n:,} Objekte", file=sys.stderr)
    if o.is_relation():
        continue
    cats = classify(o)
    if not cats:
        continue
    g = geom_of(o)
    for c in cats:
        add(c, g, o)

with open(RAW / "osm_extract.pkl", "wb") as f:
    pickle.dump(out, f)
print({k: len(v) for k, v in out.items()})
