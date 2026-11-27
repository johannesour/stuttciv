"""Bundestagsabgeordnete der Wahlkreise in der Region (abgeordnetenwatch, CC0) und Zuordnung Gemeinde → Wahlkreis
(Bundeswahlleiterin) → raw/mdb.json"""
import json
import re
from collections import defaultdict

import pandas as pd
import requests

from common import RAW, UA, KREISE, fetch, register

wk = fetch("btw25_wkr", "https://bundeswahlleiterin.de/dam/jcr/aa868597-0e60-476c-bd2b-279c1e9a142a/btw25_wkr_gemeinden_20241130_utf8.csv",
           name="btw25_wkr_gemeinden.csv", title="Wahlkreise und zugeordnete Gemeinden, Bundestagswahl 2025",
           publisher="Die Bundeswahlleiterin", homepage="https://bundeswahlleiterin.de/bundestagswahlen/2025/ergebnisse/opendata.html",
           license="Datenlizenz Deutschland – Namensnennung – 2.0", used_for=["Wahlkreis je Gemeinde"])
d = pd.read_csv(wk, sep=";", comment="#", dtype=str, encoding="utf-8-sig")
d["ags"] = d.RGS_Land + d.RGS_RegBez + d.RGS_Kreis + d.RGS_Gemeinde
d = d[d.ags.str[:5].isin(KREISE)]
gem2wk = defaultdict(list)
wkname = {}
for r in d.itertuples():
    n = int(r._1)
    if n not in gem2wk[r.ags]:
        gem2wk[r.ags].append(n)
    wkname[n] = r._2
nums = set(wkname)

URL = "https://www.abgeordnetenwatch.de/api/v2/candidacies-mandates"
res = requests.get(URL, params={"parliament_period": 161, "type": "mandate", "range_end": 1000}, headers=UA, timeout=120).json()
mdb = []
for m in res["data"]:
    if m.get("end_date"):
        continue
    ed = m.get("electoral_data") or {}
    c = (ed.get("constituency") or {}).get("label", "")
    mm = re.match(r"(\d+) - ", c)
    if not mm or int(mm.group(1)) not in nums:
        continue
    fr = [f for f in m.get("fraction_membership") or [] if not f.get("valid_until")]
    fraction = re.sub(r"\s*\(Bundestag.*\)", "", fr[0]["fraction"]["label"]) if fr else None
    mdb.append({"name": m["politician"]["label"], "wk": int(mm.group(1)), "fraction": fraction,
                "direct": ed.get("mandate_won") == "constituency", "url": m["politician"]["abgeordnetenwatch_url"]})
path = RAW / "mdb.json"
path.write_text(json.dumps({"wahlkreise": {str(k): v for k, v in wkname.items()}, "gemeinden": gem2wk, "mdb": mdb}, ensure_ascii=False, indent=1))
register("abgeordnetenwatch", URL + "?parliament_period=161&type=mandate", path, title="abgeordnetenwatch.de API: Mandate Bundestag 2025–2029",
         publisher="Parlamentwatch e. V.", homepage="https://www.abgeordnetenwatch.de/api", license="CC0 1.0", used_for=["Bundestagsabgeordnete je Wahlkreis"])
print(f"  {len(wkname)} Wahlkreise, {len(mdb)} Abgeordnete mit Wahlkreis in der Region")
for x in sorted(mdb, key=lambda x: x["wk"]):
    print(f"   {x['wk']} {wkname[x['wk']]:<22} {x['name']:<28} {x['fraction']}  {'direkt' if x['direct'] else 'Liste'}")
