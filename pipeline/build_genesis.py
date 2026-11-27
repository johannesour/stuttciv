"""Regionaldatenbank-Tabellen (raw/genesis/*.csv) → raw/stats_genesis.json

Schlüssel: AGS der Gemeinde (8-stellig), Kreis-AGS (5-stellig) oder "region".
"""
import json

import pandas as pd

from common import RAW, KREISE, OUT

G = RAW / "genesis"
gv = {c["id"]: c for c in json.loads((OUT / "cities.json").read_text())}
out = {}


def put(key, **vals):
    out.setdefault(key, {}).update({k: v for k, v in vals.items() if v is not None and v == v})


def read(name):
    d = pd.read_csv(G / f"{name}.csv", sep=";", dtype=str, encoding="utf-8-sig")
    d["v"] = pd.to_numeric(d["value"].str.replace(",", "."), errors="coerce")   # „-“, „.“, „x“ → NaN
    d["key"] = d["1_variable_attribute_code"]
    return d


# ── Bevölkerung 2022 → 2025 ────────────────────────────────────────────
b = read("12411-01-01-5")
b = b[b["2_variable_attribute_code"].isna()]          # Insgesamt
years = sorted(b.time.unique())
y0, y1 = years[0], years[-1]
piv = b.pivot_table(index="key", columns="time", values="v", aggfunc="first")
for key, r in piv.iterrows():
    if r.get(y0) and r.get(y1):
        put(key, pop_latest=int(r[y1]), pop_latest_date=y1, growth=round(r[y1] / r[y0] - 1, 4), growth_from=y0)
print(f"  Bevölkerung {y0} → {y1}: {len(piv)} Einheiten")

# ── Realsteuern 2024 ───────────────────────────────────────────────────
s = read("71231-01-03-5")
SP = {"STNW03": "trade_tax", "STNW13": "income_tax", "STNW09": "trade_tax_rate", "STNW15": "tax_power", "STNW08": "property_tax_rate"}
s = s[s.value_variable_code.isin(SP)]
for (key, code), v in s.groupby(["key", "value_variable_code"]).v.first().items():
    put(key, **{SP[code]: v})
tax_year = s.time.iloc[0]

# ── Flächennutzung 31.12.2024 ──────────────────────────────────────────
f = read("33111-01-03-5")
f = f[f.value_variable_code == "FLC005"]
FL = {None: "area_ha", "ADVTN1": "land_settlement", "ADVTN2": "land_traffic", "ADVTN3": "land_vegetation", "ADVTN4": "land_water"}
for key, grp in f.groupby("key"):
    tot = grp[grp["2_variable_attribute_code"].isna()].v
    if tot.empty or not tot.iloc[0]:
        continue
    tot = tot.iloc[0]
    vals = {}
    for code, name in FL.items():
        if code is None:
            continue
        x = grp[grp["2_variable_attribute_code"] == code].v
        if not x.empty and x.iloc[0] == x.iloc[0]:
            vals[name] = round(x.iloc[0] / tot, 4)
    put(key, **vals)

# ── Arbeitslose 2025 (Jahresdurchschnitt) ──────────────────────────────
a = read("13211-01-03-5")
tot = a[a["2_variable_attribute_code"].isna()]
for key, v in tot.groupby("key").v.first().items():
    put(key, unemployed=v)
for code, name in (("ARBEITSLOS05", "unemployed_long"), ("ARBEITSLOS08", "unemployed_foreign")):
    for key, v in a[a["2_variable_attribute_code"] == code].groupby("key").v.first().items():
        put(key, **{name: v})
unemp_year = a.time.iloc[0]

# ── Tourismus 2024 ─────────────────────────────────────────────────────
t = read("45412-01-03-5")
TP = {"GAST02": "overnights", "GAST01": "arrivals", "GAST05": "beds"}
for (key, code), v in t[t.value_variable_code.isin(TP)].groupby(["key", "value_variable_code"]).v.first().items():
    put(key, **{TP[code]: v})

# ── Studierende WS 2024/25 (Kreise) ────────────────────────────────────
st = read("21311-01-01-4")
st = st[st["2_variable_attribute_code"].isin(["GESM", "GESW"]) & (st["3_variable_attribute_code"] == "INSGESAMT") & (st["4_variable_attribute_code"] == "INSGESAMT")]
for key, v in st.groupby("key").v.sum().items():
    put(key, students=int(v))

# ── Kennzahlen je Einwohner und Region ─────────────────────────────────
for key, o in out.items():
    if o.get("land_settlement") is not None and o.get("land_traffic") is not None:
        o["land_built"] = round(o["land_settlement"] + o["land_traffic"], 4)
for ags, c in gv.items():
    o = out.get(ags, {})
    p = c["population"]
    for k in ("trade_tax", "income_tax", "tax_power", "overnights"):
        if o.get(k) is not None:
            put(ags, **{f"{k}_pc": round(o[k] / p, 2)})
    if o.get("unemployed") is not None:
        put(ags, unemployed_pk=round(o["unemployed"] / p * 1000, 2))
reg = {}
for k in ("trade_tax", "income_tax", "unemployed", "overnights", "students"):
    vals = [out.get(x, {}).get(k) for x in KREISE]
    if all(v is not None for v in vals):
        reg[k] = sum(vals)
pop = sum(c["population"] for c in gv.values())
reg["unemployed_pk"] = round(reg["unemployed"] / pop * 1000, 2)
for k in KREISE:
    pk = sum(c["population"] for a_, c in gv.items() if a_.startswith(k))
    put(k, unemployed_pk=round(out[k]["unemployed"] / pk * 1000, 2))
put("region", **reg, tax_year=tax_year, unemp_year=unemp_year)
(RAW / "stats_genesis.json").write_text(json.dumps(out, ensure_ascii=False))
st = out["08111000"]
print(f"  Stuttgart: {st.get('pop_latest'):,} EW ({st.get('pop_latest_date')}), Wachstum {st.get('growth'):+.1%}, "
      f"Gewerbesteuer {st.get('trade_tax', 0) / 1e6:.0f} Mio. €, Übernachtungen {st.get('overnights', 0):,.0f}, "
      f"Arbeitslose {st.get('unemployed', 0):,.0f}, Siedlung {st.get('land_settlement', 0):.0%}")
print(f"  Region: Studierende {reg.get('students', 0):,.0f}, Übernachtungen {reg.get('overnights', 0):,.0f}, "
      f"Arbeitslose je 1.000 EW {reg['unemployed_pk']:.1f}")
