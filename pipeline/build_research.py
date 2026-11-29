"""Forschungseinrichtungen (Wikidata) und Weltmarktführer (Weltmarktführer-Index) → site/data/research.json

Forschung: alle Wikidata-Objekte „Forschungseinrichtung“ (Q31855 und Unterklassen) mit Koordinate in der
Region, ergänzt um eine kuratierte Liste wichtiger Einrichtungen, deren Koordinaten ebenfalls aus Wikidata
kommen (DLR, Hahn-Schickard, ZSW, ARENA2036, Industrieforschung …).

Weltmarktführer: Firmen mit Stammsitz in der Region laut Weltmarktführer-Index DACH (wmfi.eu,
Akademie Deutscher Weltmarktführer / UEC Stuttgart), Stand der öffentlichen Liste beim Abruf. Übernommen
werden nur Fakten (Name, Sitz, Branche, Beschäftigte, Umsatz) mit Link auf das Index-Profil; die Seite
nennt keine Lizenz. Lage: Firmenkoordinate aus Wikidata, sonst Ortsmitte mit kleinem Versatz.
"""
import csv
import json
import math
import time
from pathlib import Path

import numpy as np
import requests
from pyproj import Transformer

import hexgrid as H
from common import RAW, OUT, UA, write_json, register, _registry

SPARQL = "https://query.wikidata.org/sparql"
CACHE = RAW / "research_wikidata.json"
T = Transformer.from_crs(4326, 25832, always_xy=True)
world = json.loads((OUT / "world.json").read_text())
cities = json.loads((OUT / "cities.json").read_text())
OWNER, GEM = np.array(world["owner"]), np.array(world["gem"])
by_name = {c["name"]: c for c in cities}

# (Suchbegriffe, Art, Kurzname)
CURATED = [
    ("ARENA2036", "applied", "ARENA2036"),
    ("Materialprüfungsanstalt Universität Stuttgart|Materialprüfungsanstalt Stuttgart", "applied", "MPA Stuttgart"),
    ("Dr. Margarete Fischer-Bosch Institut für Klinische Pharmakologie|Dr. Margarete Fischer-Bosch-Institut für Klinische Pharmakologie", "applied", "IKP Bosch"),
    ("Deutsches Literaturarchiv Marbach", "applied", "Literaturarchiv Marbach"),
]
# Einrichtungen ohne brauchbare Wikidata-Koordinate: Lage aus OpenStreetMap (exakter Objektname im Extrakt)
OSM_PICKS = {
    "Technische Thermodynamik (TT) / Technische Physik (TP)": ("dlr", "DLR Stuttgart", "Deutsches Zentrum für Luft- und Raumfahrt, Standort Stuttgart"),
    "Hahn-Schickard, Stuttgart": ("applied", "Hahn-Schickard", "Hahn-Schickard-Gesellschaft für angewandte Forschung, Standort Stuttgart"),
    "Zentrum für Sonnenenergie- und Wasserstoff-Forschung Baden-Württemberg (ZSW)": ("applied", "ZSW", "Zentrum für Sonnenenergie- und Wasserstoff-Forschung Baden-Württemberg"),
    "FWEA Nord Forschungstestfeld WINSENT": ("applied", "WINSENT Windtestfeld", "Windenergie-Forschungstestfeld des ZSW auf der Schwäbischen Alb"),
    "Porsche Entwicklungszentrum": ("industry", "Porsche Entwicklungszentrum", "Forschungs- und Entwicklungszentrum der Porsche AG in Weissach"),
    "Werkfeuerwehr Bosch Renningen": ("industry", "Bosch Forschungscampus", "Robert-Bosch-Campus für Forschung und Vorausentwicklung in Renningen"),
    "Mercedes-Benz AG Research & Development": ("industry", "Mercedes-Benz F&E", "Forschung und Entwicklung der Mercedes-Benz AG in Sindelfingen"),
}
OSM_CACHE = RAW / "research_osm.json"
EXCLUDE_TYPES = {"botanischer Garten", "Park", "Zoo", "Arboretum", "Technologiepark"}
SHORT = {
    "Fraunhofer-Institut für Arbeitswirtschaft und Organisation": "Fraunhofer IAO",
    "Fraunhofer-Institut für Bauphysik": "Fraunhofer IBP",
    "Fraunhofer-Institut für Grenzflächen- und Bioverfahrenstechnik": "Fraunhofer IGB",
    "Fraunhofer-Institut für Produktionstechnik und Automatisierung": "Fraunhofer IPA",
    "Fraunhofer-Informationszentrum Raum und Bau": "Fraunhofer IRB",
    "Max-Planck-Institut für Festkörperforschung": "MPI Festkörperforschung",
    "Max-Planck-Institut für Intelligente Systeme": "MPI Intelligente Systeme",
    "Höchstleistungsrechenzentrum Stuttgart": "HLRS",
    "Institut für Mikroelektronik Stuttgart": "IMS Chips",
    "Forschungsinstitut für Kraftfahrwesen und Fahrzeugmotoren Stuttgart": "FKFS",
    "Deutsche Institute für Textil- und Faserforschung": "DITF Denkendorf",
    "Deutsch-Französisches Institut": "dfi Ludwigsburg",
}


def sparql(q):
    for attempt in range(5):
        r = requests.get(SPARQL, params={"query": q, "format": "json"}, headers={**UA, "Accept": "application/sparql-results+json"}, timeout=180)
        if r.ok:
            return r.json()["results"]["bindings"]
        time.sleep(8 * (attempt + 1))
    r.raise_for_status()


def pt(wkt):
    lon, lat = map(float, wkt.replace("Point(", "").rstrip(")").split())
    return lon, lat


def px(lon, lat):
    e, n = T.transform(lon, lat)
    x, y = H.en_to_px(e, n)
    return round(float(x), 1), round(float(y), 1)


def city_at(x, y):
    c = int(H.px_to_cell(x, y))
    if c < 0 or OWNER[c] < 0:
        return None
    return cities[GEM[c]]["id"] if GEM[c] >= 0 else None


def fetch():
    box = sparql("""
SELECT DISTINCT ?i ?l ?coord ?parentL ?typeL ?desc ?web ?article WHERE {
  SERVICE wikibase:box { ?i wdt:P625 ?coord . bd:serviceParam wikibase:cornerWest "Point(8.70 48.45)"^^geo:wktLiteral . bd:serviceParam wikibase:cornerEast "Point(10.05 49.12)"^^geo:wktLiteral . }
  ?i wdt:P31/wdt:P279* wd:Q31855 .
  FILTER NOT EXISTS { ?i wdt:P576 ?end }
  ?i rdfs:label ?l FILTER(lang(?l)="de")
  OPTIONAL { ?i wdt:P749 ?p . ?p rdfs:label ?parentL FILTER(lang(?parentL)="de") }
  OPTIONAL { ?i wdt:P31 ?t . ?t rdfs:label ?typeL FILTER(lang(?typeL)="de") }
  OPTIONAL { ?i schema:description ?desc FILTER(lang(?desc)="de") }
  OPTIONAL { ?i wdt:P856 ?web }
  OPTIONAL { ?article schema:about ?i ; schema:isPartOf <https://de.wikipedia.org/> }
}""")
    names = " ".join(json.dumps(n) + "@de" for q, _, _ in CURATED for n in q.split("|"))
    cur = sparql(f"""
SELECT DISTINCT ?name ?i ?l ?coord ?hc ?desc ?web ?article ?sl WHERE {{
  VALUES ?name {{ {names} }}
  {{ ?i rdfs:label ?name }} UNION {{ ?i skos:altLabel ?name }}
  OPTIONAL {{ ?i wdt:P625 ?coord }}
  OPTIONAL {{ ?i wdt:P159/wdt:P625 ?hc }}
  OPTIONAL {{ ?i rdfs:label ?l FILTER(lang(?l)="de") }}
  OPTIONAL {{ ?i schema:description ?desc FILTER(lang(?desc)="de") }}
  OPTIONAL {{ ?i wdt:P856 ?web }}
  OPTIONAL {{ ?i wikibase:sitelinks ?sl }}
  OPTIONAL {{ ?article schema:about ?i ; schema:isPartOf <https://de.wikipedia.org/> }}
}}""")
    wmf_names = [r["name"] for r in csv.DictReader(open(Path(__file__).with_name("wmf_region.csv")))]
    variants = {n: {n, n.replace(" Group", ""), n.replace(" Holding", ""), n.upper(), n.title()} for n in wmf_names}
    vals = " ".join(json.dumps(v) + "@de" for vs in variants.values() for v in vs)
    comp = sparql(f"""
SELECT DISTINCT ?name ?i ?coord ?web ?article ?sl WHERE {{
  VALUES ?name {{ {vals} }}
  {{ ?i rdfs:label ?name }} UNION {{ ?i skos:altLabel ?name }}
  ?i wdt:P31/wdt:P279* wd:Q4830453 .
  OPTIONAL {{ ?i wdt:P625 ?coord }}
  OPTIONAL {{ ?i wdt:P856 ?web }}
  OPTIONAL {{ ?i wikibase:sitelinks ?sl }}
  OPTIONAL {{ ?article schema:about ?i ; schema:isPartOf <https://de.wikipedia.org/> }}
}}""")
    data = {"retrieved": time.strftime("%Y-%m-%d"), "box": box, "curated": cur, "companies": comp, "variants": {k: sorted(v) for k, v in variants.items()}}
    CACHE.write_text(json.dumps(data, ensure_ascii=False))
    return data


wd = json.loads(CACHE.read_text()) if CACHE.exists() else fetch()


def osm_picks():
    if OSM_CACHE.exists():
        return json.loads(OSM_CACHE.read_text())
    import osmium

    class Hd(osmium.SimpleHandler):
        def __init__(self):
            super().__init__(); self.found = {}

        def take(self, o, lon, lat):
            n = o.tags.get("name")
            if n in OSM_PICKS and n not in self.found and 8.7 <= lon <= 10.05 and 48.45 <= lat <= 49.12:
                self.found[n] = {"lon": lon, "lat": lat, "osm": f"{o.__class__.__name__.lower()}/{o.id}"}

        def node(self, n):
            if n.tags.get("name") in OSM_PICKS:
                self.take(n, n.location.lon, n.location.lat)

        def area(self, a):
            if a.tags.get("name") in OSM_PICKS:
                ring = next(iter(a.outer_rings())); pts = [(p.lon, p.lat) for p in ring]
                self.take(a, sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts))

    h = Hd(); h.apply_file(str(RAW / "stuttgart-regbez-latest.osm.pbf"), locations=True)
    OSM_CACHE.write_text(json.dumps(h.found, ensure_ascii=False))
    return h.found

# ── Forschungseinrichtungen ──────────────────────────
inst = {}
for b in wd["box"]:
    qid = b["i"]["value"].rsplit("/", 1)[1]
    e = inst.setdefault(qid, {"qid": qid, "name": b["l"]["value"], "coord": b["coord"]["value"], "parents": set(), "types": set(),
                              "desc": b.get("desc", {}).get("value", ""), "web": b.get("web", {}).get("value"), "wikipedia": b.get("article", {}).get("value")})
    if "parentL" in b: e["parents"].add(b["parentL"]["value"])
    if "typeL" in b: e["types"].add(b["typeL"]["value"])
inst = {k: v for k, v in inst.items() if not (v["types"] & EXCLUDE_TYPES)}

best = {}
for b in wd["curated"]:
    wkt = b.get("coord", b.get("hc", {})).get("value")
    if not wkt:
        continue
    sl = int(b.get("sl", {}).get("value", 0))
    n = b["name"]["value"]
    if n not in best or sl > best[n][0]:
        best[n] = (sl, b)
for q, kind, short in CURATED:
    cands = [best[n] for n in q.split("|") if n in best]
    if not cands:
        print("  ? nicht in Wikidata gefunden:", q.split("|")[0])
        continue
    b = max(cands, key=lambda c: c[0])[1]
    qid = b["i"]["value"].rsplit("/", 1)[1]
    inst.setdefault(qid, {"qid": qid, "name": b.get("l", b["name"])["value"], "coord": b.get("coord", b.get("hc"))["value"], "parents": set(), "types": set(),
                          "desc": b.get("desc", {}).get("value", ""), "web": b.get("web", {}).get("value"), "wikipedia": b.get("article", {}).get("value")})
    inst[qid]["kind"], inst[qid]["short"] = kind, short


for name, hit in osm_picks().items():
    kind, short, long = OSM_PICKS[name]
    inst["osm:" + short] = {"qid": None, "name": long, "coord": f"Point({hit['lon']} {hit['lat']})", "parents": set(), "types": set(),
                            "desc": "", "web": None, "wikipedia": None, "kind": kind, "short": short}
missing = set(OSM_PICKS) - set(osm_picks())
if missing:
    print("  ? nicht in OSM gefunden:", ", ".join(sorted(missing)))


def kind_of(e):
    if e.get("kind"): return e["kind"]
    p = " ".join(e["parents"]) + " " + " ".join(e["types"]) + " " + e["name"]
    if "Fraunhofer" in p: return "fraunhofer"
    if "Max-Planck" in p: return "mpg"
    if "Deutsches Zentrum für Luft- und Raumfahrt" in p or e["name"].startswith("DLR"): return "dlr"
    if "Höchstleistungsrechen" in p: return "hpc"
    return "applied"


institutes = []
for e in inst.values():
    x, y = px(*pt(e["coord"]))
    city = city_at(x, y)
    if not city:
        continue
    institutes.append({"id": e["qid"] or e["short"], "name": e["name"], "short": e.get("short") or SHORT.get(e["name"], e["name"]), "kind": kind_of(e),
                       "desc": e["desc"], "x": x, "y": y, "city": city, "website": e["web"], "wikipedia": e["wikipedia"],
                       "wikidata": f"https://www.wikidata.org/wiki/{e['qid']}" if e["qid"] else None, "src": "wikidata" if e["qid"] else "osm"})
institutes.sort(key=lambda r: (r["kind"], r["short"]))

# ── Weltmarktführer ──────────────────────────────────
comp_best = {}
for b in wd["companies"]:
    sl = int(b.get("sl", {}).get("value", 0))
    n = b["name"]["value"]
    if n not in comp_best or sl > comp_best[n][0]:
        comp_best[n] = (sl, b)
champs, per_town = [], {}
for r in csv.DictReader(open(Path(__file__).with_name("wmf_region.csv"))):
    c = by_name.get(r["town"])
    if not c:
        raise SystemExit(f"Ort unbekannt: {r['town']}")
    hit = max((comp_best[v] for v in wd["variants"][r["name"]] if v in comp_best), default=None, key=lambda t: t[0])
    b = hit[1] if hit else {}
    x = y = None
    if "coord" in b:
        x, y = px(*pt(b["coord"]["value"]))
        if city_at(x, y) != c["id"]:
            x = y = None          # Koordinate liegt nicht im Sitzort (z. B. Werk im Ausland) → Ortsmitte
    if x is None:
        k = per_town.get(c["id"], 0); per_town[c["id"]] = k + 1
        a, d = k * 2.39996, 0 if k == 0 else 14 + 9 * math.sqrt(k)
        x, y = round(c["x"] + math.cos(a) * d + 18, 1), round(c["y"] + math.sin(a) * d + 10, 1)
    champs.append({"name": r["name"], "town": r["town"], "city": c["id"], "branche": r["branche"],
                   "employees": int(r["employees"]), "revenue": int(r["revenue_eur"]), "x": x, "y": y,
                   "profile": f"https://www.weltmarktfuehrerindex.de/profil/{r['slug']}",
                   "wikipedia": b.get("article", {}).get("value"), "website": b.get("web", {}).get("value")})

# Quellen registrieren
register("wikidata", "https://query.wikidata.org/sparql", CACHE,
         used_for=sorted(set((_registry().get("wikidata", {}).get("used_for") or []) + ["Forschungseinrichtungen"])))
register("osm", "https://download.geofabrik.de/europe/germany/baden-wuerttemberg/stuttgart-regbez-latest.osm.pbf", OSM_CACHE,
         used_for=sorted(set((_registry().get("osm", {}).get("used_for") or []) + ["Forschungsstandorte ohne Wikidata-Koordinate", "S- und U-Bahn-Netz"])))
register("wmfi", "https://www.weltmarktfuehrerindex.de/branchen", Path(__file__).with_name("wmf_region.csv"),
         title="Weltmarktführer-Index DACH (öffentliche Liste, Auszug Region Stuttgart)",
         publisher="Akademie Deutscher Weltmarktführer / UEC University Entrepreneurship Corporation gGmbH, Stuttgart",
         homepage="https://www.weltmarktfuehrerindex.de/", license="keine offene Lizenz angegeben; übernommen sind nur Fakten mit Quellenlink",
         used_for=["Weltmarktführer"], vintage=f"abgerufen {wd['retrieved']}")
write_json("research.json", {
    "retrieved": wd["retrieved"],
    "note_research": "Forschungseinrichtungen laut Wikidata (Instanz von Forschungseinrichtung) mit Lage in der Region, ergänzt um eine kuratierte Auswahl; Koordinaten aus Wikidata.",
    "note_champions": "Weltmarktführer laut Weltmarktführer-Index DACH (wmfi.eu). Übernommen sind nur Fakten mit Link auf das Profil; die Quelle nennt keine offene Lizenz. Lage: Sitzort (Ortsmitte), sofern Wikidata keine genauere Koordinate kennt.",
    "kinds": {"fraunhofer": "Fraunhofer-Institut", "mpg": "Max-Planck-Institut", "dlr": "DLR-Institut", "hpc": "Höchstleistungsrechenzentrum",
              "applied": "Forschungseinrichtung", "industry": "Industrieforschung"},
    "institutes": institutes, "champions": champs, "sources": ["wikidata", "wmfi"]})
print(f"  Forschung: {len(institutes)} Einrichtungen · Weltmarktführer: {len(champs)} ({sum(1 for c in champs if c['wikipedia'])} mit Wikipedia)")
for i in institutes: print("   ", i["kind"], "|", i["short"], "|", i["city"])
