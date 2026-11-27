"""Marktstammdatenregister → raw/stats_energy.json (je Gemeinde, Kreis, Region) und Großanlagen in resources.json"""
import json
from collections import defaultdict

from common import RAW, OUT, KREISE

m = json.loads((RAW / "mastr.json").read_text())
cities = {c["id"]: c for c in json.loads((OUT / "cities.json").read_text())}
TYPES = ["solar", "storage", "wind", "biomass", "hydro", "gas"]
out = {}
for ags, c in cities.items():
    g = m["gem"].get(ags, {})
    d = {}
    for t in TYPES:
        n, kw = g.get(t, [0, 0.0])
        d[t] = n
        d[f"{t}_kw"] = kw
    p = c["population"]
    d["solar_pk"] = round(d["solar"] / p * 1000, 1)
    d["storage_pk"] = round(d["storage"] / p * 1000, 1)
    d["solar_w_pc"] = round(d["solar_kw"] * 1000 / p, 1)   # Watt Solarleistung je Einwohner
    big = [u for u in m["large"] if u["gem"] == ags]
    d["large_n"] = len(big)
    d["large_kw"] = round(sum(u["kw"] for u in big), 1)
    out[ags] = d
for k in KREISE:
    out[k] = {t: sum(out[a][t] for a in cities if a.startswith(k)) for t in TYPES + [f"{t}_kw" for t in TYPES]}
reg = {t: sum(out[k][t] for k in KREISE) for t in TYPES + [f"{t}_kw" for t in TYPES]}
out["region"] = {"energy": reg}
(RAW / "stats_energy.json").write_text(json.dumps(out, ensure_ascii=False))

# Großanlagen ab 1 MW je Gemeinde und Art in die Ressourcen-Ebene
res = json.loads((OUT / "resources.json").read_text())
res["items"] = [i for i in res["items"] if not i["type"].startswith("mastr_")]
res["types"] = [t for t in res["types"] if not t["id"].startswith("mastr_")]
NAMES = {"solar": ("mastr_solar", "Solar-Großanlagen", "#f2d14b", "☀"), "wind": ("mastr_wind", "Windkraft", "#a7d3e6", "≋"),
         "biomass": ("mastr_bio", "Biomasse-Anlagen", "#8cc152", "♣"), "storage": ("mastr_storage", "Großspeicher", "#7fd3d6", "▮")}
grp = defaultdict(lambda: [0, 0.0])
for u in m["large"]:
    if u["type"] in NAMES and u["gem"] in cities:
        a = grp[(u["gem"], u["type"])]
        a[0] += 1
        a[1] += u["kw"]
for i, ((ags, t), (n, kw)) in enumerate(sorted(grp.items())):
    c = cities[ags]
    tid, label, col, _ = NAMES[t]
    off = {"solar": (14, 10), "wind": (-14, 10), "biomass": (14, -10), "storage": (-14, -10)}[t]
    res["items"].append({"type": tid, "name": f"{label} {c['name']}", "x": c["x"] + off[0], "y": c["y"] + off[1],
                         "value": round(kw / 1000, 1), "unit": "MW", "detail": f"{n} Anlage{'n' if n > 1 else ''} ab 1 MW (Marktstammdatenregister)", "city": ags})
for t, (tid, label, col, ic) in NAMES.items():
    res["types"].append({"id": tid, "name": label, "category": "energy", "icon": ic, "color": col, "unit": "MW",
                         "description": f"{label} ab 1 MW je Gemeinde, summiert aus dem Marktstammdatenregister. Standorte sind dort nicht öffentlich, das Symbol steht daher beim Ortskern."})
    vs = [i for i in res["items"] if i["type"] == tid]
    res["summary"][tid] = {"count": len(vs), "value": round(sum(i["value"] for i in vs), 1), "unit": "MW"}
res["sources"] = sorted(set(res.get("sources", []) + ["mastr"]))
(OUT / "resources.json").write_text(json.dumps(res, ensure_ascii=False, separators=(",", ":")))
print(f"  Region: {reg['solar']:,} Solaranlagen ({reg['solar_kw'] / 1000:,.0f} MW), {reg['storage']:,} Speicher, "
      f"{reg['wind']} Windräder ({reg['wind_kw'] / 1000:.0f} MW); {len(grp)} Großanlagen-Gruppen")
