"""Zentrale Orte je Gemeinde → raw/stats_regionalplan.json

Unter- und Kleinzentren legt der Regionalplan fest (Ziel der Raumordnung). Sie kommen als Punkte
(RP_ZentralerOrt) aus dem XPlanung-Datensatz und werden per Punkt-in-Polygon den Gemeinden (VG250)
zugeordnet. Ober- und Mittelzentren legt der Landesentwicklungsplan 2002 fest. Der Regionalplan
übernimmt sie nur nachrichtlich, im XPlanung-Datensatz fehlen sie. Sie stehen deshalb in
zentrale_orte_lep.csv (abgeglichen mit der Raumnutzungskarte des Verbands Region Stuttgart).
"""
import csv
import glob
import json
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path

import geopandas as gpd
from shapely.geometry import Point

from common import RAW, KREISE, register

NS = {"xplan": "http://www.xplanung.de/xplangml/6/0", "gml": "http://www.opengis.net/gml/3.2"}
# XPlanung 6.0, RP_ZentralerOrtTypen
TYP = {"1000": "Oberzentrum", "2000": "Mittelzentrum", "3001": "Unterzentrum", "4000": "Kleinzentrum"}
LEVEL = {"Oberzentrum": 1, "Mittelzentrum": 2, "Unterzentrum": 3, "Kleinzentrum": 4}
LEP_CSV = Path(__file__).with_name("zentrale_orte_lep.csv")
# Die Punkte sind Kartensymbole, nicht Ortsmitten. Dieses Symbol liegt 335 m jenseits der Grenze in Salach.
# Es ist dasselbe Objekt (gleiche Reihenfolge), das die Raumnutzungskarte des Verbands als Eislingen/Fils führt.
KORREKTUR = {"RP_ZentralerOrt_pt_8112_811_35": "Eislingen/Fils"}


def xplan_points():
    with zipfile.ZipFile(RAW / "regionalplan_stuttgart_xplan.zip") as z:
        name = next(n for n in z.namelist() if n.endswith(".xml"))
        with z.open(name) as f:
            for _, el in ET.iterparse(f):
                if el.tag != f"{{{NS['xplan']}}}RP_ZentralerOrt":
                    continue
                typ = el.findtext("xplan:typ", namespaces=NS)
                e, n = map(float, el.findtext(".//gml:pos", namespaces=NS).split())
                yield el.get(f"{{{NS['gml']}}}id"), typ, Point(e, n)
                el.clear()


def main():
    gpk = glob.glob(str(RAW / "vg250/**/DE_VG250.gpkg"), recursive=True)[0]
    gem = gpd.read_file(gpk, layer="vg250_gem")
    gem = gem[(gem.GF == 4) & gem.AGS.str[:5].isin(KREISE)].set_index("AGS")
    assert gem.crs.to_epsg() == 25832, gem.crs
    by_name = {n: a for a, n in gem.GEN.items()}

    out = {}
    for gid, typ, pt in xplan_points():
        if typ not in TYP:
            raise SystemExit(f"Unbekannter Zentralort-Typ {typ} ({gid})")
        if gid in KORREKTUR:
            ags = by_name[KORREKTUR[gid]]
        else:
            hit = gem[gem.contains(pt)]
            if len(hit) != 1:
                raise SystemExit(f"{gid}: liegt in {len(hit)} Gemeinden")
            ags = hit.index[0]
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
    (RAW / "stats_regionalplan.json").write_text(json.dumps(out, ensure_ascii=False))
    register("lep_bw", "https://www.region-stuttgart.org/de/bereiche-aufgaben/regionalplanung/regionalplan/", LEP_CSV,
             title="Landesentwicklungsplan Baden-Württemberg 2002: Ober- und Mittelzentren (nachrichtlich im Regionalplan Stuttgart)",
             publisher="Land Baden-Württemberg, Landesentwicklungsplan 2002",
             homepage="https://www.region-stuttgart.org/de/bereiche-aufgaben/regionalplanung/regionalplan/",
             license="Amtliches Werk (§ 5 UrhG), gemeinfrei", used_for=["Oberzentrum und Mittelzentren"], vintage="LEP 2002")
    count = {s: sum(1 for v in out.values() if v["central"] == s) for s in LEVEL}
    print("  Zentrale Orte: " + ", ".join(f"{n} {s}" for s, n in count.items()))


if __name__ == "__main__":
    main()
