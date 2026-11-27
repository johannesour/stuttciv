"""Wirtschaft: Branchenprofil je Gemeinde, Gewerbesteuer-Zeitreihe, Kreisdaten zu Insolvenzen,
Gewerbeanzeigen, Niederlassungen und Industrie → raw/stats_economy.json
"""
import json
import math

import pandas as pd

from common import RAW, KREISE, OUT

G = RAW / "genesis"
cities = {c["id"]: c for c in json.loads((OUT / "cities.json").read_text())}
sec = json.loads((RAW / "stats_sectors.json").read_text())
out = {}


def put(key, **vals):
    out.setdefault(key, {}).update({k: v for k, v in vals.items() if v is not None and (not isinstance(v, float) or v == v)})


def read(name):
    d = pd.read_csv(G / f"{name}.csv", sep=";", dtype=str, encoding="utf-8-sig")
    d["v"] = pd.to_numeric(d["value"].str.replace(",", "."), errors="coerce")
    d["key"] = d["1_variable_attribute_code"]
    return d


# ── Branchenprofil je Gemeinde (Arbeitsort, 30.06.2024) ───────────────
tot = {k: sum(s.get(k, 0) for s in sec.values() if all(x in s for x in ("sec_prod", "sec_trade", "sec_serv"))) for k in ("sec_prod", "sec_trade", "sec_serv")}
T = sum(tot.values())
reg_share = {k: v / T for k, v in tot.items()}
PROFILE = ["Werkbank", "Handel & Logistik", "Dienstleistung", "Gemischt"]
for ags, s in sec.items():
    w = s.get("svb_work_2024")
    if not w:
        continue
    d = {}
    if all(k in s for k in ("sec_prod", "sec_trade", "sec_serv")):
        sh = {k: s[k] / w for k in ("sec_prod", "sec_trade", "sec_serv")}
        lq = {k: sh[k] / reg_share[k] for k in sh}
        d.update(share_prod=round(sh["sec_prod"], 4), share_trade=round(sh["sec_trade"], 4), share_serv=round(sh["sec_serv"], 4),
                 lq_prod=round(lq["sec_prod"], 3), lq_trade=round(lq["sec_trade"], 3), lq_serv=round(lq["sec_serv"], 3))
        top = max(lq, key=lq.get)
        d["profile"] = PROFILE[["sec_prod", "sec_trade", "sec_serv"].index(top)] if lq[top] >= 1.2 else PROFILE[3]
    if s.get("svb_parttime") is not None:
        d["parttime_share"] = round(s["svb_parttime"] / w, 4)
    if s.get("svb_apprentices") is not None:
        d["apprentice_share"] = round(s["svb_apprentices"] / w, 4)
    if s.get("svb_women") is not None:
        d["women_share_jobs"] = round(s["svb_women"] / w, 4)
    put(ags, **d)
print(f"  Branchenprofil: Region {', '.join(f'{k[4:]} {v:.0%}' for k, v in reg_share.items())}")

# ── Gewerbesteuer-Zeitreihe 2016–2024 je Gemeinde ─────────────────────
t = read("71231-01-03-5_reihe")
t = t[t.value_variable_code == "STNW03"]
for key, grp in t.groupby("key"):
    ser = grp.set_index("time").v.sort_index()
    ser = ser[ser.notna()]
    if len(ser) < 5:
        continue
    vals = [round(float(x)) for x in ser.values]
    mean = sum(vals) / len(vals)
    sd = math.sqrt(sum((x - mean) ** 2 for x in vals) / len(vals))
    d = {"trade_tax_series": {"years": [int(y) for y in ser.index], "values": vals},
         "trade_tax_cv": round(sd / mean, 3) if mean > 0 else None}
    if "2019" in ser.index and "2024" in ser.index and ser["2019"] > 0:
        d["trade_tax_change"] = round(ser["2024"] / ser["2019"] - 1, 4)
    put(key, **d)

# ── Kreise: Insolvenzen, Gewerbeanzeigen, Niederlassungen, Industrie ──
ins = read("52411-02-01-4")
ins_tot = ins[(ins.value_variable_code == "ISV006") & ins["2_variable_attribute_code"].isna()]
for key, grp in ins_tot.groupby("key"):
    s = grp.set_index("time").v.sort_index()
    put(key, insolvency_series={"years": [int(y) for y in s.index], "values": [int(x) for x in s.values]}, insolvencies=int(s.iloc[-1]), insolvency_year=s.index[-1])
emp = ins[(ins.value_variable_code == "ISVNW1")]
for key, grp in emp.groupby("key"):
    s = grp.set_index("time").v.sort_index()
    put(key, insolvency_jobs=int(s.iloc[-1]))

gw = read("52311-01-04-4")
for code, name in (("GEW011", "registrations"), ("GEW013", "deregistrations")):
    x = gw[(gw.value_variable_code == code) & gw["2_variable_attribute_code"].isna()]
    for key, grp in x.groupby("key"):
        s = grp.set_index("time").v.sort_index()
        put(key, **{f"{name}_series": {"years": [int(y) for y in s.index], "values": [int(v) for v in s.values]}, name: int(s.iloc[-1]), "gew_year": s.index[-1]})
bg = gw[(gw.value_variable_code == "GEW011") & (gw["2_variable_attribute_label"] == "Betriebsgründungen")]
for key, grp in bg.groupby("key"):
    s = grp.set_index("time").v.sort_index()
    put(key, business_foundings=int(s.iloc[-1]))

nl = read("52111-02-01-4")
for key, grp in nl.groupby("key"):
    rows = {r["2_variable_attribute_label"]: int(r.v) for _, r in grp.iterrows() if r.v == r.v}
    total = next((v for k, v in rows.items() if k.startswith("Insgesamt")), None)
    rows = {k: v for k, v in rows.items() if not k.startswith("Insgesamt")}
    put(key, establishments_wz=dict(sorted(rows.items(), key=lambda kv: -kv[1])), establishments_total=total)
size = read("52111-01-02-4")
for key, grp in size.groupby("key"):
    rows = {r["2_variable_attribute_label"]: int(r.v) for _, r in grp.iterrows() if r.v == r.v and r["2_variable_attribute_label"] != "Insgesamt"}
    put(key, establishments_size=rows)

ind = read("42111-01-04-4")
for (key, code), v in ind.groupby(["key", "value_variable_code"]).v.first().items():
    put(key, **{{"BETR01": "industry_plants", "ERW012": "industry_staff", "ENTGEL": "industry_wages_k"}[code]: v})
um = read("42111-04-02-4")
for (key, code), v in um.groupby(["key", "value_variable_code"]).v.first().items():
    put(key, **{{"UMS002": "industry_revenue_k", "UMSN3": "industry_export_k"}[code]: v})
for k in KREISE:
    o = out.get(k, {})
    if o.get("industry_revenue_k") and o.get("industry_export_k"):
        o["export_quota"] = round(o["industry_export_k"] / o["industry_revenue_k"], 4)

# Region
reg = {}
for f in ("insolvencies", "insolvency_jobs", "registrations", "deregistrations", "business_foundings", "industry_plants",
          "industry_staff", "industry_revenue_k", "industry_export_k", "establishments_total"):
    vals = [out.get(k, {}).get(f) for k in KREISE]
    if all(v is not None for v in vals):
        reg[f] = sum(vals)
if reg.get("industry_revenue_k") and reg.get("industry_export_k"):
    reg["export_quota"] = round(reg["industry_export_k"] / reg["industry_revenue_k"], 4)
for f in ("insolvency_series", "registrations_series", "deregistrations_series"):
    ser = [out[k][f] for k in KREISE if f in out.get(k, {})]
    if len(ser) == 6 and all(s["years"] == ser[0]["years"] for s in ser):
        reg[f] = {"years": ser[0]["years"], "values": [sum(s["values"][i] for s in ser) for i in range(len(ser[0]["years"]))]}
wz = {}
for k in KREISE:
    for name, v in out.get(k, {}).get("establishments_wz", {}).items():
        wz[name] = wz.get(name, 0) + v
reg["establishments_wz"] = dict(sorted(wz.items(), key=lambda kv: -kv[1]))
ts = [out.get(a, {}).get("trade_tax_series") for a in cities]
ts = [s for s in ts if s]
years = ts[0]["years"]
reg["trade_tax_series"] = {"years": years, "values": [sum(s["values"][s["years"].index(y)] for s in ts if y in s["years"]) for y in years]}
reg["sector_shares"] = {k[4:]: round(v, 4) for k, v in reg_share.items()}
reg["gew_year"] = out["08111"].get("gew_year")
reg["insolvency_year"] = out["08111"].get("insolvency_year")
put("region", **reg)

(RAW / "stats_economy.json").write_text(json.dumps(out, ensure_ascii=False))
r = out["region"]
print(f"  Region: {r['insolvencies']} Unternehmensinsolvenzen, {r['registrations']:,} Gewerbeanmeldungen, "
      f"{r['industry_staff']:,.0f} Industriebeschäftigte, Exportquote {r.get('export_quota')}")
print(f"  Gewerbesteuer Region: {dict(zip(years, [round(v / 1e9, 2) for v in r['trade_tax_series']['values']]))} Mrd. €")
st = out["08111000"]
print(f"  Stuttgart: Profil {st.get('profile')}, Schwankung {st.get('trade_tax_cv')}, Veränderung 2019→2024 {st.get('trade_tax_change')}")
print("  Profile:", {p: sum(1 for a in cities if out.get(a, {}).get("profile") == p) for p in PROFILE})
