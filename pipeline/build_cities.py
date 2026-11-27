"""Baut cities.json (179 Gemeinden), kreise.json und region.json.

Basis: VG250 (Name, Lage), GV-ISys (Einwohner, Fläche). Weitere Kennzahlen werden aus
raw/stats_*.json eingemischt, sofern build_stats.py sie erzeugt hat.
"""
import glob
import json

import geopandas as gpd
import numpy as np
import pandas as pd
from pyproj import Transformer

import hexgrid as H
from common import RAW, OUT, KREISE, KREIS_KURZ, write_json

T = Transformer.from_crs(4326, 25832, always_xy=True)


def load_gv():
    d = pd.read_excel(RAW / "31122024_Auszug_GV.xlsx", sheet_name=1, header=None, skiprows=6, dtype=str)
    d = d[d[0] == "60"].copy()
    d["ags"] = d[2] + d[3] + d[4] + d[6]
    d = d[d.ags.str[:5].isin(KREISE)]
    num = lambda s: pd.to_numeric(s.str.replace(",", ".").str.replace(" ", ""), errors="coerce")
    return pd.DataFrame({
        "ags": d.ags, "area_km2": num(d[8]), "population": num(d[9]).astype(int),
        "male": num(d[10]), "female": num(d[11]), "plz": d[13], "urban": d[18],
    }).set_index("ags")


def main():
    world = json.loads((OUT / "world.json").read_text())
    gem_cells = np.array(world["gem"])
    gpk = glob.glob(str(RAW / "vg250/**/DE_VG250.gpkg"), recursive=True)[0]
    pk = gpd.read_file(gpk, layer="vg250_pk").set_index("AGS")
    gem = gpd.read_file(gpk, layer="vg250_gem")
    gem = gem[(gem.GF == 4)].set_index("AGS")
    gv = load_gv()
    extra = {}
    for f in sorted(RAW.glob("stats_*.json")):
        for ags, vals in json.loads(f.read_text()).items():
            extra.setdefault(ags, {}).update(vals)

    cities = []
    for i, ags in enumerate(world["gemeinden"]):
        p = pk.loc[ags]
        e, n = T.transform(p.LON_DEZ, p.LAT_DEZ)
        x, y = H.en_to_px(e, n)
        cells = np.flatnonzero(gem_cells == i).tolist()
        cell = int(H.en_to_cell(e, n))
        if cell not in cells:  # Ortsmitte liegt auf fremdem Hex → nächstgelegenen eigenen Hex nehmen
            cx, cy = H.centers_px()
            cell = min(cells, key=lambda c: (cx[c] - x) ** 2 + (cy[c] - y) ** 2)
        g = gv.loc[ags]
        bez = gem.loc[ags].BEZ
        c = {
            "id": ags, "name": gem.loc[ags].GEN, "type": bez, "kreis": list(KREISE).index(ags[:5]),
            "capital": ags == "08111000",
            "x": round(float(x), 1), "y": round(float(y), 1), "cell": cell, "cells": cells,
            "population": int(g.population), "area_km2": float(g.area_km2),
            "density": round(g.population / g.area_km2, 1), "female_share": round(g.female / g.population, 4),
            "plz": g.plz,
        }
        c.update(extra.get(ags, {}))
        cities.append(c)

    # Ränge
    order = sorted(cities, key=lambda c: -c["population"])
    for r, c in enumerate(order, 1):
        c["rank_pop"] = r
    for key in ("gdp", "tax_power", "growth"):
        have = [c for c in cities if c.get(key) is not None]
        for r, c in enumerate(sorted(have, key=lambda c: -c[key]), 1):
            c[f"rank_{key}"] = r

    # Kreise und Region aggregieren
    def agg(cs):
        out = {"population": sum(c["population"] for c in cs), "area_km2": round(sum(c["area_km2"] for c in cs), 1),
               "gemeinden": len(cs)}
        out["density"] = round(out["population"] / out["area_km2"], 1)
        for k in ("employed", "students", "overnights", "trade_tax", "farm_jobs", "prod_jobs"):
            vals = [c.get(k) for c in cs if c.get(k) is not None]
            if vals:
                out[k] = sum(vals)
        return out

    kreise = []
    for k, (ags, name) in enumerate(KREISE.items()):
        cs = [c for c in cities if c["kreis"] == k]
        seat = {"08111": "08111000", "08115": "08115003", "08116": "08116019", "08117": "08117026",
                "08118": "08118048", "08119": "08119079"}[ags]
        kreise.append({"ags": ags, "name": name, "short": KREIS_KURZ[ags], "seat": seat, **agg(cs),
                       **extra.get(ags, {})})
    region = {"name": "Region Stuttgart", **agg(cities), **extra.get("region", {})}
    write_json("cities.json", cities)
    write_json("kreise.json", kreise)
    write_json("region.json", region)
    print(f"  {len(cities)} Gemeinden, {region['population']:,} Einwohner")


if __name__ == "__main__":
    main()
