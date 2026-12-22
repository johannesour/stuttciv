"""Festlegungen des Regionalplans je Gemeinde → site/data/regionalplan.json

Zentrale Orte:

Unter- und Kleinzentren legt der Regionalplan fest (Ziel der Raumordnung). Sie kommen als Punkte
(RP_ZentralerOrt) aus dem XPlanung-Datensatz und werden per Punkt-in-Polygon den Gemeinden (VG250)
zugeordnet. Ober- und Mittelzentren legt der Landesentwicklungsplan 2002 fest. Der Regionalplan
übernimmt sie nur nachrichtlich, im XPlanung-Datensatz fehlen sie. Sie stehen deshalb in
zentrale_orte_lep.csv (abgeglichen mit der Raumnutzungskarte des Verbands Region Stuttgart).

Flächen und Schwerpunkte (alle aus dem XPlanung-Datensatz, Flächen per Verschneidung mit VG250):
- Regionale Grünzüge und Grünzäsuren (RP_GruenzugGruenzaesur): Anteil der Gemeindefläche
- Vorbehaltsgebiete für Freiflächen-Photovoltaik (RP_ErneuerbareEnergie, typ 2000): Fläche in ha
- Siedlungsentwicklung: Gemeinden mit verstärkter Siedlungstätigkeit („Siedlungsbereich“, benannte Punkte
  RP_WohnenSiedlung typ 3000), alle übrigen sind auf Eigenentwicklung beschränkt. Dazu die
  regionalbedeutsamen Schwerpunkte des Wohnungsbaus (RP_WohnenSiedlung, Polygone) und für Industrie,
  Gewerbe und Dienstleistungen (RP_IndustrieGewerbe, Polygone; die Punkte „G“/„I“ sind nur deren
  Kartensymbole und werden nicht gezählt). Ein Schwerpunkt zählt für jede Gemeinde, in der mindestens
  10 % seiner Fläche liegen (die Karte ist im Maßstab 1:50.000 gezeichnet, kleinere Überstände sind
  Zeichenungenauigkeit).
"""
import csv
import glob
import json
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

import geopandas as gpd
from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

from common import RAW, KREISE, register, write_json

NS = {"xplan": "http://www.xplanung.de/xplangml/6/0", "gml": "http://www.opengis.net/gml/3.2"}
# XPlanung 6.0, RP_ZentralerOrtTypen
TYP = {"1000": "Oberzentrum", "2000": "Mittelzentrum", "3001": "Unterzentrum", "4000": "Kleinzentrum"}
LEVEL = {"Oberzentrum": 1, "Mittelzentrum": 2, "Unterzentrum": 3, "Kleinzentrum": 4}
LEP_CSV = Path(__file__).with_name("zentrale_orte_lep.csv")
# Die Punkte sind Kartensymbole, nicht Ortsmitten. Dieses Symbol liegt 335 m jenseits der Grenze in Salach.
# Es ist dasselbe Objekt (gleiche Reihenfolge), das die Raumnutzungskarte des Verbands als Eislingen/Fils führt.
KORREKTUR = {"RP_ZentralerOrt_pt_8112_811_35": "Eislingen/Fils"}


KINDS = {"RP_ZentralerOrt", "RP_GruenzugGruenzaesur", "RP_ErneuerbareEnergie", "RP_WohnenSiedlung", "RP_IndustrieGewerbe"}
MIN_SHARE = 0.10      # Mindestanteil eines Schwerpunkts, damit er einer Gemeinde zugerechnet wird
# Namen der Siedlungsbereich-Punkte, die anders geschrieben sind als in VG250
NAME_ALIAS = {"Remseck": "Remseck am Neckar", "Kernen i.R.": "Kernen im Remstal", "Esslingen": "Esslingen am Neckar",
              "Wendlingen": "Wendlingen am Neckar", "Ebersbach a.d.F.": "Ebersbach an der Fils",
              "Reichenbach a.d.F.": "Reichenbach an der Fils", "Eislingen": "Eislingen/Fils",
              "Geislingen a.d. Steige": "Geislingen an der Steige", "Gingen": "Gingen an der Fils", "Benningen": "Benningen am Neckar", "Wernau": "Wernau (Neckar)"}


def ring(el):
    xy = list(map(float, el.findtext("gml:posList", namespaces=NS).split()))
    return list(zip(xy[0::2], xy[1::2]))


def geometry(el):
    pos = el.find("xplan:position", NS)
    pt = pos.find(".//gml:pos", NS)
    if pt is not None and pos.find(".//gml:Polygon", NS) is None:
        return Point(*map(float, pt.text.split()))
    polys = [Polygon(ring(p.find("gml:exterior/gml:LinearRing", NS)),
                     [ring(i) for i in p.findall("gml:interior/gml:LinearRing", NS)]) for p in pos.iter(f"{{{NS['gml']}}}Polygon")]
    return unary_union([p.buffer(0) for p in polys])


def xplan_objects():
    with zipfile.ZipFile(RAW / "regionalplan_stuttgart_xplan.zip") as z:
        name = next(n for n in z.namelist() if n.endswith(".xml"))
        with z.open(name) as f:
            for _, el in ET.iterparse(f):
                kind = el.tag.split("}")[-1]
                if kind not in KINDS:
                    continue
                text = (el.findtext("xplan:text", namespaces=NS) or "").removeprefix("Name: ").strip()
                yield kind, el.get(f"{{{NS['gml']}}}id"), el.findtext("xplan:typ", namespaces=NS), text, geometry(el)
                el.clear()


def locate(gem, gid, pt):
    hit = gem[gem.contains(pt)]
    if len(hit) != 1:
        raise SystemExit(f"{gid}: liegt in {len(hit)} Gemeinden")
    return hit.index[0]


def main():
    gpk = glob.glob(str(RAW / "vg250/**/DE_VG250.gpkg"), recursive=True)[0]
    gem = gpd.read_file(gpk, layer="vg250_gem")
    gem = gem[(gem.GF == 4) & gem.AGS.str[:5].isin(KREISE)].set_index("AGS")
    assert gem.crs.to_epsg() == 25832, gem.crs
    by_name = {n: a for a, n in gem.GEN.items()}

    objs = list(xplan_objects())
    out = {}
    for kind, gid, typ, _, pt in objs:
        if kind != "RP_ZentralerOrt":
            continue
        if typ not in TYP:
            raise SystemExit(f"Unbekannter Zentralort-Typ {typ} ({gid})")
        if gid in KORREKTUR:
            ags = by_name[KORREKTUR[gid]]
        else:
            ags = locate(gem, gid, pt)
        if ags in out:
            raise SystemExit(f"{gid}: {gem.GEN[ags]} doppelt")
        out[ags] = {"central": TYP[typ]}

    for r in csv.DictReader(open(LEP_CSV, encoding="utf-8")):
        ags = by_name.get(r["name"])
        if not ags:
            raise SystemExit(f"Gemeinde unbekannt: {r['name']}")
        if ags in out:
            raise SystemExit(f"{r['name']}: sowohl im Regionalplan als auch im LEP")
        out[ags] = {"central": r["stufe"], **({"central_partner": r["verbund"]} if r["verbund"] else {})}

    for v in out.values():
        v["central_level"] = LEVEL[v["central"]]

    # Flächen: Grünzüge (Anteil) und PV-Vorbehaltsgebiete (ha)
    def area_by_gem(geoms):
        u = unary_union(geoms)
        return {a: g.intersection(u).area for a, g in gem.geometry.items()}
    green = area_by_gem([g for k, _, _, _, g in objs if k == "RP_GruenzugGruenzaesur"])
    pv = area_by_gem([g for k, _, t, _, g in objs if k == "RP_ErneuerbareEnergie" and t == "2000"])
    for a, g in gem.geometry.items():
        v = out.setdefault(a, {})
        v["green_share"] = round(green[a] / g.area, 4)
        v["pv_ha"] = round(pv[a] / 1e4, 1)

    # Siedlungsentwicklung
    for a in gem.index:
        out[a]["settlement"] = "Eigenentwicklung"
    for kind, gid, typ, text, g in objs:
        if kind not in ("RP_WohnenSiedlung", "RP_IndustrieGewerbe"):
            continue
        if g.geom_type == "Point":
            if kind == "RP_IndustrieGewerbe":   # Kartensymbol eines Schwerpunkts
                continue
            if typ != "3000":
                raise SystemExit(f"{gid}: unerwarteter Punkt-Typ {typ}")
            ags = locate(gem, gid, g)
            want = NAME_ALIAS.get(text, text)   # benannte Punkte: Name muss zur Gemeinde passen
            if want not in by_name:
                raise SystemExit(f"{gid}: Gemeinde unbekannt: {text}")
            if by_name[want] != ags:
                print(f"  Hinweis: Siedlungsbereich {text} liegt in {gem.GEN[ags]}, zugeordnet nach Name")
                ags = by_name[want]
            out[ags]["settlement"] = "Siedlungsbereich"
        else:
            focus = "housing_focus" if kind == "RP_WohnenSiedlung" else "industry_focus"
            hit = [a for a, gg in gem.geometry.items() if gg.intersects(g) and gg.intersection(g).area >= MIN_SHARE * g.area]
            if not hit:
                raise SystemExit(f"{gid} ({text}): in keiner Gemeinde")
            for a in hit:
                out[a].setdefault(focus, []).append(text.replace('"', "„", 1).replace('"', "“", 1))
    (RAW / "stats_regionalplan.json").unlink(missing_ok=True)   # frühere Ausgabe, build_cities.py würde sie sonst einmischen
    write_json("regionalplan.json", {"gemeinden": dict(sorted(out.items()))})
    register("lep_bw", "https://www.region-stuttgart.org/de/bereiche-aufgaben/regionalplanung/regionalplan/", LEP_CSV,
             title="Landesentwicklungsplan Baden-Württemberg 2002: Ober- und Mittelzentren (nachrichtlich im Regionalplan Stuttgart)",
             publisher="Land Baden-Württemberg, Landesentwicklungsplan 2002",
             homepage="https://www.region-stuttgart.org/de/bereiche-aufgaben/regionalplanung/regionalplan/",
             license="Amtliches Werk (§ 5 UrhG), gemeinfrei", used_for=["Oberzentrum und Mittelzentren"], vintage="LEP 2002")
    count = {s: sum(1 for v in out.values() if v.get("central") == s) for s in LEVEL}
    print("  Zentrale Orte: " + ", ".join(f"{n} {s}" for s, n in count.items()))
    v = out.values()
    print(f"  Grünzüge: Ø {sum(x['green_share'] for x in v) / len(out):.0%} der Fläche, PV-Vorbehalt: {sum(x['pv_ha'] for x in v):.0f} ha in "
          f"{sum(1 for x in v if x['pv_ha'] > 0)} Gemeinden, Siedlungsbereiche: {sum(x['settlement'] == 'Siedlungsbereich' for x in v)}, "
          f"mit Wohnbauschwerpunkt: {sum('housing_focus' in x for x in v)}, "
          f"mit Gewerbeschwerpunkt: {sum('industry_focus' in x for x in v)}")


if __name__ == "__main__":
    main()
