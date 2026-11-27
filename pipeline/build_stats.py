"""Frei verfügbare Statistik → raw/stats_free.json (Schlüssel: AGS der Gemeinde, Kreis-AGS oder "region").

Quellen: BA-Gemeindedaten (Beschäftigte, Pendler), Bundestagswahl 2025 (Wahlbezirke),
VGR der Länder (BIP, Erwerbstätige nach Branchen, verfügbares Einkommen je Kreis).
"""
import json
import warnings

import pandas as pd

from common import RAW, KREISE, register

warnings.filterwarnings("ignore")
out = {}


def put(key, **vals):
    out.setdefault(key, {}).update({k: v for k, v in vals.items() if v is not None and v == v})


# ── BA: Beschäftigte am Wohn- und Arbeitsort, Pendler ───────────────
ba = pd.read_excel(RAW / "gemband_202506.xlsx", sheet_name="Gemeindedaten", header=None, dtype=str, skiprows=9)
ba = ba[ba[0].str.len() == 8]
ba = ba[ba[0].str[:5].isin(KREISE)]
num = lambda v: None if v in (None, "*", "-", "nan") or pd.isna(v) else int(float(v))
for r in ba.itertuples(index=False):
    res, work = num(r[2]), num(r[10])
    put(r[0], emp_res=res, emp_res_foreign=num(r[6]), emp_res_55=num(r[9]), emp_work=work, emp_local=num(r[11]),
        commute_in=num(r[12]), commute_out=num(r[13]), establishments=num(r[14]),
        commute_balance=(num(r[12]) - num(r[13])) if num(r[12]) is not None and num(r[13]) is not None else None)
print(f"  BA: {len(ba)} Gemeinden")

# ── Bundestagswahl 2025, Zweitstimmen je Gemeinde ──────────────────
register("btw25", "https://bundeswahlleiterin.de/dam/jcr/e79a7bd3-0607-4e87-9752-8e601e299e00/btw25_wbz.zip", RAW / "btw25_wbz.zip",
         title="Bundestagswahl 2025, Ergebnisse nach Wahlbezirken", publisher="Die Bundeswahlleiterin",
         homepage="https://bundeswahlleiterin.de/bundestagswahlen/2025/ergebnisse/opendata.html",
         license="© Die Bundeswahlleiterin, Wiesbaden 2025, Nutzung mit Quellenangabe", used_for=["Wahlergebnis", "Wahlbeteiligung"],
         vintage="Wahl vom 23.02.2025")
w = pd.read_csv(RAW / "btw25/btw25_wbz_ergebnisse.csv", sep=";", skiprows=4, dtype=str, encoding="utf-8-sig")
w = w[w.Land == "08"].copy()
w["ags"] = "08" + w.Regierungsbezirk + w.Kreis + w.Gemeinde
w = w[w.ags.str[:5].isin(KREISE)]
parties = {"cdu": "CDU", "afd": "AfD", "spd": "SPD", "gruene": "GRÜNE", "linke": "Die Linke", "fdp": "FDP", "bsw": "BSW", "fw": "FREIE WÄHLER"}
cols = ["Wahlberechtigte (A)", "Wählende (B)", "Gültige - Zweitstimmen"] + [f"{p} - Zweitstimmen" for p in parties.values()]
for c in cols:
    w[c] = pd.to_numeric(w[c], errors="coerce").fillna(0)
g = w.groupby("ags")[cols].sum()


def vote(row):
    valid = row["Gültige - Zweitstimmen"]
    shares = {k: round(row[f"{v} - Zweitstimmen"] / valid, 4) for k, v in parties.items()}
    shares["other"] = round(1 - sum(shares.values()), 4)
    return shares


for ags, row in g.iterrows():
    # Briefwahl ist in BW der Gemeinde zugeordnet; Wahlberechtigte stehen nur bei Urnenbezirken
    put(ags, vote=vote(row), turnout=round(row["Wählende (B)"] / row["Wahlberechtigte (A)"], 4) if row["Wahlberechtigte (A)"] else None,
        voters=int(row["Wahlberechtigte (A)"]))
for k in KREISE:
    s = g[g.index.str[:5] == k].sum()
    put(k, vote=vote(s), turnout=round(s["Wählende (B)"] / s["Wahlberechtigte (A)"], 4))
s = g.sum()
put("region", vote=vote(s), turnout=round(s["Wählende (B)"] / s["Wahlberechtigte (A)"], 4))
print(f"  Wahl: {len(g)} Gemeinden")


# ── VGR der Länder (Kreise) ─────────────────────────────────────────
def vgr(file, sheet, scale=1.0):
    d = pd.read_excel(RAW / file, sheet_name=sheet, header=None)
    hdr = d.iloc[4].tolist()
    years = [(i, int(float(h))) for i, h in enumerate(hdr) if str(h).replace(".0", "").isdigit()]
    res = {}
    for r in d.itertuples(index=False):
        key = str(r[2]).strip()
        if key in KREISE or key == "08":
            for i, y in reversed(years):
                v = r[i]
                if isinstance(v, (int, float)) and v == v:
                    res[key] = (v * scale, y)
                    break
    return res


B1, B2 = "vgrdl_r2b1_bs2025_4.xlsx", "vgrdl_r2b3_bs2025.xlsx"
gdp = vgr(B1, "1.1", 1e6)
gdp_prev = {}
d = pd.read_excel(RAW / B1, sheet_name="1.1", header=None)
yrs = {int(float(h)): i for i, h in enumerate(d.iloc[4].tolist()) if str(h).replace(".0", "").isdigit()}
for r in d.itertuples(index=False):
    if str(r[2]) in KREISE:
        gdp_prev[str(r[2])] = r[yrs[2019]] * 1e6
sectors = {"A": "3.2", "BE": "3.3.1", "C": "3.3.1.1", "F": "3.3.2", "GJ": "3.4.1", "KN": "3.4.2", "OT": "3.4.3"}
workers = {k: vgr(B1, s, 1000) for k, s in sectors.items()}
workers_total = vgr(B1, "3.1", 1000)
gva = {k: vgr(B1, s, 1e6) for k, s in {"A": "2.2", "BE": "2.3.1", "C": "2.3.1.1", "F": "2.3.2", "GJ": "2.4.1", "KN": "2.4.2", "OT": "2.4.3"}.items()}
income = vgr(B2, "2.4")      # verfügbares Einkommen je Einwohner in EUR
for k in list(KREISE) + ["08"]:
    key = "region_bw" if k == "08" else k
    put(key, gdp=round(gdp[k][0]), gdp_year=gdp[k][1], workers=round(workers_total[k][0]),
        workers_by_sector={s: round(workers[s][k][0]) for s in sectors},
        gva_by_sector={s: round(gva[s][k][0]) for s in gva},
        income_per_capita=round(income[k][0]) if k in income else None, income_year=income[k][1] if k in income else None,
        gdp_growth_5y=round(gdp[k][0] / gdp_prev[k] - 1, 4) if k in gdp_prev else None)
reg = {"gdp": sum(out[k]["gdp"] for k in KREISE), "workers": sum(out[k]["workers"] for k in KREISE),
       "gdp_year": gdp["08111"][1]}
reg["workers_by_sector"] = {s: sum(out[k]["workers_by_sector"][s] for k in KREISE) for s in sectors}
reg["gva_by_sector"] = {s: sum(out[k]["gva_by_sector"][s] for k in KREISE) for s in gva}
reg["farm_jobs"] = reg["workers_by_sector"]["A"]
reg["prod_jobs"] = reg["workers_by_sector"]["BE"] + reg["workers_by_sector"]["F"]
put("region", **reg)
for k in KREISE:
    o = out[k]
    put(k, farm_jobs=o["workers_by_sector"]["A"], prod_jobs=o["workers_by_sector"]["BE"] + o["workers_by_sector"]["F"])
print(f"  VGR: BIP Region {reg['gdp'] / 1e9:.1f} Mrd. € ({reg['gdp_year']})")

(RAW / "stats_free.json").write_text(json.dumps(out, ensure_ascii=False))
