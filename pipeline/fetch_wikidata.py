"""Wunder, Unternehmen und Hochschulen: kuratierte Auswahl, Fakten aus Wikidata → raw/wikidata.json

Die Auswahl ist kuratiert (Regel je Kategorie steht in build_layers.py). Wikidata liefert QID,
Koordinaten, Gründungsjahr, Besucher, Beschäftigte, Umsatz und Studierende, sofern gepflegt.
"""
import json
import time

import requests

from common import RAW, UA, register

WD = "https://www.wikidata.org/w/api.php"
SPARQL = "https://query.wikidata.org/sparql"

# (Suchbegriff, Kategorie, Kurzname)
CURATED = [
    # Bauwerke & Kultur
    ("Fernsehturm Stuttgart|Stuttgarter Fernsehturm", "landmark", "Fernsehturm"),
    ("Residenzschloss Ludwigsburg", "landmark", "Residenzschloss"),
    ("Neues Schloss", "landmark", "Neues Schloss"),
    ("Altes Schloss", "landmark", "Altes Schloss"),
    ("Schloss Solitude", "landmark", "Solitude"),
    ("Weißenhofsiedlung", "landmark", "Weissenhofsiedlung"),
    ("Grabkapelle auf dem Württemberg", "landmark", "Grabkapelle"),
    ("Seeschloss Monrepos", "landmark", "Monrepos"),
    ("Burg Teck", "landmark", "Burg Teck"),
    ("Hohenstaufen", "natural", "Hohenstaufen"),
    ("Burg Hohenneuffen", "landmark", "Hohenneuffen"),
    ("Kloster Lorch|Kloster Lorch (Württemberg)", "landmark", "Kloster Lorch"),
    ("Esslinger Burg", "landmark", "Esslinger Burg"),
    ("Stiftskirche Stuttgart", "landmark", "Stiftskirche"),
    ("Ostkastell Welzheim", "landmark", "Limes Welzheim"),
    ("Stuttgart Hauptbahnhof", "landmark", "Hauptbahnhof"),
    ("Mercedes-Benz Museum", "museum", "Mercedes-Benz Museum"),
    ("Porsche Museum", "museum", "Porsche Museum"),
    ("Staatsgalerie Stuttgart", "museum", "Staatsgalerie"),
    ("Landesmuseum Württemberg", "museum", "Landesmuseum"),
    ("Kunstmuseum Stuttgart", "museum", "Kunstmuseum"),
    ("Staatliches Museum für Naturkunde Stuttgart|Museum am Löwentor|Schloss Rosenstein", "museum", "Naturkundemuseum"),
    ("Linden-Museum", "museum", "Linden-Museum"),
    ("Staatstheater Stuttgart", "museum", "Staatstheater"),
    ("Wilhelma", "leisure", "Wilhelma"),
    ("Blühendes Barock", "leisure", "Blühendes Barock"),
    ("Höhenpark Killesberg", "leisure", "Killesberg"),
    ("Cannstatter Wasen", "leisure", "Cannstatter Wasen"),
    ("MHPArena", "leisure", "MHPArena"),
    ("Mineralbad Leuze", "leisure", "Mineralbad Leuze"),
    ("Messe Stuttgart", "leisure", "Messe Stuttgart"),
    # Wissenschaft
    ("Universität Stuttgart", "science", "Uni Stuttgart"),
    ("Universität Hohenheim", "science", "Uni Hohenheim"),
    ("Max-Planck-Institut für Intelligente Systeme", "science", "MPI Intelligente Systeme"),
    ("Max-Planck-Institut für Festkörperforschung", "science", "MPI Festkörperforschung"),
    ("Hochschule Esslingen", "science", "HS Esslingen"),
    ("Pädagogische Hochschule Ludwigsburg", "science", "PH Ludwigsburg"),
    ("Filmakademie Baden-Württemberg", "science", "Filmakademie"),
    ("Hochschule für Technik Stuttgart", "science", "HFT Stuttgart"),
    ("Hochschule der Medien", "science", "HdM"),
    ("Duale Hochschule Baden-Württemberg Stuttgart", "science", "DHBW Stuttgart"),
    ("Fraunhofer-Institut für Produktionstechnik und Automatisierung", "science", "Fraunhofer IPA"),
    ("Hochschule für Wirtschaft und Umwelt Nürtingen-Geislingen", "science", "HfWU"),
    # Unternehmenssitze
    ("Robert Bosch GmbH", "company", "Bosch"),
    ("Mercedes-Benz Group", "company", "Mercedes-Benz"),
    ("Dr. Ing. h.c. F. Porsche AG", "company", "Porsche"),
    ("Daimler Truck", "company", "Daimler Truck"),
    ("Mahle", "company", "Mahle"),
    ("Andreas Stihl AG & Co. KG", "company", "Stihl"),
    ("Kärcher", "company", "Kärcher"),
    ("Festo", "company", "Festo"),
    ("Trumpf", "company", "Trumpf"),
    ("Landesbank Baden-Württemberg", "company", "LBBW"),
    ("Dürr|Dürr AG", "company", "Dürr"),
    ("Mann+Hummel|MANN+HUMMEL|Mann + Hummel", "company", "Mann+Hummel"),
    ("Märklin", "company", "Märklin"),
    ("WMF", "company", "WMF"),
    ("Ritter Sport", "company", "Ritter Sport"),
    ("Eberspächer", "company", "Eberspächer"),
    ("Wüstenrot & Württembergische", "company", "W&W"),
    ("Schuler|Schuler AG|Schuler Group", "company", "Schuler"),
    ("Lapp|Lapp Gruppe|U.I. Lapp|Lapp Holding", "company", "Lapp"),
    ("Breuninger", "company", "Breuninger"),
    ("Vector Informatik", "company", "Vector"),
    ("Bosch Arena|Porsche-Arena", "leisure", "Porsche-Arena"),
]


def sparql(query):
    for attempt in range(6):
        r = requests.get(SPARQL, params={"query": query, "format": "json"},
                         headers={**UA, "Accept": "application/sparql-results+json"}, timeout=180)
        if r.ok:
            return r.json()["results"]["bindings"]
        time.sleep(10 * (attempt + 1))
    r.raise_for_status()


def in_region(wkt):
    lon, lat = map(float, wkt.replace("Point(", "").rstrip(")").split())
    return 8.70 <= lon <= 10.05 and 48.45 <= lat <= 49.12


def main():
    # 1) Namen → QIDs (Label oder Alias, deutsch), gefiltert auf Lage/Hauptsitz in der Region
    names = " ".join(json.dumps(n) + "@de" for q, _, _ in CURATED for n in q.split("|"))
    rows = sparql(f"""
SELECT DISTINCT ?name ?item ?itemLabel ?desc ?c ?hc ?sl WHERE {{
  VALUES ?name {{ {names} }}
  {{ ?item rdfs:label ?name }} UNION {{ ?item skos:altLabel ?name }}
  OPTIONAL {{ ?item wdt:P625 ?c }}
  OPTIONAL {{ ?item wdt:P159/wdt:P625 ?hc }}
  OPTIONAL {{ ?item schema:description ?desc FILTER(lang(?desc) = "de") }}
  OPTIONAL {{ ?item wikibase:sitelinks ?sl }}
  SERVICE wikibase:label {{ bd:serviceParam wikibase:language "de". }}
}}""")
    best = {}
    for b in rows:
        name = b["name"]["value"]
        wkt = b.get("c", b.get("hc", {})).get("value")
        if not wkt or not in_region(wkt):
            continue
        sl = int(b.get("sl", {}).get("value", 0))
        if name not in best or sl > best[name][0]:
            best[name] = (sl, b["item"]["value"].rsplit("/", 1)[1], b.get("itemLabel", {}).get("value"), b.get("desc", {}).get("value", ""))
    resolved = []
    for q, cat, short in CURATED:
        cands = [best[n] for n in q.split("|") if n in best]
        if cands:
            best[q] = max(cands)
        if q not in best:
            print("  ? nicht gefunden:", q)
            continue
        _, qid, label, desc = best[q]
        resolved.append({"q": q, "cat": cat, "short": short, "qid": qid, "label": label, "desc": desc})
    vals = " ".join(f"wd:{r['qid']}" for r in resolved)
    query = f"""
SELECT ?item ?coord ?hqcoord ?inception ?visitors ?vyear ?employees ?eyear ?revenue ?ryear ?students ?syear ?height ?article WHERE {{
  VALUES ?item {{ {vals} }}
  OPTIONAL {{ ?item wdt:P625 ?coord }}
  OPTIONAL {{ ?item wdt:P159 ?hq . ?hq wdt:P625 ?hqcoord }}
  OPTIONAL {{ ?item wdt:P571 ?inception }}
  OPTIONAL {{ ?item p:P1174 ?vs . ?vs ps:P1174 ?visitors . OPTIONAL {{ ?vs pq:P585 ?vyear }} }}
  OPTIONAL {{ ?item p:P1128 ?es . ?es ps:P1128 ?employees . OPTIONAL {{ ?es pq:P585 ?eyear }} }}
  OPTIONAL {{ ?item p:P2139 ?rs . ?rs ps:P2139 ?revenue . OPTIONAL {{ ?rs pq:P585 ?ryear }} }}
  OPTIONAL {{ ?item p:P2196 ?ss . ?ss ps:P2196 ?students . OPTIONAL {{ ?ss pq:P585 ?syear }} }}
  OPTIONAL {{ ?item wdt:P2048 ?height }}
  OPTIONAL {{ ?article schema:about ?item ; schema:isPartOf <https://de.wikipedia.org/> }}
}}"""
    rows = sparql(query)
    facts = {}
    latest = lambda cur, val, yr: (val, yr) if cur is None or (yr or "") > (cur[1] or "") else cur
    for b in rows:
        qid = b["item"]["value"].rsplit("/", 1)[1]
        f = facts.setdefault(qid, {})
        g = lambda k: b.get(k, {}).get("value")
        for k in ("coord", "hqcoord", "inception", "height", "article"):
            if g(k):
                f[k] = g(k)
        for k, yk in (("visitors", "vyear"), ("employees", "eyear"), ("revenue", "ryear"), ("students", "syear")):
            if g(k):
                f[k] = latest(f.get(k), float(g(k)), g(yk))
    for x in resolved:
        x.update(facts.get(x["qid"], {}))
    path = RAW / "wikidata.json"
    path.write_text(json.dumps(resolved, ensure_ascii=False, indent=1))
    register("wikidata", SPARQL, path, title="Wikidata (Abfrage kuratierter Objekte)", publisher="Wikimedia Foundation / Wikidata-Community",
             homepage="https://www.wikidata.org", license="CC0 1.0", used_for=["Wunder", "Unternehmenssitze", "Hochschulen"])
    for x in resolved:
        print(f"  {x['short']:<26} {x['qid']:<10} {x.get('label','')[:30]:<30} {x['desc'][:40]:<40} coord={'y' if x.get('coord') or x.get('hqcoord') else '-'} "
              f"vis={x.get('visitors')} emp={x.get('employees')} stud={x.get('students')}")


if __name__ == "__main__":
    main()
