"""Zensus-2022-Gitterdaten (100 m) → Werte je Hex und je Gemeinde.

Mittelwerte (Alter, Miete, Quoten) werden mit der Einwohnerzahl der 100-m-Zelle gewichtet;
Zählwerte (Religion, Heizenergie) werden aufsummiert. Geheimgehaltene Zellen („–“) fallen weg.
Ergebnis: raw/stats_zensus.json (je Gemeinde) und raw/zensus_hex.json (je Hex).
"""
import io
import json
import zipfile

import numpy as np
import pandas as pd
from pyproj import Transformer

import hexgrid as H
from common import RAW, OUT

world = json.loads((OUT / "world.json").read_text())
cities = json.loads((OUT / "cities.json").read_text())
GEM = np.array(world["gem"])
OWNER = np.array(world["owner"])

# BBox der Welt in EPSG:3035
T = Transformer.from_crs(25832, 3035, always_xy=True)
T_BACK = Transformer.from_crs(3035, 25832, always_xy=True)
xs, ys = T.transform([H.E_MIN, H.E_MAX, H.E_MIN, H.E_MAX], [H.N_MIN, H.N_MIN, H.N_MAX, H.N_MAX])
X0, X1, Y0, Y1 = min(xs) - 200, max(xs) + 200, min(ys) - 200, max(ys) + 200


def load(zipname, cols, dash_zero=True):
    z = zipfile.ZipFile(RAW / "zensus" / f"{zipname}.zip")
    name = next(n for n in z.namelist() if n.endswith("_100m-Gitter.csv"))
    parts = []
    with z.open(name) as f:
        for ch in pd.read_csv(io.TextIOWrapper(f, encoding="latin1"), sep=";", usecols=["x_mp_100m", "y_mp_100m", *cols],
                              dtype=str, chunksize=1_000_000):
            x = ch.x_mp_100m.astype(int); y = ch.y_mp_100m.astype(int)
            ch = ch[(x >= X0) & (x <= X1) & (y >= Y0) & (y <= Y1)]
            parts.append(ch)
    d = pd.concat(parts)
    for c in cols:
        v = d[c].str.strip()
        if dash_zero:   # „–“ = genau Null oder auf Null geändert (Datensatzbeschreibung)
            v = v.replace({"\x96": "0", "\u00e2\x80\x93": "0", "–": "0"})
        d[c] = pd.to_numeric(v.str.replace(",", ".", regex=False), errors="coerce")
    e, n = T_BACK.transform(d.x_mp_100m.astype(int).values, d.y_mp_100m.astype(int).values)
    d["cell"] = H.en_to_cell(e, n)
    d = d[d.cell >= 0]
    print(f"  {zipname}: {len(d):,} Zellen in der Region")
    return d.set_index(["x_mp_100m", "y_mp_100m"])


pop = load("Zensus2022_Bevoelkerungszahl", ["Einwohner"])
print(f"  Einwohner im Gitter (Region): {int(pop.Einwohner[pop.cell.map(lambda c: OWNER[c] >= 0)].sum()):,}")

# Mittelwerte, gewichtet mit Einwohnern
# key: (Datei, Spalte, Teiler, „–“ als 0?, Gewicht)  Gewicht: "pop" Einwohner, "dw" Mietwohnungen
MEANS = {
    "age_mean": ("Durchschnittsalter_in_Gitterzellen", "Durchschnittsalter", 1, False, "pop"),
    "rent_m2": ("Durchschnittliche_Nettokaltmiete_und_Anzahl_der_Wohnungen", "durchschnMieteQM", 1, False, "dw"),
    "owner_share": ("Eigentuemerquote_in_Gitterzellen", "Eigentuemerquote", 100, True, "pop"),
    "vacancy": ("Leerstandsquote_in_Gitterzellen", "Leerstandsquote", 100, True, "pop"),
    "o65_share": ("Anteil_ab_65-jaehrige_in_Gitterzellen", "AnteilUeber65", 100, True, "pop"),
    "u18_share": ("Anteil_unter_18-jaehrige_in_Gitterzellen", "AnteilUnter18", 100, True, "pop"),
    "foreign_share": ("Auslaenderanteil_in_Gitterzellen", "AnteilAuslaender", 100, True, "pop"),
    "space_pp": ("Durchschnittliche_Wohnflaeche_je_Bewohner_in_Gitterzellen", "durchschnFlaechejeBew", 1, False, "pop"),
}
N = H.N
hexv, gemv = {}, {}
gi = lambda cells: GEM[cells]
for key, (zipname, col, div, dz, wt) in MEANS.items():
    cols = [col, "AnzahlWohnungen"] if wt == "dw" else [col]
    d = load(zipname, cols, dash_zero=dz).join(pop[["Einwohner"]], how="left")
    d = d[d[col].notna()]
    w = (d.AnzahlWohnungen.fillna(1) if wt == "dw" else d.Einwohner.fillna(1)).clip(lower=1).values
    v = d[col].values / div
    c = d.cell.values.astype(int)
    num = np.bincount(c, v * w, N); den = np.bincount(c, w, N)
    hexv[key] = np.where(den > 0, num / np.maximum(den, 1e-9), np.nan)
    g = gi(c); ok = g >= 0
    gnum = np.bincount(g[ok], (v * w)[ok], len(cities)); gden = np.bincount(g[ok], w[ok], len(cities))
    gemv[key] = np.where(gden > 0, gnum / np.maximum(gden, 1e-9), np.nan)

# Zählwerte
rel = load("Religion", ["Insgesamt_Bevoelkerung", "Roemisch_katholisch", "Evangelisch", "Sonstige_keine_ohneAngabe"])
en = load("Zensus2022_Energietraeger", ["Insgesamt_Energietraeger", "Gas", "Heizoel", "Solar_Geothermie_Waermepumpen", "Fernwaerme", "Holz_Holzpellets"])


def shares(d, total, parts, prefix):
    c = d.cell.values.astype(int); g = gi(c); ok = g >= 0
    # Nenner: Summe der veröffentlichten Teilwerte (geheimgehaltene Teile fehlen sonst nur im Zähler)
    t = d[parts].fillna(0).sum(axis=1).values
    for p in parts:
        v = d[p].fillna(0).values
        hexv[f"{prefix}{p}"] = np.where(np.bincount(c, t, N) > 0, np.bincount(c, v, N) / np.maximum(np.bincount(c, t, N), 1), np.nan)
        gemv[f"{prefix}{p}"] = np.bincount(g[ok], v[ok], len(cities)) / np.maximum(np.bincount(g[ok], t[ok], len(cities)), 1)


shares(rel, "Insgesamt_Bevoelkerung", ["Roemisch_katholisch", "Evangelisch", "Sonstige_keine_ohneAngabe"], "rel_")
shares(en, "Insgesamt_Energietraeger", ["Gas", "Heizoel", "Solar_Geothermie_Waermepumpen", "Fernwaerme", "Holz_Holzpellets"], "heat_")

RENAME = {"rel_Roemisch_katholisch": "rk_share", "rel_Evangelisch": "ev_share", "rel_Sonstige_keine_ohneAngabe": "none_share",
          "heat_Gas": "heat_gas", "heat_Heizoel": "heat_oil", "heat_Solar_Geothermie_Waermepumpen": "heat_pump",
          "heat_Fernwaerme": "heat_district", "heat_Holz_Holzpellets": "heat_wood"}
hexv = {RENAME.get(k, k): v for k, v in hexv.items()}
gemv = {RENAME.get(k, k): v for k, v in gemv.items()}

# Hex-Werte nur innerhalb der Region; Gemeinde-Werte als stats-Datei
r = lambda a, nd: [None if (not np.isfinite(x) or OWNER[i] < 0) else round(float(x), nd) for i, x in enumerate(a)]
(RAW / "zensus_hex.json").write_text(json.dumps({k: r(v, 4) for k, v in hexv.items()}))
stats = {}
for i, c in enumerate(cities):
    stats[c["id"]] = {k: (round(float(v[i]), 4) if np.isfinite(v[i]) else None) for k, v in gemv.items()}
(RAW / "stats_zensus.json").write_text(json.dumps(stats, ensure_ascii=False))
st = stats["08111000"]
print(f"  Stuttgart: Alter {st['age_mean']:.1f}, Miete {st['rent_m2']:.2f} €/m², Eigentum {st['owner_share']:.0%}, "
      f"Leerstand {st['vacancy']:.1%}, ev {st['ev_share']:.0%}, rk {st['rk_share']:.0%}, Wärmepumpe {st['heat_pump']:.0%}")
