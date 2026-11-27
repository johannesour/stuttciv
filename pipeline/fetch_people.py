"""Amtsträger: Bürgermeister (179 Gemeinden) und Landräte (5 Landkreise) → raw/people.json

Quelle: Infobox der deutschsprachigen Wikipedia-Artikel (Felder „Bürgermeister“/„Landrat“ und „Partei“).
Die Artikel werden über die Gemeindeschlüssel in Wikidata (P439/P440) gefunden.
Nur öffentliche Ämter: Name, Amt, Partei. Der Abrufzeitpunkt wird festgehalten.
"""
import datetime as dt
import json
import re
import time

import requests

from common import RAW, UA, KREISE, register

SPARQL = "https://query.wikidata.org/sparql"
WP = "https://de.wikipedia.org/w/api.php"
def clean(v):
    v = re.sub(r"<ref[^>]*/>|<ref[^>]*>.*?</ref>", "", v, flags=re.S)
    v = re.sub(r"\{\{[^{}]*\}\}", "", v)
    v = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]+)\]\]", r"\1", v)
    v = re.sub(r"<[^>]+>|'''?|&nbsp;", " ", v)
    return re.sub(r"\s+", " ", v).strip(" ,;()")


def field(text, names):
    for n in names:
        m = re.search(rf"^\|\s*{n}\s*=\s*(.*)$", text, flags=re.M)
        if m and clean(m.group(1)):
            return clean(m.group(1))
    return None


KREISNAME = {"08115": "Landkreis Böblingen", "08116": "Landkreis Esslingen", "08117": "Landkreis Göppingen",
             "08118": "Landkreis Ludwigsburg", "08119": "Rems-Murr-Kreis"}


def wikitext(titles):
    """Holt Wikitext für bis zu 40 Titel; gibt {angefragter Titel: (Artikeltitel, Text)} zurück."""
    for attempt in range(4):
        res = requests.get(WP, params={"action": "query", "prop": "revisions", "rvprop": "content", "rvslots": "main",
                                       "titles": "|".join(titles), "format": "json", "formatversion": 2, "redirects": 1},
                           headers=UA, timeout=60)
        if res.ok and res.text.startswith("{"):
            break
        time.sleep(15 * (attempt + 1))
    else:
        return {}
    data = res.json()["query"]
    fwd = {}
    for x in data.get("normalized", []) + data.get("redirects", []):
        fwd[x["from"]] = x["to"]
    pages = {p["title"]: p for p in data["pages"]}
    out = {}
    for t in titles:
        u = t
        while u in fwd:
            u = fwd[u]
        p = pages.get(u)
        if p and "revisions" in p:
            out[t] = (u, p["revisions"][0]["slots"]["main"]["content"])
    return out


def key_of(text):
    m = re.search(r"^\|\s*(?:Gemeindeschlüssel|Kreisschlüssel)\s*=\s*([0-9 ]+)", text, re.M)
    return re.sub(r"\s", "", m.group(1)) if m else None


def main():
    cities = json.loads((RAW.parent / "site/data/cities.json").read_text())
    todo = {c["id"]: [c["name"], f"{c['name']} ({KREISNAME.get(c['id'][:5], 'Stuttgart')})", f"{c['name']} (Württemberg)",
                      f"{c['name']} ({KREISNAME.get(c['id'][:5], '').replace('Landkreis ', '')})"] for c in cities}
    for k, n in KREISNAME.items():
        todo[k] = [n]
    path = RAW / "people.json"
    old = json.loads(path.read_text()) if path.exists() else {}
    found = {}
    for round_ in range(4):
        ask = {code: cands[round_] for code, cands in todo.items() if code not in found and code not in old and round_ < len(cands)}
        items = list(ask.items())
        for i in range(0, len(items), 40):
            batch = items[i:i + 40]
            res = wikitext([t for _, t in batch])
            for code, t in batch:
                if t in res and key_of(res[t][1]) == code:
                    found[code] = res[t]
            time.sleep(1)
    # Rest über die Volltextsuche, Treffer am Schlüssel prüfen
    for c in cities:
        if c["id"] in found or c["id"] in old:
            continue
        q = f'{c["name"]} Gemeinde {KREISNAME.get(c["id"][:5], "")}'
        hits = []
        for attempt in range(4):
            r = requests.get(WP, params={"action": "query", "list": "search", "srsearch": q, "srlimit": 5, "format": "json"},
                             headers=UA, timeout=30)
            if r.ok and r.text.startswith("{"):
                hits = r.json()["query"]["search"]
                break
            time.sleep(10 * (attempt + 1))
        if not hits:
            continue
        res = wikitext([h["title"] for h in hits])
        for t, (title, text) in res.items():
            if key_of(text) == c["id"]:
                found[c["id"]] = (title, text)
                break
        time.sleep(3)
    out = {k: v for k, v in old.items() if k != "_retrieved"}
    for code, (title, text) in found.items():
        if len(code) == 8:
            name = field(text, ["Bürgermeister", "Oberbürgermeister"])
            obm = bool(re.search(r"^\|\s*Bürgermeistertitel\s*=\s*Oberbürgermeister", text, re.M))
            title_ = "Oberbürgermeister" if obm or code == "08111000" else "Bürgermeister"
            kind = "gem"
        else:
            name = field(text, ["Landrat", "Landrätin"])
            title_ = "Landrätin" if re.search(r"^\|\s*Landrätin\s*=", text, re.M) else "Landrat"
            kind = "krs"
        party = field(text, ["Partei", "Bürgermeisterpartei", "Partei des Bürgermeisters", "Landratspartei"])
        if name:
            out[code] = {"kind": kind, "name": name, "title": title_, "party": party,
                         "wikipedia": f"https://de.wikipedia.org/wiki/{title.replace(' ', '_')}"}
    out["_retrieved"] = old.get("_retrieved") or dt.date.today().isoformat()
    path.write_text(json.dumps(out, ensure_ascii=False, indent=1))
    register("wikipedia_people", WP, path, title="Wikipedia (de): Infoboxen der Gemeinde- und Kreisartikel",
             publisher="Wikipedia-Autorinnen und -Autoren", homepage="https://de.wikipedia.org", license="CC BY-SA 4.0",
             used_for=["Bürgermeister", "Landräte"], vintage=f"abgerufen {out['_retrieved']}")
    gem = sum(1 for k, v in out.items() if k != "_retrieved" and v["kind"] == "gem")
    krs = sum(1 for k, v in out.items() if k != "_retrieved" and v["kind"] == "krs")
    missing = [c["name"] for c in cities if c["id"] not in out]
    print(f"  Wikipedia: {gem} Bürgermeister, {krs} Landräte; ohne Treffer: {missing[:15]}")
    for k in ("08111000", "08116019", "08115", "08116", "08117", "08118", "08119", "08119079", "08115002"):
        print("   ", k, out.get(k))


if __name__ == "__main__":
    main()
