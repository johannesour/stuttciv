"""Amtsträger und Abgeordnete → raw/stats_people.json (Gemeinden, Kreise, Region)"""
import json

from common import RAW, KREISE

people = json.loads((RAW / "people.json").read_text())
mdb = json.loads((RAW / "mdb.json").read_text())
import re


def tidy(p):
    p = dict(p)
    party = p.get("party")
    if party and not re.search(r"[A-Za-zÄÖÜäöü]", party):
        party = None
    m = re.match(r"^(.*?)\s*\(([^)]*)\)?$", p["name"])
    if m and m.group(2):
        p["name"], party = m.group(1).strip(), party or m.group(2).strip()
    p["party"] = party
    p["vacant"] = p["name"].lower() in ("vakant", "unbesetzt", "n. n.")
    return p


out = {}
for code, p in people.items():
    if code.startswith("_"):
        continue
    p = tidy(p)
    key = "mayor" if p["kind"] == "gem" else "landrat"
    out.setdefault(code, {})[key] = {k: p[k] for k in ("name", "title", "party", "wikipedia", "vacant")}
for ags, wks in mdb["gemeinden"].items():
    out.setdefault(ags, {})["wahlkreise"] = wks
out["region"] = {"people_retrieved": people.get("_retrieved"),
                 "wahlkreise": mdb["wahlkreise"], "mdb": mdb["mdb"]}
(RAW / "stats_people.json").write_text(json.dumps(out, ensure_ascii=False))
print(f"  {sum(1 for v in out.values() if 'mayor' in v)} Bürgermeister, {sum(1 for v in out.values() if 'landrat' in v)} Landräte, {len(mdb['mdb'])} MdB")
