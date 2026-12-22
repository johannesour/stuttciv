"""Daten-Linsen → site/data/lenses.json

Jede Linse hat einen Wert je Gemeinde (level "gemeinde"), je Kreis ("kreis") oder je Hex ("hex").
Linsen ohne Daten (z. B. ohne GENESIS-Token) werden weggelassen.
"""
import json
import math

import numpy as np

from common import OUT, write_json

world = json.loads((OUT / "world.json").read_text())
cities = json.loads((OUT / "cities.json").read_text())
kreise = json.loads((OUT / "kreise.json").read_text())
_rp = OUT / "regionalplan.json"
RP = json.loads(_rp.read_text())["gemeinden"] if _rp.exists() else {}
rp = lambda c: RP.get(c["id"], {})

R_SEQ = ["#1a1f2b", "#2e3b5c", "#3f6f8f", "#5ea7a0", "#b9cf7a", "#f2d14b"]          # Nacht → Gelb
R_WARM = ["#1c1a17", "#4a2c2a", "#8a3b33", "#c76a3a", "#e8a94a", "#f6e3a1"]
R_GREEN = ["#1a1f1a", "#26402a", "#386b35", "#5e9a3e", "#9cc65a", "#dceba0"]
R_DIV = ["#2f6fb0", "#79a8d1", "#d9d4c4", "#e09a6c", "#c0353a"]                   # weniger ↔ mehr
R_VIOLET = ["#1b1826", "#35274f", "#5b3a7a", "#8a4f99", "#c27bb0", "#f0c3d6"]
PARTY = {"cdu": ("CDU", "#a3a8ae"), "afd": ("AfD", "#1f8bd4"), "spd": ("SPD", "#d9252a"), "gruene": ("Grüne", "#4c9a2a"),
         "linke": ("Linke", "#b5137a"), "fdp": ("FDP", "#f2c500"), "bsw": ("BSW", "#7b2450"), "fw": ("Freie Wähler", "#f08a1a")}


def g(key, fn=None):
    out = []
    for c in cities:
        try:
            v = fn(c) if fn else c.get(key)
        except (KeyError, TypeError, ZeroDivisionError):
            v = None
        out.append(None if v is None or (isinstance(v, float) and math.isnan(v)) else round(float(v), 5))
    return out


def lens(id, group, name, values, unit, fmt, desc, source, ramp=R_SEQ, scale="linear", higher="neutral", level="gemeinde", **kw):
    vals = [v for v in values if v is not None]
    expected = sum(1 for o in world["owner"] if o >= 0) if level == "hex" else len(values)
    if len(vals) < (0.25 if level == "hex" else 0.5) * expected:
        print(f"  – {id}: zu wenige Werte, ausgelassen")
        return None
    lo, hi = np.percentile(vals, [2, 98]) if level != "kreis" else (min(vals), max(vals))
    if scale == "log":
        lo = max(lo, min(v for v in vals if v > 0))
    if kw.get("domain"):
        lo, hi = kw.pop("domain")
    return {"id": id, "group": group, "name": name, "unit": unit, "format": fmt, "scale": scale, "ramp": ramp,
            "higher_is": higher, "level": level, "description": desc, "source": source,
            "domain": [round(float(lo), 4), round(float(hi), 4)], "values": values, **kw}


pop = lambda c: c["population"]
L = [
    # Menschen
    lens("density", "people", "Bevölkerungsdichte", g("density"), "EW/km²", "int",
         "Einwohner je km² Gemeindefläche (31.12.2024, Basis Zensus 2022).", "gv_isys", scale="log"),
    lens("daypop", "people", "Tagesbevölkerung", g(None, lambda c: c["day_pop"] / c["population"]), "× Einwohner", "dec2",
         "Menschen, die tagsüber in der Gemeinde sind, im Verhältnis zu den Einwohnern: Einwohner + Einpendler − Auspendler (Erwerbstätige 2024). Über 1 heißt: Arbeitsort, unter 1: Wohnort.",
         "pendleratlas", ramp=R_DIV, domain=[0.55, 1.45], higher="neutral", center=1.0),
    lens("foreign", "people", "Ausländische Beschäftigte", g(None, lambda c: c["emp_res_foreign"] / c["emp_res"]), "%", "pct",
         "Anteil ausländischer Staatsangehöriger an den sozialversicherungspflichtig Beschäftigten mit Wohnort in der Gemeinde (30.06.2025).", "ba_gemband", ramp=R_VIOLET),
    lens("older", "people", "Ältere Beschäftigte", g(None, lambda c: c["emp_res_55"] / c["emp_res"]), "%", "pct",
         "Anteil der Beschäftigten ab 55 Jahren am Wohnort (30.06.2025). Hoch heißt: viele gehen bald in Rente.", "ba_gemband", ramp=R_WARM),
    # Arbeit
    lens("jobs", "work", "Arbeitsplätze je Einwohner", g(None, lambda c: c["emp_work"] / c["population"]), "je EW", "dec2",
         "Sozialversicherungspflichtige Arbeitsplätze in der Gemeinde je Einwohner (30.06.2025).", "ba_gemband", scale="log", ramp=R_WARM),
    lens("commute_in", "work", "Einpendlerquote", g(None, lambda c: c["commute_in_quota"] / 100), "%", "pct",
         "Anteil der Erwerbstätigen am Arbeitsort, die von außerhalb der Gemeinde kommen (2024).", "pendleratlas", ramp=R_SEQ),
    lens("commute_out", "work", "Auspendlerquote", g(None, lambda c: c["commute_out_quota"] / 100), "%", "pct",
         "Anteil der erwerbstätigen Einwohner, die außerhalb ihrer Gemeinde arbeiten (2024).", "pendleratlas", ramp=R_SEQ),
    lens("firms", "work", "Betriebe", g(None, lambda c: c["establishments"] / c["population"] * 1000), "je 1.000 EW", "dec1",
         "Betriebe mit mindestens einem sozialversicherungspflichtig Beschäftigten je 1.000 Einwohner (30.06.2025).", "ba_gemband", ramp=R_WARM),
    # Wohlstand (Kreisebene)
    lens("income", "wealth", "Verfügbares Einkommen", [next(k for k in kreise if k["ags"] == c["id"][:5]).get("income_per_capita") for c in cities],
         "€ je EW", "eur", "Verfügbares Einkommen der privaten Haushalte je Einwohner. Nur auf Kreisebene veröffentlicht, daher je Kreis einheitlich.",
         "vgrdl", ramp=R_SEQ, higher="good"),
    lens("productivity", "wealth", "BIP je Erwerbstätigen", [(lambda k: k["gdp"] / k["workers"])(next(k for k in kreise if k["ags"] == c["id"][:5])) for c in cities],
         "€", "eur", "Bruttoinlandsprodukt je erwerbstätiger Person (Arbeitsort). Nur auf Kreisebene veröffentlicht.", "vgrdl", ramp=R_SEQ, higher="good"),
    # Politik
    lens("turnout", "politics", "Wahlbeteiligung", g("turnout"), "%", "pct", "Wahlbeteiligung bei der Bundestagswahl am 23. Februar 2025, Urnen- und Briefwahl.", "btw25", ramp=R_SEQ, higher="good"),
    *[lens(f"vote_{p}", "politics", f"{n}", g(None, lambda c, p=p: c["vote"][p]), "% Zweitstimmen", "pct",
           f"Zweitstimmenanteil von {n} bei der Bundestagswahl 2025.", "btw25", ramp=["#1b1d22", col], party=p)
      for p, (n, col) in PARTY.items() if p in ("cdu", "afd", "gruene", "spd", "linke", "fdp")],
    lens("winner", "politics", "Stärkste Partei", [list(PARTY).index(max(PARTY, key=lambda p: c["vote"][p])) if c.get("vote") else None for c in cities],
         "", "cat", "Partei mit den meisten Zweitstimmen bei der Bundestagswahl 2025.", "btw25", ramp=[v[1] for v in PARTY.values()],
         categories=[v[0] for v in PARTY.values()], domain=[0, len(PARTY) - 1]),
    # Land (Hex)
    lens("elev", "land", "Höhe", world["elev"], "m ü. NHN", "int", "Mittlere Geländehöhe je Hex (Copernicus DEM). Vom Neckartal bei 200 m bis zur Albhochfläche über 800 m.",
         "copdem", ramp=["#20402e", "#4f7a3a", "#a6a05a", "#c8a26a", "#e6d3b0", "#ffffff"], level="hex", domain=[200, 820]),
    lens("forest", "land", "Wald", [v / 100 for v in world["pct"]["forest"]], "%", "pct", "Baumbedeckter Anteil je Hex (ESA WorldCover 2021).", "worldcover", ramp=R_GREEN, level="hex", domain=[0, 1]),
    lens("builtup", "land", "Versiegelung", [v / 100 for v in world["pct"]["built"]], "%", "pct", "Bebauter Anteil je Hex (ESA WorldCover 2021, Klasse „Built-up“).", "worldcover", ramp=R_WARM, level="hex", domain=[0, 0.9]),
    lens("vineyard", "land", "Weinberge", [v / 100 for v in world["pct"]["vineyard"]], "%", "pct", "Rebflächen-Anteil je Hex (OSM landuse=vineyard).", "osm", ramp=R_VIOLET, level="hex", domain=[0, 0.6]),
    lens("orchard", "land", "Streuobst", [v / 100 for v in world["pct"]["orchard"]], "%", "pct", "Obstwiesen-Anteil je Hex (OSM landuse=orchard).", "osm", ramp=R_GREEN, level="hex", domain=[0, 0.6]),
]

# Optionale Linsen aus GENESIS/Zensus (nur wenn vorhanden)
OPT = [
    ("growth", "people", "Bevölkerungswachstum", "growth", "% seit 2022", "pct", "Veränderung der Einwohnerzahl vom 31.12.2022 bis 31.12.2025, beide auf Basis des Zensus 2022.", "genesis", R_DIV, "good"),
    ("unemployed", "work", "Arbeitslose", "unemployed_pk", "je 1.000 EW", "dec1", "Arbeitslose im Jahresdurchschnitt 2025 je 1.000 Einwohner (Bundesagentur für Arbeit über die Regionaldatenbank).", "genesis", R_WARM, "bad"),
    ("tradetax", "wealth", "Gewerbesteuer", "trade_tax_pc", "€ je EW", "eur", "Gewerbesteuer-Ist-Aufkommen 2024 je Einwohner. Hohe Werte zeigen Standorte großer Unternehmen.", "genesis", R_SEQ, "good"),
    ("incometax", "wealth", "Einkommensteuer", "income_tax_pc", "€ je EW", "eur", "Gemeindeanteil an der Einkommensteuer 2024 je Einwohner, ein Maß für die Einkommen der Bewohner.", "genesis", R_SEQ, "good"),
    ("taxpower", "wealth", "Steuerkraft", "tax_power_pc", "€ je EW", "eur", "Steuereinnahmekraft 2024 je Einwohner: Realsteuern zu landesdurchschnittlichen Hebesätzen plus Anteile an Einkommen- und Umsatzsteuer.", "genesis", R_SEQ, "good"),
    ("taxrate", "wealth", "Gewerbesteuer-Hebesatz", "trade_tax_rate", "%", "int", "Hebesatz der Gewerbesteuer 2024 in Prozent. Ihn legt jede Gemeinde selbst fest.", "genesis", R_WARM, "neutral"),
    ("tourism", "people", "Übernachtungen", "overnights_pc", "je EW", "dec1", "Gästeübernachtungen 2024 je Einwohner in Betrieben ab 10 Betten. Kleine Gemeinden sind teils geheimgehalten.", "genesis", R_VIOLET, "neutral"),
    ("industry", "work", "Industrieanteil", "share_prod", "% der Jobs", "pct", "Anteil der sozialversicherungspflichtigen Arbeitsplätze im Produzierenden Gewerbe (30.06.2024, Statistisches Landesamt).", "svb_bw", R_WARM, "neutral"),
    ("services", "work", "Dienstleistungsanteil", "share_serv", "% der Jobs", "pct", "Anteil der Arbeitsplätze in sonstigen Dienstleistungen (ohne Handel, Verkehr, Gastgewerbe), 30.06.2024.", "svb_bw", R_SEQ, "neutral"),
    ("parttime", "work", "Teilzeitquote", "parttime_share", "%", "pct", "Anteil der Teilzeitbeschäftigten an allen Arbeitsplätzen (30.06.2024).", "svb_bw", R_VIOLET, "neutral"),
    ("apprentices", "work", "Ausbildungsquote", "apprentice_share", "%", "pct", "Auszubildende je 100 Arbeitsplätze (30.06.2024).", "svb_bw", R_GREEN, "good"),
    ("taxchange", "wealth", "Gewerbesteuer seit 2019", "trade_tax_change", "Veränderung", "pct", "Veränderung des Gewerbesteuer-Aufkommens 2024 gegenüber 2019.", "genesis", R_DIV, "good"),
    ("taxvolatility", "wealth", "Gewerbesteuer-Schwankung", "trade_tax_cv", "Variationskoeffizient", "dec2", "Wie stark das Gewerbesteuer-Aufkommen 2016–2024 schwankt (Standardabweichung durch Mittelwert). Hohe Werte zeigen Abhängigkeit von wenigen Betrieben.", "genesis", R_WARM, "bad"),
    ("solar", "energy", "Solaranlagen", "solar_pk", "je 1.000 EW", "int", "Photovoltaik-Anlagen in Betrieb je 1.000 Einwohner (Marktstammdatenregister).", "mastr", ["#1b1d22", "#5a4a1a", "#c9a23a", "#f6e3a1"], "good"),
    ("solarpower", "energy", "Solarleistung", "solar_w_pc", "W je EW", "int", "Installierte Photovoltaik-Leistung je Einwohner in Watt (Marktstammdatenregister).", "mastr", ["#1b1d22", "#5a4a1a", "#c9a23a", "#f6e3a1"], "good"),
    ("storage", "energy", "Batteriespeicher", "storage_pk", "je 1.000 EW", "int", "Stromspeicher in Betrieb je 1.000 Einwohner, meist Heimspeicher zu Solaranlagen (Marktstammdatenregister).", "mastr", R_GREEN, "good"),
    ("landuse", "land", "Siedlungs- und Verkehrsfläche", "land_built", "%", "pct", "Anteil der Siedlungs- und Verkehrsfläche an der Bodenfläche (amtliche Flächenerhebung, 31.12.2024).", "genesis", R_WARM, "neutral"),
]
for id, grp, name, key, unit, fmt, desc, src, ramp, higher in OPT:
    if any(c.get(key) is not None for c in cities):
        L.append(lens(id, grp, name, g(key), unit, fmt, desc, src, ramp=ramp, higher=higher))

# Zensus 2022 je Hex (aus 100-m-Gitterzellen, siehe build_zensus.py)
from common import RAW
zh = RAW / "zensus_hex.json"
if zh.exists():
    Z = json.loads(zh.read_text())
    ZL = [
        ("age", "people", "Durchschnittsalter", "age_mean", "Jahre", "dec1", "Durchschnittsalter der Einwohner (Zensus 2022), je Hex aus 100-m-Gitterzellen gemittelt.", R_WARM, [38, 48]),
        ("old", "people", "Ab 65 Jahren", "o65_share", "%", "pct", "Anteil der Einwohner ab 65 Jahren (Zensus 2022).", R_WARM, None),
        ("young", "people", "Unter 18 Jahren", "u18_share", "%", "pct", "Anteil der Einwohner unter 18 Jahren (Zensus 2022).", R_GREEN, None),
        ("foreign_pop", "people", "Ausländeranteil", "foreign_share", "%", "pct", "Anteil der Einwohner ohne deutsche Staatsangehörigkeit (Zensus 2022).", R_VIOLET, None),
        ("rent", "wealth", "Nettokaltmiete", "rent_m2", "€/m²", "dec2", "Durchschnittliche Nettokaltmiete je m² vermieteter Wohnungen, gewichtet mit der Zahl der Wohnungen (Zensus 2022).", R_WARM, None),
        ("owner", "wealth", "Wohneigentum", "owner_share", "%", "pct", "Anteil der von Eigentümern bewohnten Wohnungen an allen bewohnten Wohnungen (Zensus 2022).", R_SEQ, None),
        ("vacancy", "wealth", "Leerstand", "vacancy", "%", "pct", "Anteil leerstehender Wohnungen in Wohngebäuden, ohne Ferienwohnungen (Zensus 2022).", R_WARM, [0, 0.08]),
        ("space", "wealth", "Wohnfläche je Kopf", "space_pp", "m²", "int", "Durchschnittliche Wohnfläche je Bewohner (Zensus 2022).", R_SEQ, None),
        ("protestant", "faith", "Evangelisch", "ev_share", "%", "pct", "Anteil evangelischer Kirchenmitglieder (Zensus 2022). Württemberg ist protestantisches Kernland.", ["#1b1826", "#5b3a7a", "#b07ce8", "#e8d4f5"], None),
        ("catholic", "faith", "Katholisch", "rk_share", "%", "pct", "Anteil römisch-katholischer Kirchenmitglieder (Zensus 2022).", ["#1b1826", "#6a5420", "#c9a23a", "#f6e3a1"], None),
        ("noreligion", "faith", "Ohne Kirche", "none_share", "%", "pct", "Anteil ohne Mitgliedschaft in der evangelischen oder katholischen Kirche, einschließlich anderer Religionen (Zensus 2022).", R_SEQ, None),
        ("heatpump", "energy", "Wärmepumpe & Solar", "heat_pump", "%", "pct", "Anteil der Wohngebäude, die überwiegend mit Wärmepumpe, Solarthermie oder Geothermie heizen (Zensus 2022).", R_GREEN, [0, 0.2]),
        ("district", "energy", "Fernwärme", "heat_district", "%", "pct", "Anteil der Wohngebäude mit Fernwärme (Zensus 2022).", R_WARM, [0, 0.5]),
        ("oil", "energy", "Heizöl", "heat_oil", "%", "pct", "Anteil der Wohngebäude, die mit Heizöl heizen (Zensus 2022).", ["#1b1d22", "#5a4630", "#a07a4a", "#e8c48a"], [0, 0.5]),
        ("gas", "energy", "Erdgas", "heat_gas", "%", "pct", "Anteil der Wohngebäude, die mit Gas heizen (Zensus 2022).", R_SEQ, [0, 1]),
    ]
    for id, grp, name, key, unit, fmt, desc, ramp, dom in ZL:
        vals = Z.get(key)
        if vals:
            kw = {"domain": dom} if dom else {}
            L.append(lens(id, grp, name, vals, unit, fmt, desc, "zensus", ramp=ramp, level="hex", **kw))

L = [x for x in L if x]
PROFILES = ["Werkbank", "Handel & Logistik", "Dienstleistung", "Gemischt"]
if any(c.get("profile") for c in cities):
    L.append(lens("profile", "work", "Wirtschaftsprofil", [PROFILES.index(c["profile"]) if c.get("profile") else None for c in cities], "", "cat",
                  "Branchenschwerpunkt der Arbeitsplätze: Ein Bereich zählt als Schwerpunkt, wenn sein Anteil mindestens 1,2-mal so hoch ist wie in der Region (Standortquotient). Werkbank = Produzierendes Gewerbe.",
                  "svb_bw", ramp=["#e08a3c", "#5aa9e6", "#b07ce8", "#8a8f96"], categories=PROFILES, domain=[0, 3]))
CENTRAL = ["Oberzentrum", "Mittelzentrum", "Unterzentrum", "Kleinzentrum", "kein zentraler Ort"]
if any(v.get("central") for v in RP.values()):
    L.append(lens("central", "people", "Zentrale Orte", [CENTRAL.index(rp(c).get("central") or CENTRAL[-1]) for c in cities], "", "cat",
                  "Zentralitätsstufe laut Raumordnung: Wo sich Versorgung, Behörden, Schulen und Handel für das Umland bündeln sollen. "
                  "Unter- und Kleinzentren legt der Regionalplan Stuttgart fest, Ober- und Mittelzentren der Landesentwicklungsplan 2002. "
                  "Doppelzentren wie Böblingen/Sindelfingen teilen sich eine Funktion.",
                  "regionalplan", ramp=["#f2d14b", "#e8873a", "#5ea7a0", "#3f6f8f", "#2a2f3a"], categories=CENTRAL, domain=[0, len(CENTRAL) - 1]))
SETTLE = ["Siedlungsbereich mit Schwerpunkt", "Siedlungsbereich", "Eigenentwicklung mit Schwerpunkt", "Eigenentwicklung"]
if any(v.get("settlement") for v in RP.values()):
    def settle(c):
        p = rp(c)
        if not p.get("settlement"):
            return None
        focus = bool(p.get("housing_focus") or p.get("industry_focus"))
        return SETTLE.index(p["settlement"] + (" mit Schwerpunkt" if focus else ""))
    L += [
        lens("greenbelt", "land", "Regionale Grünzüge", g("green_share", lambda c: rp(c)["green_share"]), "%", "pct",
             "Anteil der Gemeindefläche in Regionalen Grünzügen und Grünzäsuren. Dort ist neue Bebauung grundsätzlich ausgeschlossen (Ziel der Raumordnung, Regionalplan Stuttgart). "
             "In der ganzen Region sind es rund 72 % der Fläche.", "regionalplan", ramp=R_GREEN, domain=[0.3, 1], higher="neutral"),
        lens("settlement", "land", "Siedlungsentwicklung", [settle(c) for c in cities], "", "cat",
             "Wo der Regionalplan Wachstum vorsieht: Siedlungsbereiche sollen verstärkt Wohnungen und Gewerbe aufnehmen, die übrigen Gemeinden sind auf Eigenentwicklung für den eigenen Bedarf beschränkt. "
             "Schwerpunkt heißt: Hier liegt ein regionalbedeutsamer Schwerpunkt für Wohnungsbau oder für Industrie, Gewerbe und Dienstleistungen.",
             "regionalplan", ramp=["#f2d14b", "#c76a3a", "#5ea7a0", "#2a2f3a"], categories=SETTLE, domain=[0, len(SETTLE) - 1]),
        lens("pvreserve", "energy", "Flächen für Solarparks", g("pv_ha", lambda c: rp(c)["pv_ha"]), "ha", "int",
             "Vorbehaltsgebiete für regionalbedeutsame Freiflächen-Photovoltaik in Hektar (Regionalplan Stuttgart). Dort hat Solarenergie bei der Abwägung besonderes Gewicht. 0 heißt: keine Fläche ausgewiesen.",
             "regionalplan", ramp=["#1b1d22", "#5a4a1a", "#c9a23a", "#f6e3a1"], higher="good"),
    ]
for l in L:
    if l["id"] in ("growth", "taxchange"):   # divergierend um 0
        m = max(abs(l["domain"][0]), abs(l["domain"][1]))
        l["domain"], l["center"] = [-m, m], 0

# Hex-Linsen in eigene Dateien auslagern (werden erst beim Auswählen geladen)
for old in OUT.glob("lens_*.json"):
    old.unlink()
for l in L:
    if l["level"] == "hex":
        nd = 1 if l["format"] in ("int", "dec1") else 3
        vals = [None if v is None else round(v, nd) for v in l.pop("values")]
        (OUT / f"lens_{l['id']}.json").write_text(json.dumps(vals, separators=(",", ":")))
        l["file"] = f"lens_{l['id']}.json"
groups = [{"id": "people", "name": "Menschen"}, {"id": "work", "name": "Arbeit & Wirtschaft"}, {"id": "wealth", "name": "Wohlstand"},
          {"id": "knowledge", "name": "Wissen"}, {"id": "faith", "name": "Glaube"}, {"id": "energy", "name": "Energie"}, {"id": "politics", "name": "Politik"}, {"id": "land", "name": "Land"}]
groups = [gr for gr in groups if any(l["group"] == gr["id"] for l in L)]
write_json("lenses.json", {"groups": groups, "lenses": L, "quick": ["density", "profile", "rent", "winner", "elev"]})
print(f"  {len(L)} Linsen")
