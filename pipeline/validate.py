"""Plausibilitätschecks für site/data/*.json. Bricht mit Fehlercode ab, wenn etwas nicht stimmt."""
import json
import sys

from common import OUT

err = []
ok = lambda cond, msg: None if cond else err.append(msg)
L = lambda n: json.loads((OUT / f"{n}.json").read_text())

w, cities, kreise, region = L("world"), L("cities"), L("kreise"), L("region")
lenses, sources = L("lenses"), L("sources")
src_ids = {s["id"] for s in sources}

# Einwohner
s = sum(c["population"] for c in cities)
ok(len(cities) == 179, f"{len(cities)} Gemeinden statt 179")
ok(abs(s - region["population"]) / region["population"] < 0.001, "Summe Gemeinden ≠ Region")
ok(2_700_000 < s < 2_900_000, f"Regionseinwohner unplausibel: {s}")
st = next(c for c in cities if c["id"] == "08111000")
ok(580_000 < st["population"] < 650_000, f"Stuttgart unplausibel: {st['population']}")
top = [c["name"] for c in sorted(cities, key=lambda c: -c["population"])[:3]]
ok(top == ["Stuttgart", "Esslingen am Neckar", "Ludwigsburg"], f"Größte Städte: {top}")
ok(sum(k["population"] for k in kreise) == s, "Kreissumme ≠ Gemeindesumme")

# Hexes
gem = w["gem"]
for i, c in enumerate(cities):
    ok(len(c["cells"]) >= 1, f"{c['name']} ohne Hex")
    ok(gem[c["cell"]] == i, f"{c['name']}: Banner-Hex gehört nicht zur Gemeinde")
ok(len(w["owner"]) == w["grid"]["cols"] * w["grid"]["rows"], "Gittergröße")

# Linsen
for l in lenses["lenses"]:
    vals = l["values"] if "values" in l else json.loads((OUT / l["file"]).read_text())
    n = len(vals)
    ok(n == (len(gem) if l["level"] == "hex" else len(cities)), f"Linse {l['id']}: {n} Werte")
    ok(l["domain"][0] < l["domain"][1], f"Linse {l['id']}: leerer Wertebereich")
    ok(l["source"] in src_ids, f"Linse {l['id']}: Quelle {l['source']} fehlt in sources.json")

# Zentrale Orte (Regionalplan + LEP)
rp = L("regionalplan")["gemeinden"]
ok(set(rp) == {c["id"] for c in cities}, "Regionalplan: Gemeindeschlüssel passen nicht zu cities.json")
cen = {}
for p in rp.values():
    if p.get("central"):
        cen[p["central"]] = cen.get(p["central"], 0) + 1
ok(cen == {"Oberzentrum": 1, "Mittelzentrum": 18, "Unterzentrum": 12, "Kleinzentrum": 30}, f"Zentrale Orte: {cen}")
ok(rp.get(st["id"], {}).get("central") == "Oberzentrum", "Stuttgart ist kein Oberzentrum")
ok(sum(p.get("settlement") == "Siedlungsbereich" for p in rp.values()) == 89, "Siedlungsbereiche: nicht 89")
ok(all(0 <= p.get("green_share", -1) <= 1 for p in rp.values()), "Grünzug-Anteil fehlt oder liegt außerhalb 0–1")
ok(1800 < sum(p.get("pv_ha", 0) for p in rp.values()) < 2800, "PV-Vorbehaltsgebiete: Summe unplausibel")

# Quellen
for s_ in sources:
    for f in s_["files"]:
        ok(len(f["sha256"]) == 64, f"{s_['id']}/{f['file']}: sha256 fehlt")

# Wahlen und Pendler
for c in cities:
    if c.get("vote"):
        ok(abs(sum(c["vote"].values()) - 1) < 0.01, f"{c['name']}: Stimmenanteile ≠ 100 %")
ok(0.75 < region["turnout"] < 0.9, f"Wahlbeteiligung unplausibel: {region['turnout']}")
com = L("commuters")
ok(com["routes"][0]["to"] == "08111000", "Größter Pendlerstrom führt nicht nach Stuttgart")

# Manifest: genau die vorhandenen Dateien, mit aktueller Größe
man = L("manifest")["files"]
have = {p.name: p.stat().st_size for p in OUT.glob("*.json") if p.name != "manifest.json"}
ok({f["file"]: f["bytes"] for f in man.values()} == have, "manifest.json ist veraltet: build_manifest.py ausführen")

if err:
    print("✗ " + "\n✗ ".join(err))
    sys.exit(1)
print(f"✓ alle Prüfungen bestanden ({len(cities)} Gemeinden, {s:,} Einwohner, {len(lenses['lenses'])} Linsen, {len(sources)} Quellen)")
