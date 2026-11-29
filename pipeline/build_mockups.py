"""Daten für die Darstellungs-Mockups → mockups/data/atlas.json

Gemeindeflächen aus VG250 (vereinfacht, als SVG-Pfade in einem 1000 px breiten Rahmen),
Kreisgrenzen, ausgewählte Kennzahlen je Gemeinde und Pendlerströme.
"""
import glob
import json

import geopandas as gpd

from common import RAW, OUT, ROOT

KEYS = {
    "population": "Einwohner", "density": "Einwohner je km²", "growth": "Bevölkerungswachstum",
    "age_mean": "Durchschnittsalter", "foreign_share": "Ausländeranteil",
    "trade_tax_pc": "Gewerbesteuer je Einwohner", "income_tax_pc": "Einkommensteuer je Einwohner",
    "tax_power_pc": "Steuerkraft je Einwohner", "share_prod": "Anteil Produzierendes Gewerbe",
    "share_serv": "Anteil Dienstleistungen", "rent_m2": "Nettokaltmiete je m²", "owner_share": "Eigentümerquote",
    "solar_w_pc": "Solarleistung je Einwohner", "unemployed_pk": "Arbeitslose je 1.000 EW",
    "commute_balance": "Pendlersaldo", "emp_work": "Arbeitsplätze", "trade_tax_change": "Veränderung Gewerbesteuer",
}

cities = json.loads((OUT / "cities.json").read_text())
kreise = json.loads((OUT / "kreise.json").read_text())
com = json.loads((OUT / "commuters.json").read_text())
ids = {c["id"] for c in cities}

gpk = glob.glob(str(RAW / "vg250/**/DE_VG250.gpkg"), recursive=True)[0]
gem = gpd.read_file(gpk, layer="vg250_gem")
gem = gem[gem["AGS"].isin(ids) & (gem["GF"] == 4)].dissolve(by="AGS").reset_index()
gem["geometry"] = gem.geometry.simplify(60, preserve_topology=True)
kr = gem.assign(k=gem["AGS"].str[:5]).dissolve(by="k").reset_index()
kr["geometry"] = kr.geometry.simplify(80)

minx, miny, maxx, maxy = gem.total_bounds
W = 1000.0
s = W / (maxx - minx)
H = round((maxy - miny) * s, 1)


def tr(x, y):
    return round((x - minx) * s, 1), round((maxy - y) * s, 1)


def path(geom):
    polys = geom.geoms if geom.geom_type == "MultiPolygon" else [geom]
    out = []
    for p in polys:
        for ring in [p.exterior, *p.interiors]:
            pts = [tr(x, y) for x, y in ring.coords]
            out.append("M" + "L".join(f"{x},{y}" for x, y in pts) + "Z")
    return "".join(out)


geo = {r.AGS: r.geometry for r in gem.itertuples()}
rows = []
for c in cities:
    g = geo[c["id"]]
    cx, cy = tr(g.representative_point().x, g.representative_point().y)
    v = c.get("vote") or {}
    win = max(v, key=v.get) if v else None
    rows.append({"id": c["id"], "name": c["name"], "kreis": c["id"][:5], "profile": c.get("profile"),
                 "cx": cx, "cy": cy, "d": path(g), "winner": win,
                 "gruene": v.get("gruene"), "afd": v.get("afd"), "cdu": v.get("cdu"),
                 "tts": c.get("trade_tax_series", {}).get("values"),
                 **{k: c.get(k) for k in KEYS}})

routes = [r for r in com["routes"] if r["from"] in ids and r["to"] in ids]
doc = {"width": W, "height": H, "keys": KEYS, "kreise": [{"ags": k["ags"], "name": k["name"], "short": k["short"],
       "d": path(kr.set_index("k").geometry[k["ags"]])} for k in kreise],
       "gemeinden": rows, "routes": routes, "tts_years": cities[0]["trade_tax_series"]["years"]}
p = ROOT / "mockups" / "data" / "atlas.json"
p.parent.mkdir(parents=True, exist_ok=True)
p.write_text(json.dumps(doc, ensure_ascii=False, separators=(",", ":")))
print(f"  {len(rows)} Gemeinden, {len(routes)} Pendlerströme, {p.stat().st_size / 1024:.0f} KB, {W:.0f}×{H:.0f}")
