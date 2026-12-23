"""Ebenen: Wunder, Ressourcen, Infrastruktur, Pendlerrouten, Militär, Landschaftsnamen.

Schreibt wonders.json, resources.json, infrastructure.json, commuters.json, military.json, labels.json
und ergänzt raw/stats_pendler.json (Tagesbevölkerung, Pendlerquoten).
"""
import json
import pickle
import re
from collections import defaultdict

import geopandas as gpd
import numpy as np
import pandas as pd
from pyproj import Transformer
from shapely.geometry import Point, LineString, MultiLineString
from shapely.ops import linemerge

import hexgrid as H
from common import RAW, OUT, KREISE, register, write_json

T = Transformer.from_crs(4326, 25832, always_xy=True)
world = json.loads((OUT / "world.json").read_text())
cities = json.loads((OUT / "cities.json").read_text())
by_ags = {c["id"]: c for c in cities}
GEM = np.array(world["gem"])
OWNER = np.array(world["owner"])
osm = pickle.load(open(RAW / "osm_extract.pkl", "rb"))


def px(lon, lat):
    e, n = T.transform(lon, lat)
    x, y = H.en_to_px(e, n)
    return round(float(x), 1), round(float(y), 1)


def cell_of(x, y):
    return int(H.px_to_cell(x, y))


def city_of_cell(c):
    g = GEM[c] if c >= 0 else -1
    return cities[g]["id"] if g >= 0 else None


def in_region(x, y):
    c = cell_of(x, y)
    return c >= 0 and OWNER[c] >= 0


def line_px(geom, tol):
    out = []
    for g in getattr(geom, "geoms", [geom]):
        if g.geom_type != "LineString":
            continue
        g = g.simplify(tol)
        e, n = T.transform(*np.array(g.coords).T)
        x, y = H.en_to_px(e, n)
        out.append(np.round(np.c_[x, y], 1).ravel().tolist())
    return out


def centroid(geom):
    p = geom.centroid if geom.geom_type != "Point" else geom
    return p.x, p.y


def area_ha(geom):
    return gpd.GeoSeries([geom], crs=4326).to_crs(25832).area.iloc[0] / 1e4


# ── Pendler (Pendleratlas der Statistischen Ämter, Erwerbstätige 2024) ─────────
meta = dict(title="Pendleratlas Deutschland (Pendlerrechnung der Länder)", publisher="Statistische Ämter des Bundes und der Länder / IT.NRW",
            homepage="https://pendleratlas.statistikportal.de/", license="Datenlizenz Deutschland – Namensnennung – 2.0",
            used_for=["Pendlerrouten", "Tagesbevölkerung", "Pendlerquoten"], vintage="Erwerbstätige 2024")
register("pendleratlas", "https://pendleratlas.statistikportal.de/data/csv/2024/2024_EIP_Mobi_1000_L00.csv", RAW / "pendler_2024.csv", **meta)
register("pendleratlas", "https://pendleratlas.statistikportal.de/data/csv/2024/2024_EZ_L08.csv", RAW / "pa_2024_EZ_L08.csv", **meta)
ars2ags = lambda a: a[:5] + a[-3:]
ez = pd.read_csv(RAW / "pa_2024_EZ_L08.csv", sep=";", dtype=str)
stats = {}
for r in ez.itertuples(index=False):
    ags = ars2ags(r.ARS)
    if ags in by_ags:
        f = lambda v: None if v in ("x", ".", "-") else float(v.replace(",", "."))
        stats[ags] = {"day_pop": f(r.Tag_Bev), "commute_in_all": f(r.EIP), "commute_out_all": f(r.AUSP),
                      "commute_in_quota": f(r.EIP_Quote), "commute_out_quota": f(r.AUSP_Quote), "inner_commuters": f(r.IOP)}
(RAW / "stats_pendler.json").write_text(json.dumps(stats, ensure_ascii=False))

flows = pd.read_csv(RAW / "pendler_2024.csv", sep=";", dtype=str)
flows["n"] = flows.EIP_1000.astype(int)
flows["to"] = flows.ARS_AO.map(ars2ags)
flows["src"] = flows.ARS_WO.map(ars2ags)
routes = []
for r in flows.sort_values("n", ascending=False).itertuples():
    a, b = by_ags.get(r.src), by_ags.get(r.to)
    if a and b:
        routes.append({"from": a["id"], "to": b["id"], "n": int(r.n)})
inflow_ext = flows[flows.to.isin(by_ags) & ~flows.src.isin(by_ags)]
ext = []
for r in inflow_ext.sort_values("n", ascending=False).head(12).itertuples():
    ext.append({"from_ars": r.ARS_WO, "to": r.to, "n": int(r.n)})
write_json("commuters.json", {"vintage": "Erwerbstätige 2024, Pendlerrechnung der Länder", "threshold": 1000,
                              "rule": "Alle Pendlerströme zwischen zwei Gemeinden der Region mit mindestens 1.000 Erwerbstätigen. Kleinere Ströme veröffentlicht der Pendleratlas nicht als Linie.",
                              "routes": routes, "external_top": ext, "sources": ["pendleratlas"]})
print(f"  Pendler: {len(routes)} Routen")

# ── Infrastruktur ─────────────────────────────────────────────────────────────
roads = defaultdict(list)
for f in osm["road"]:
    t = f["tags"]
    cls = t["highway"]
    ref = t.get("ref", "").split(";")[0].strip()
    if cls == "primary" and not ref:
        continue
    roads[(cls, ref)].append(f["geom"])
road_out = []
for (cls, ref), gs in roads.items():
    merged = linemerge([g for gg in gs for g in getattr(gg, "geoms", [gg]) if g.geom_type == "LineString"])
    for p in line_px(merged, 0.0006 if cls != "primary" else 0.001):
        if len(p) >= 4:
            road_out.append({"c": {"motorway": 3, "trunk": 2, "primary": 1}[cls], "ref": ref, "p": p})

rails = defaultdict(list)
for f in osm["rail"]:
    t = f["tags"]
    kind = "stadtbahn" if t["railway"] in ("light_rail", "subway") else ("main" if t.get("usage") == "main" else "branch")
    if t["railway"] == "rail" and t.get("usage") not in ("main", "branch", None):
        continue
    rails[kind].append(f["geom"])
rail_out = []
for kind, gs in rails.items():
    merged = linemerge([g for gg in gs for g in getattr(gg, "geoms", [gg]) if g.geom_type == "LineString"])
    for p in line_px(merged, 0.0004):
        if len(p) >= 4:
            rail_out.append({"k": kind, "p": p})

stations = []
seen = set()
for f in osm["station"]:
    t = f["tags"]
    name = t.get("name")
    if not name or name in seen or t.get("railway") not in ("station", "halt"):
        continue
    x, y = px(*centroid(f["geom"]))
    if not in_region(x, y):
        continue
    seen.add(name)
    kind = "fern" if "Hauptbahnhof" in name or name.endswith("Hbf") else ("s" if t.get("railway") == "station" else "halt")
    stations.append({"name": name, "kind": kind, "x": x, "y": y, "city": city_of_cell(cell_of(x, y))})

airports = []
for f in osm["aerodrome"]:
    t = f["tags"]
    if t.get("iata") == "STR":
        x, y = px(*centroid(f["geom"]))
        airports.append({"id": "STR", "name": "Flughafen Stuttgart", "x": x, "y": y, "city": city_of_cell(cell_of(x, y)),
                         "hub": "international"})
ports = []
for name, lon, lat in [("Hafen Stuttgart", 9.235, 48.770), ("Hafen Plochingen", 9.402, 48.711)]:
    x, y = px(lon, lat)
    ports.append({"name": name, "x": x, "y": y, "city": city_of_cell(cell_of(x, y)), "type": "Binnenhafen am Neckar"})
write_json("infrastructure.json", {
    "vintage": "OpenStreetMap (Geofabrik-Extrakt)", "sources": ["osm"],
    "rules": {"roads": "Autobahnen, Bundesstraßen (trunk) und nummerierte Hauptstraßen aus OSM, je Straßennummer zusammengefügt und vereinfacht.",
              "rail": "Eisenbahnstrecken (Haupt- und Nebenbahnen) sowie Stadtbahn aus OSM; Gleise in Bahnhöfen und Betriebshöfen weggelassen.",
              "stations": "Bahnhöfe und Haltepunkte der Eisenbahn mit Namen (S-Bahn, Regional-, Fernverkehr)."},
    "roads": road_out, "rail": rail_out, "stations": stations, "airports": airports, "ports": ports})
print(f"  Infrastruktur: {len(road_out)} Straßenzüge, {len(rail_out)} Bahnlinien, {len(stations)} Bahnhöfe")

# ── Ressourcen ────────────────────────────────────────────────────────────────
items = []


def mw(v):
    if not v:
        return None
    m = re.match(r"([\d.,]+)\s*(k|M|G)?W", v.replace(" ", ""))
    if not m:
        return None
    n = float(m.group(1).replace(",", "."))
    return n * {"k": 0.001, "M": 1, "G": 1000, None: 1e-6}[m.group(2)]


SRC = {"coal": "Kohle", "gas": "Gas", "oil": "Öl", "waste": "Müll", "hydro": "Wasserkraft", "solar": "Sonne", "biomass": "Biomasse", "wind": "Wind"}
for f in osm["power"]:
    t = f["tags"]
    m = mw(t.get("plant:output:electricity"))
    src = (t.get("plant:source") or "").split(";")
    if not m or m < 0.5:
        continue
    x, y = px(*centroid(f["geom"]))
    if not in_region(x, y):
        continue
    typ = "hydro" if "hydro" in src else "solar" if "solar" in src else "thermal"
    if typ == "solar" and m < 1:
        continue
    items.append({"type": typ, "name": t.get("name") or f"{SRC.get(src[0], src[0]).capitalize()}kraftwerk", "x": x, "y": y, "value": round(m, 1), "unit": "MW",
                  "detail": ", ".join(SRC.get(s, s) for s in src if s), "city": city_of_cell(cell_of(x, y))})

for f in osm["quarry"]:
    g = f["geom"]
    a = area_ha(g)
    x, y = px(*centroid(g))
    if a < 4 or not in_region(x, y):
        continue
    items.append({"type": "quarry", "name": f["tags"].get("name") or "Steinbruch", "x": x, "y": y, "value": round(a, 1), "unit": "ha",
                  "detail": "Steinbruch / Kiesgrube", "city": city_of_cell(cell_of(x, y))})

for f in osm["spring"]:
    t = f["tags"]
    n = t.get("name", "")
    if not re.search(r"Mineral|Sauerbrunnen|Heilquelle|Sprudel|Inselquelle|Veielbrunnen|Berger|Leuze|Kursaal|Wilhelmsbrunnen|Frösner", n):
        continue
    x, y = px(*centroid(f["geom"]))
    if in_region(x, y):
        items.append({"type": "mineral", "name": n, "x": x, "y": y, "value": None, "unit": None,
                      "detail": "Mineral- oder Heilquelle", "city": city_of_cell(cell_of(x, y))})

# Wein und Streuobst je Gemeinde: Fläche aus OSM, Symbol am größten Flächenstück
for key, typ, label, minha in (("vineyard", "wine", "Weinberge", 25), ("orchard", "orchard", "Streuobstwiesen", 150)):
    per = defaultdict(lambda: [0.0, 0.0, None])
    for f in osm[key]:
        g = f["geom"]
        a = area_ha(g)
        x, y = px(*centroid(g))
        c = city_of_cell(cell_of(x, y))
        if not c:
            continue
        per[c][0] += a
        if a > per[c][1]:
            per[c][1], per[c][2] = a, (x, y)
    for c, (tot, _, xy) in per.items():
        if tot >= minha:
            items.append({"type": typ, "name": f"{label} {by_ags[c]['name']}", "x": xy[0], "y": xy[1], "value": round(tot), "unit": "ha",
                          "detail": f"{label} in OSM auf Gemeindegebiet", "city": c})
            by_ags[c][f"{typ}_ha"] = round(tot)

types = [
    {"id": "thermal", "name": "Heizkraftwerk", "category": "energy", "icon": "⚡", "color": "#e08a3c", "unit": "MW",
     "description": "Wärme- und Heizkraftwerke mit Kohle, Gas, Öl oder Müll ab 0,5 MW elektrischer Leistung (OSM plant:output:electricity)."},
    {"id": "hydro", "name": "Wasserkraft", "category": "energy", "icon": "💧", "color": "#5aa9e6", "unit": "MW",
     "description": "Laufwasserkraftwerke, meist an Neckarstaustufen, ab 0,5 MW."},
    {"id": "solar", "name": "Solarpark", "category": "energy", "icon": "☀", "color": "#f2d14b", "unit": "MW", "description": "Freiflächen-Solaranlagen ab 1 MW."},
    {"id": "quarry", "name": "Steinbruch", "category": "mineral", "icon": "⛏", "color": "#b8b1a2", "unit": "ha",
     "description": "Steinbrüche und Kiesgruben ab 4 ha Fläche. Muschelkalk, Keupersandstein und Juragestein prägen die Region."},
    {"id": "mineral", "name": "Mineralquelle", "category": "water", "icon": "⛲", "color": "#7fd3d6", "unit": None,
     "description": "Benannte Mineral- und Heilquellen. Stuttgart hat nach Budapest das zweitgrößte Mineralwasservorkommen Europas."},
    {"id": "wine", "name": "Weinbau", "category": "farm", "icon": "🍇", "color": "#9b4f8f", "unit": "ha",
     "description": "Gemeinden mit mindestens 25 ha Rebfläche (OSM landuse=vineyard). Württemberg ist das viertgrößte deutsche Weinbaugebiet."},
    {"id": "orchard", "name": "Streuobst", "category": "farm", "icon": "🍎", "color": "#8cc152", "unit": "ha",
     "description": "Gemeinden mit mindestens 150 ha Obstwiesen (OSM landuse=orchard). Das Albvorland trägt einen der größten Streuobstgürtel Europas."},
]
summary = {}
for ty in types:
    vs = [i for i in items if i["type"] == ty["id"]]
    summary[ty["id"]] = {"count": len(vs), "value": round(sum(i["value"] or 0 for i in vs), 1), "unit": ty["unit"]}
write_json("resources.json", {"types": types, "items": items, "summary": summary, "sources": ["osm"]})
print(f"  Ressourcen: {len(items)} → {summary}")

# Rebfläche/Streuobst je Gemeinde für die Linsen merken
(RAW / "stats_land.json").write_text(json.dumps({c["id"]: {k: c[k] for k in ("wine_ha", "orchard_ha") if k in c} for c in cities}, ensure_ascii=False))

# ── Wunder (kuratiert, Fakten aus Wikidata) ───────────────────────────────────
wd = json.loads((RAW / "wikidata.json").read_text())
KIND = {"landmark": "Bauwerk", "museum": "Kultur", "leisure": "Freizeit", "natural": "Natur", "science": "Wissenschaft", "company": "Konzernsitz"}
wonders = []
for w in wd:
    wkt = w.get("coord") if w["cat"] != "company" else (w.get("hqcoord") or w.get("coord"))
    wkt = wkt or w.get("hqcoord")
    if not wkt:
        continue
    lon, lat = map(float, wkt.replace("Point(", "").rstrip(")").split())
    x, y = px(lon, lat)
    if not in_region(x, y):
        continue
    metrics = {}
    for k in ("visitors", "employees", "revenue", "students"):
        if w.get(k):
            v, yr = w[k]
            metrics[k] = {"value": v, "year": (yr or "")[:4] or None}
    if yr := re.match(r"[+-]?\d+", w.get("inception") or ""):
        metrics["inception"] = str(int(yr[0]))   # Wikidata füllt auf vier Stellen auf: "0950"
    if w.get("height"):
        metrics["height_m"] = float(w["height"])
    wonders.append({"id": w["qid"], "name": w["label"], "short": w["short"], "kind": w["cat"], "kind_label": KIND[w["cat"]],
                    "desc": w["desc"], "x": x, "y": y, "cell": cell_of(x, y), "city": city_of_cell(cell_of(x, y)),
                    "wikipedia": w.get("article"), "wikidata": f"https://www.wikidata.org/wiki/{w['qid']}", "metrics": metrics})
write_json("wonders.json", {
    "rules": [
        {"kind": "landmark", "text": "Bauwerke von landesweiter Bedeutung: Residenzen, Burgen der Albtrauf-Kante, UNESCO-Welterbe (Weissenhof, Limes) und Wahrzeichen."},
        {"kind": "museum", "text": "Die großen Landes- und Firmenmuseen sowie das Staatstheater."},
        {"kind": "leisure", "text": "Ausflugsziele und Großveranstaltungsorte mit überregionalem Publikum."},
        {"kind": "science", "text": "Universitäten, große Hochschulen und außeruniversitäre Forschungsinstitute (Max-Planck, Fraunhofer)."},
        {"kind": "company", "text": "Konzernzentralen mit Hauptsitz in der Region und weltweit mindestens mehreren Tausend Beschäftigten oder Weltmarktführerschaft."},
    ],
    "note": "Auswahl kuratiert; Kennzahlen aus Wikidata, soweit dort gepflegt (Jahr angegeben).",
    "wonders": wonders, "sources": ["wikidata"]})
print(f"  Wunder: {len(wonders)}")

# ── Militär ───────────────────────────────────────────────────────────────────
mil = []
for f in osm["military"]:
    t = f["tags"]
    g = f["geom"]
    if g.geom_type == "Point":
        continue
    a = area_ha(g)
    name = t.get("name")
    x, y = px(*centroid(g))
    if a < 8 or not name or not in_region(x, y):
        continue
    # Ohne Betreiber in OSM bleibt operator null, die Oberfläche zeigt „k. A.“
    us = bool(re.search(r"Barracks|Patch|Kelley|Robinson|US ", name))
    mil.append({"name": name, "x": x, "y": y, "area_ha": round(a), "operator": "US-Streitkräfte" if us else t.get("operator"),
                "us": us, "city": city_of_cell(cell_of(x, y))})
write_json("military.json", {"sites": mil, "sources": ["osm"],
                             "note": "Benannte Militärflächen ab 8 ha aus OSM. In Stuttgart sitzen die US-Kommandos EUCOM (Patch Barracks) und AFRICOM (Kelley Barracks)."})
print(f"  Militär: {len(mil)}")

# ── Landschaftsnamen (Naturräume, kuratiert) ─────────────────────────────────
LANDS = [("Filder", 9.20, 48.68, 0), ("Schönbuch", 9.05, 48.60, -8), ("Glemswald", 9.07, 48.75, 0), ("Strohgäu", 9.05, 48.85, 0),
         ("Langes Feld", 9.17, 48.87, 0), ("Neckarbecken", 9.27, 48.95, 0), ("Remstal", 9.42, 48.81, -6),
         ("Schurwald", 9.47, 48.74, 0), ("Welzheimer Wald", 9.62, 48.90, 0), ("Murrhardter Wald", 9.57, 49.00, 0),
         ("Löwensteiner Berge", 9.42, 49.06, 0), ("Heckengäu", 8.88, 48.70, 0), ("Schwäbische Alb", 9.70, 48.56, -12),
         ("Filstal", 9.70, 48.68, -10), ("Albvorland", 9.45, 48.62, 0), ("Backnanger Bucht", 9.43, 48.95, 0)]
labels = []
for n, lon, lat, rot in LANDS:
    x, y = px(lon, lat)
    labels.append({"name": n, "x": x, "y": y, "rot": rot})
write_json("labels.json", labels)
