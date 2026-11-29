"""S-Bahn- und Stadtbahnnetz (VVS) aus den OSM-Routenrelationen → site/data/transit.json

Linien: route=train (S-Bahn) und route=light_rail (Stadtbahn „U“) mit network = VVS.
Segmente werden je Gleisabschnitt mit der Menge der darauf fahrenden Linien gespeichert, damit
die Karte parallele Linien nebeneinander zeichnen kann (wie auf einem Netzplan).
"""
import json
import re
from collections import defaultdict

import numpy as np
import osmium
from pyproj import Transformer
from shapely.geometry import LineString
from shapely.ops import linemerge

import hexgrid as H
from common import RAW, OUT, write_json

SRC = RAW / "stuttgart-regbez-latest.osm.pbf"
NETWORK = "Verkehrs- und Tarifverbund Stuttgart"
T = Transformer.from_crs(4326, 25832, always_xy=True)
world = json.loads((OUT / "world.json").read_text())
cities = json.loads((OUT / "cities.json").read_text())
GEM = np.array(world["gem"])


class Routes(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.lines = {}            # ref → {mode, colour, names, ways:set, stops:set}

    def relation(self, r):
        t = r.tags
        if t.get("type") != "route" or t.get("network") != NETWORK:
            return
        mode = {"train": "s", "light_rail": "u", "subway": "u"}.get(t.get("route"))
        ref = t.get("ref", "")
        if not mode or not re.fullmatch(r"[SU]\d+", ref):
            return
        ln = self.lines.setdefault(ref, {"mode": mode, "colour": t.get("colour"), "names": set(), "ways": set(), "stops": set()})
        ln["names"].add(t.get("name", ref))
        for m in r.members:
            if m.type == "w" and m.role in ("", "route", "forward", "backward"):
                ln["ways"].add(m.ref)
            elif m.type == "n" and m.role.startswith("stop"):
                ln["stops"].add(m.ref)


class Geoms(osmium.SimpleHandler):
    def __init__(self, ways, nodes):
        super().__init__()
        self.want_w, self.want_n = ways, nodes
        self.ways, self.nodes = {}, {}

    def way(self, w):
        if w.id in self.want_w:
            try:
                self.ways[w.id] = [(n.lon, n.lat) for n in w.nodes]
            except osmium.InvalidLocationError:
                pass

    def node(self, n):
        if n.id in self.want_n:
            self.nodes[n.id] = (n.location.lon, n.location.lat, n.tags.get("name"))


def proj(coords, tol=None):
    g = LineString(coords)
    if tol:
        g = g.simplify(tol)
    e, n = T.transform(*np.array(g.coords).T)
    x, y = H.en_to_px(e, n)
    return np.round(np.c_[x, y], 1).ravel().tolist()


def line_key(ref):
    return (ref[0], int(ref[1:]))


r = Routes()
r.apply_file(str(SRC))
refs = sorted(r.lines, key=line_key)
all_w = set().union(*(r.lines[k]["ways"] for k in refs))
all_n = set().union(*(r.lines[k]["stops"] for k in refs))
g = Geoms(all_w, all_n)
g.apply_file(str(SRC), locations=True)

# Gleisabschnitte nach Linienmenge gruppieren und zusammenfügen
by_way = defaultdict(set)
for i, ref in enumerate(refs):
    for w in r.lines[ref]["ways"]:
        by_way[w].add(i)
groups = defaultdict(list)
for w, ls in by_way.items():
    if w in g.ways and len(g.ways[w]) >= 2:
        groups[tuple(sorted(ls))].append(LineString(g.ways[w]))
segs = []
for ls, parts in groups.items():
    merged = linemerge(parts)
    for part in getattr(merged, "geoms", [merged]):
        p = proj(part.coords, 0.00012)
        if len(p) >= 4:
            segs.append({"l": list(ls), "p": p})

# Haltestellen: gleiche Namen zusammenfassen (Bahnsteige je Richtung)
stops = defaultdict(lambda: {"xs": [], "ys": [], "lines": set()})
for i, ref in enumerate(refs):
    for nid in r.lines[ref]["stops"]:
        if nid not in g.nodes:
            continue
        lon, lat, name = g.nodes[nid]
        if not name:
            continue
        e, n = T.transform(lon, lat)
        x, y = H.en_to_px(e, n)
        s = stops[name]
        s["xs"].append(float(x)); s["ys"].append(float(y)); s["lines"].add(i)
stop_out = []
for name, s in stops.items():
    x, y = float(np.mean(s["xs"])), float(np.mean(s["ys"]))
    c = int(H.px_to_cell(x, y))
    gi = GEM[c] if c >= 0 else -1
    ls = sorted(s["lines"])
    stop_out.append({"name": name, "x": round(x, 1), "y": round(y, 1), "l": ls,
                     "mode": "s" if any(refs[i][0] == "S" for i in ls) else "u",
                     "city": cities[gi]["id"] if gi >= 0 else None})

FALLBACK = {"S": "#3a8f3a", "U": "#f2c500"}
lines = []
for ref in refs:
    ln = r.lines[ref]
    col = ln["colour"] if ln["colour"] and ln["colour"].startswith("#") else FALLBACK[ref[0]]
    if ref in ("U11", "U19"):
        col = "#a7a7a7"   # Sonderlinien (Stadion, Wasen)
    ends = sorted(ln["names"])[0].split(":", 1)[-1].strip()
    lines.append({"ref": ref, "mode": ln["mode"], "colour": col.upper(), "name": ends,
                  "stops": sum(1 for s in stop_out if refs.index(ref) in s["l"])})

write_json("transit.json", {
    "note": "Linienverläufe und Haltestellen aus OpenStreetMap-Routenrelationen des VVS (S-Bahn: DB Regio, Stadtbahn: SSB). "
            "Zahnradbahn und Seilbahn nicht enthalten.",
    "sources": ["osm"], "lines": lines, "segments": segs, "stops": stop_out})
print(f"  Nahverkehr: {len(lines)} Linien ({', '.join(refs)}), {len(segs)} Abschnitte, {len(stop_out)} Haltestellen")
